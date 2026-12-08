-- =====================================================
-- VERSEHANA PULSE
-- =====================================================

-- 1. PULSE PROFILES
CREATE TABLE IF NOT EXISTS pulse_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL UNIQUE
        REFERENCES users(id) ON DELETE CASCADE,

    username VARCHAR(21) NOT NULL UNIQUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pulse_username_format
        CHECK (username ~ '^Verse[A-Za-z0-9_]{3,16}$')
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_pulse_profiles_username_lower
ON pulse_profiles (LOWER(username));

-- 2. COMMUNITIES
CREATE TABLE IF NOT EXISTS pulse_communities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    owner_id UUID NOT NULL
        REFERENCES pulse_profiles(id) ON DELETE CASCADE,

    name VARCHAR(60) NOT NULL,
    slug VARCHAR(80) NOT NULL UNIQUE,
    description VARCHAR(500),

    visibility VARCHAR(10) NOT NULL DEFAULT 'public',

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pulse_community_visibility
        CHECK (visibility IN ('public', 'private')),

    CONSTRAINT pulse_community_name_not_empty
        CHECK (LENGTH(TRIM(name)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_pulse_communities_owner
ON pulse_communities(owner_id);

CREATE INDEX IF NOT EXISTS idx_pulse_communities_visibility
ON pulse_communities(visibility);

-- 3. COMMUNITY MEMBERS
CREATE TABLE IF NOT EXISTS pulse_community_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    community_id UUID NOT NULL
        REFERENCES pulse_communities(id) ON DELETE CASCADE,

    profile_id UUID NOT NULL
        REFERENCES pulse_profiles(id) ON DELETE CASCADE,

    role VARCHAR(10) NOT NULL DEFAULT 'member',
    status VARCHAR(10) NOT NULL DEFAULT 'active',

    joined_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pulse_community_member_unique
        UNIQUE (community_id, profile_id),

    CONSTRAINT pulse_community_member_role
        CHECK (role IN ('owner', 'admin', 'member')),

    CONSTRAINT pulse_community_member_status
        CHECK (status IN ('pending', 'active', 'rejected'))
);

CREATE INDEX IF NOT EXISTS idx_pulse_members_profile
ON pulse_community_members(profile_id);

CREATE INDEX IF NOT EXISTS idx_pulse_members_community_status
ON pulse_community_members(community_id, status);

-- 4. POSTS
CREATE TABLE IF NOT EXISTS pulse_posts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    profile_id UUID NOT NULL
        REFERENCES pulse_profiles(id) ON DELETE CASCADE,

    community_id UUID
        REFERENCES pulse_communities(id) ON DELETE CASCADE,

    content TEXT NOT NULL,

    song_id TEXT,
    flow_id TEXT,

    upvote_count INTEGER NOT NULL DEFAULT 0,
    downvote_count INTEGER NOT NULL DEFAULT 0,
    reply_count INTEGER NOT NULL DEFAULT 0,

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pulse_post_content_not_empty
        CHECK (
            LENGTH(TRIM(content)) > 0
            OR song_id IS NOT NULL
            OR flow_id IS NOT NULL
        ),

    CONSTRAINT pulse_post_single_attachment
        CHECK (NOT (song_id IS NOT NULL AND flow_id IS NOT NULL)),

    CONSTRAINT pulse_post_counts_nonnegative
        CHECK (
            upvote_count >= 0
            AND downvote_count >= 0
            AND reply_count >= 0
        )
);

CREATE INDEX IF NOT EXISTS idx_pulse_posts_global
ON pulse_posts(created_at DESC)
WHERE community_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_pulse_posts_community
ON pulse_posts(community_id, created_at DESC)
WHERE community_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_pulse_posts_profile
ON pulse_posts(profile_id, created_at DESC);

-- 5. REPLIES
CREATE TABLE IF NOT EXISTS pulse_replies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    post_id UUID NOT NULL
        REFERENCES pulse_posts(id) ON DELETE CASCADE,

    profile_id UUID NOT NULL
        REFERENCES pulse_profiles(id) ON DELETE CASCADE,

    parent_reply_id UUID,

    content TEXT NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pulse_reply_content_not_empty
        CHECK (LENGTH(TRIM(content)) > 0),

    CONSTRAINT pulse_reply_id_post_unique
        UNIQUE (id, post_id),

    CONSTRAINT pulse_reply_parent_fk
        FOREIGN KEY (parent_reply_id, post_id)
        REFERENCES pulse_replies(id, post_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_pulse_replies_post
ON pulse_replies(post_id, created_at);

CREATE INDEX IF NOT EXISTS idx_pulse_replies_parent
ON pulse_replies(parent_reply_id);

-- 6. VOTES
CREATE TABLE IF NOT EXISTS pulse_votes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    post_id UUID NOT NULL
        REFERENCES pulse_posts(id) ON DELETE CASCADE,

    profile_id UUID NOT NULL
        REFERENCES pulse_profiles(id) ON DELETE CASCADE,

    vote_type VARCHAR(4) NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pulse_vote_unique
        UNIQUE (post_id, profile_id),

    CONSTRAINT pulse_vote_type
        CHECK (vote_type IN ('up', 'down'))
);

CREATE INDEX IF NOT EXISTS idx_pulse_votes_post
ON pulse_votes(post_id);


-- A reply may target a top-level reply only.
CREATE OR REPLACE FUNCTION enforce_pulse_reply_depth()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    parent_parent_id UUID;
BEGIN
    IF NEW.parent_reply_id IS NOT NULL THEN
        IF NEW.parent_reply_id = NEW.id THEN
            RAISE EXCEPTION 'A reply cannot be its own parent';
        END IF;

        SELECT parent_reply_id
        INTO parent_parent_id
        FROM pulse_replies
        WHERE id = NEW.parent_reply_id
          AND post_id = NEW.post_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Reply parent must belong to the same post';
        END IF;

        IF parent_parent_id IS NOT NULL THEN
            RAISE EXCEPTION 'Pulse replies may only be nested one level deep';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_enforce_pulse_reply_depth
BEFORE INSERT OR UPDATE OF parent_reply_id, post_id
ON pulse_replies
FOR EACH ROW
EXECUTE FUNCTION enforce_pulse_reply_depth();
