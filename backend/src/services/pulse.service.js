import pool, { query } from "../config/database.js";

function createError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function validatePulseUsername(username) {
  if (typeof username !== "string") {
    throw createError("A Pulse username is required.");
  }

  const trimmed = username.trim();

  if (!/^Verse[A-Za-z0-9_]{3,16}$/i.test(trimmed)) {
    throw createError(
      "Pulse usernames must start with Verse and contain 3–16 additional letters, numbers, or underscores."
    );
  }

  return `Verse${trimmed.slice(5)}`;
}

function validateText(value, maxLength, label) {
  if (typeof value !== "string" || !value.trim()) {
    throw createError(`${label} is required.`);
  }

  if (value.trim().length > maxLength) {
    throw createError(`${label} must be ${maxLength} characters or fewer.`);
  }

  return value.trim();
}

async function requireProfile(userId) {
  const result = await query(
    `SELECT pp.id, pp.username, u.full_name AS display_name
     FROM pulse_profiles pp
     JOIN users u ON u.id = pp.user_id
     WHERE pp.user_id = $1 AND u.is_active = TRUE`,
    [userId]
  );

  if (!result.rows.length) {
    throw createError("Create your Pulse identity first.", 403);
  }

  return result.rows[0];
}

export async function getPulseProfile(userId) {
  const result = await query(
    `SELECT pp.id, pp.username, pp.created_at, pp.updated_at,
            u.full_name AS display_name
     FROM pulse_profiles pp
     INNER JOIN users u ON u.id = pp.user_id
     WHERE pp.user_id = $1 AND u.is_active = TRUE`,
    [userId]
  );

  return result.rows[0] || null;
}

export async function createPulseProfile(userId, username) {
  const validUsername = validatePulseUsername(username);

  const accountResult = await query(
    `SELECT id, full_name, is_active FROM users WHERE id = $1`,
    [userId]
  );

  if (!accountResult.rows.length) {
    throw createError("User account not found.", 404);
  }

  if (!accountResult.rows[0].is_active) {
    throw createError("This account is inactive.", 403);
  }

  try {
    const result = await query(
      `INSERT INTO pulse_profiles (user_id, username)
       VALUES ($1, $2)
       RETURNING id, username, created_at, updated_at`,
      [userId, validUsername]
    );

    return {
      ...result.rows[0],
      display_name: accountResult.rows[0].full_name,
    };
  } catch (error) {
    if (error.code === "23505") {
      if (error.constraint?.includes("user_id")) {
        throw createError("You already have a Pulse profile.", 409);
      }
      throw createError("This Pulse username is already taken.", 409);
    }
    throw error;
  }
}

const POST_SELECT = `
  SELECT
    p.id, p.content, p.song_id, p.flow_id, p.community_id,
    p.upvote_count, p.downvote_count, p.reply_count, p.created_at,
    pp.id AS profile_id, pp.username,
    u.full_name AS display_name,
    c.name AS community_name,
    v.vote_type AS my_vote
  FROM pulse_posts p
  JOIN pulse_profiles pp ON pp.id = p.profile_id
  JOIN users u ON u.id = pp.user_id
  LEFT JOIN pulse_communities c ON c.id = p.community_id
  LEFT JOIN pulse_votes v ON v.post_id = p.id AND v.profile_id = $1
`;

export async function getPulseFeed(userId, communityId = null, limit = 20, before = null) {
  const profile = await requireProfile(userId);
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 50);

  if (communityId) {
    const membership = await query(
      `SELECT c.visibility, m.status
       FROM pulse_communities c
       LEFT JOIN pulse_community_members m
         ON m.community_id = c.id AND m.profile_id = $2
       WHERE c.id = $1`,
      [communityId, profile.id]
    );

    if (!membership.rows.length) {
      throw createError("Community not found.", 404);
    }

    const community = membership.rows[0];
    if (community.visibility === "private" && community.status !== "active") {
      throw createError("You must be a member to view this community.", 403);
    }
  }

  const values = [profile.id];
  let where = communityId ? "p.community_id = $2" : "p.community_id IS NULL";

  if (communityId) values.push(communityId);

  if (before) {
    values.push(before);
    where += ` AND p.created_at < $${values.length}`;
  }

  values.push(safeLimit);

  const result = await query(
    `${POST_SELECT}
     WHERE ${where}
     ORDER BY p.created_at DESC
     LIMIT $${values.length}`,
    values
  );

  return result.rows;
}

export async function createPulsePost(userId, input) {
  const profile = await requireProfile(userId);
  const content = typeof input.content === "string" ? input.content.trim() : "";
  const songId = input.songId || null;
  const flowId = input.flowId || null;
  const communityId = input.communityId || null;

  if (content.length > 1000) {
    throw createError("Post text must be 1000 characters or fewer.");
  }
  if (!content && !songId && !flowId) {
    throw createError("Add text, a song, or a VerseFlow reel.");
  }
  if (songId && flowId) {
    throw createError("A post can contain either a song or a reel, not both.");
  }

  if (communityId) {
    const member = await query(
      `SELECT c.visibility, m.status
       FROM pulse_communities c
       LEFT JOIN pulse_community_members m
         ON m.community_id = c.id AND m.profile_id = $2
       WHERE c.id = $1`,
      [communityId, profile.id]
    );

    if (!member.rows.length) throw createError("Community not found.", 404);
    if (member.rows[0].status !== "active") {
      throw createError("Join this community before posting.", 403);
    }
  }

  const result = await query(
    `INSERT INTO pulse_posts (profile_id, community_id, content, song_id, flow_id)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, profile_id, community_id, content, song_id, flow_id,
               upvote_count, downvote_count, reply_count, created_at`,
    [profile.id, communityId, content, songId, flowId]
  );

  return { ...result.rows[0], username: profile.username, display_name: profile.display_name, my_vote: null };
}

export async function castPulseVote(userId, postId, voteType) {
  if (!["up", "down"].includes(voteType)) {
    throw createError("Vote must be up or down.");
  }

  const profile = await requireProfile(userId);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const post = await client.query(
      `SELECT id FROM pulse_posts WHERE id = $1 FOR UPDATE`,
      [postId]
    );
    if (!post.rows.length) throw createError("Post not found.", 404);

    const previous = await client.query(
      `SELECT vote_type FROM pulse_votes
       WHERE post_id = $1 AND profile_id = $2`,
      [postId, profile.id]
    );

    const oldVote = previous.rows[0]?.vote_type || null;
    const nextVote = oldVote === voteType ? null : voteType;

    if (nextVote) {
      await client.query(
        `INSERT INTO pulse_votes (post_id, profile_id, vote_type)
         VALUES ($1, $2, $3)
         ON CONFLICT (post_id, profile_id)
         DO UPDATE SET vote_type = EXCLUDED.vote_type, updated_at = CURRENT_TIMESTAMP`,
        [postId, profile.id, nextVote]
      );
    } else {
      await client.query(
        `DELETE FROM pulse_votes WHERE post_id = $1 AND profile_id = $2`,
        [postId, profile.id]
      );
    }

    const upDelta = (nextVote === "up" ? 1 : 0) - (oldVote === "up" ? 1 : 0);
    const downDelta = (nextVote === "down" ? 1 : 0) - (oldVote === "down" ? 1 : 0);

    const updated = await client.query(
      `UPDATE pulse_posts
       SET upvote_count = upvote_count + $2,
           downvote_count = downvote_count + $3,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1
       RETURNING id, upvote_count, downvote_count`,
      [postId, upDelta, downDelta]
    );

    await client.query("COMMIT");
    return { ...updated.rows[0], my_vote: nextVote };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function getPulseReplies(userId, postId) {
  const profile = await requireProfile(userId);
  const result = await query(
    `SELECT r.id, r.post_id, r.parent_reply_id, r.content, r.created_at,
            pp.id AS profile_id, pp.username, u.full_name AS display_name
     FROM pulse_replies r
     JOIN pulse_profiles pp ON pp.id = r.profile_id
     JOIN users u ON u.id = pp.user_id
     JOIN pulse_posts p ON p.id = r.post_id
     WHERE r.post_id = $1
       AND (
         p.community_id IS NULL
         OR EXISTS (
           SELECT 1 FROM pulse_communities c
           WHERE c.id = p.community_id AND c.visibility = 'public'
         )
         OR EXISTS (
           SELECT 1 FROM pulse_community_members m
           WHERE m.community_id = p.community_id
             AND m.profile_id = $2 AND m.status = 'active'
         )
       )
     ORDER BY r.created_at ASC`,
    [postId, profile.id]
  );

  return result.rows;
}

export async function createPulseReply(userId, postId, input) {
  const profile = await requireProfile(userId);
  const content = validateText(input.content, 500, "Reply");
  const parentReplyId = input.parentReplyId || null;

  const post = await query(
    `SELECT p.id, p.community_id
     FROM pulse_posts p
     WHERE p.id = $1
       AND (p.community_id IS NULL OR EXISTS (
         SELECT 1 FROM pulse_community_members m
         WHERE m.community_id = p.community_id
           AND m.profile_id = $2 AND m.status = 'active'
       ))`,
    [postId, profile.id]
  );
  if (!post.rows.length) throw createError("Post not found.", 404);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const inserted = await client.query(
      `INSERT INTO pulse_replies (post_id, profile_id, parent_reply_id, content)
       VALUES ($1, $2, $3, $4)
       RETURNING id, post_id, parent_reply_id, content, created_at`,
      [postId, profile.id, parentReplyId, content]
    );

    await client.query(
      `UPDATE pulse_posts SET reply_count = reply_count + 1 WHERE id = $1`,
      [postId]
    );

    await client.query("COMMIT");
    return { ...inserted.rows[0], username: profile.username, display_name: profile.display_name };
  } catch (error) {
    await client.query("ROLLBACK");
    if (error.code === "23503") {
      throw createError("That reply is no longer available.");
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function getPulseCommunities(userId) {
  const profile = await requireProfile(userId);
  const result = await query(
    `SELECT c.id, c.name, c.slug, c.description, c.visibility, c.created_at,
            pp.username AS owner_username,
            COUNT(DISTINCT m.profile_id)::int AS member_count,
            mine.status AS membership_status
     FROM pulse_communities c
     JOIN pulse_profiles pp ON pp.id = c.owner_id
     LEFT JOIN pulse_community_members m
       ON m.community_id = c.id AND m.status = 'active'
     LEFT JOIN pulse_community_members mine
       ON mine.community_id = c.id AND mine.profile_id = $1
     WHERE c.visibility = 'public'
        OR mine.status IN ('active', 'pending')
     GROUP BY c.id, pp.username, mine.status
     ORDER BY member_count DESC, c.created_at DESC`,
    [profile.id]
  );
  return result.rows;
}


export async function getPulseCommunity(userId, communityId) {
  const profile = await requireProfile(userId);

  const result = await query(
    `SELECT c.id, c.name, c.slug, c.description, c.visibility, c.created_at,
            pp.username AS owner_username,
            COUNT(DISTINCT members.profile_id)::int AS member_count,
            mine.status AS membership_status,
            mine.role AS membership_role
     FROM pulse_communities c
     JOIN pulse_profiles pp ON pp.id = c.owner_id
     LEFT JOIN pulse_community_members members
       ON members.community_id = c.id AND members.status = 'active'
     LEFT JOIN pulse_community_members mine
       ON mine.community_id = c.id AND mine.profile_id = $2
     WHERE c.id = $1
     GROUP BY c.id, pp.username, mine.status, mine.role`,
    [communityId, profile.id]
  );

  if (!result.rows.length) {
    throw createError("Community not found.", 404);
  }

  const community = result.rows[0];

  if (
    community.visibility === "private" &&
    !["active", "pending"].includes(community.membership_status)
  ) {
    throw createError("You do not have access to this community.", 403);
  }

  return community;
}

export async function createPulseCommunity(userId, input) {
  const profile = await requireProfile(userId);
  const name = validateText(input.name, 60, "Community name");
  const description = input.description ? validateText(input.description, 500, "Description") : null;
  const visibility = input.visibility === "private" ? "private" : "public";
  const slugBase = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const slug = `${slugBase}-${profile.id.slice(0, 8)}`;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const created = await client.query(
      `INSERT INTO pulse_communities (owner_id, name, slug, description, visibility)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, slug, description, visibility, created_at`,
      [profile.id, name, slug, description, visibility]
    );

    await client.query(
      `INSERT INTO pulse_community_members (community_id, profile_id, role, status)
       VALUES ($1, $2, 'owner', 'active')`,
      [created.rows[0].id, profile.id]
    );

    await client.query("COMMIT");
    return { ...created.rows[0], owner_username: profile.username, member_count: 1, membership_status: "active" };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function joinPulseCommunity(userId, communityId) {
  const profile = await requireProfile(userId);
  const community = await query(
    `SELECT id, visibility FROM pulse_communities WHERE id = $1`,
    [communityId]
  );
  if (!community.rows.length) throw createError("Community not found.", 404);

  const status = community.rows[0].visibility === "private" ? "pending" : "active";
  const result = await query(
    `INSERT INTO pulse_community_members (community_id, profile_id, status)
     VALUES ($1, $2, $3)
     ON CONFLICT (community_id, profile_id)
     DO UPDATE SET status = CASE
       WHEN pulse_community_members.status = 'rejected' THEN EXCLUDED.status
       ELSE pulse_community_members.status
     END
     RETURNING status`,
    [communityId, profile.id, status]
  );
  return { communityId, status: result.rows[0].status };
}


export async function leavePulseCommunity(userId, communityId) {
  const profile = await requireProfile(userId);

  const membership = await query(
    `SELECT role, status
     FROM pulse_community_members
     WHERE community_id = $1 AND profile_id = $2`,
    [communityId, profile.id]
  );

  if (!membership.rows.length) {
    throw createError("You are not a member of this community.", 404);
  }

  if (membership.rows[0].role === "owner") {
    throw createError(
      "Community owners cannot leave. Transfer ownership before leaving."
    );
  }

  await query(
    `DELETE FROM pulse_community_members
     WHERE community_id = $1 AND profile_id = $2`,
    [communityId, profile.id]
  );

  return { communityId, left: true };
}
