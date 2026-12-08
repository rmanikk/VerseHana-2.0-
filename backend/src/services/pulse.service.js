import { query } from "../config/database.js";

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

  // Keep the public prefix consistent.
  return `Verse${trimmed.slice(5)}`;
}

export async function getPulseProfile(userId) {
  const result = await query(
    `
      SELECT
        pp.id,
        pp.username,
        pp.created_at,
        pp.updated_at,
        u.full_name AS display_name
      FROM pulse_profiles pp
      INNER JOIN users u ON u.id = pp.user_id
      WHERE pp.user_id = $1
        AND u.is_active = TRUE
    `,
    [userId]
  );

  return result.rows[0] || null;
}

export async function createPulseProfile(userId, username) {
  const validUsername = validatePulseUsername(username);

  const accountResult = await query(
    `
      SELECT id, full_name, is_active
      FROM users
      WHERE id = $1
    `,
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
      `
        INSERT INTO pulse_profiles (user_id, username)
        VALUES ($1, $2)
        RETURNING id, username, created_at, updated_at
      `,
      [userId, validUsername]
    );

    return {
      ...result.rows[0],
      display_name: accountResult.rows[0].full_name,
    };
  } catch (error) {
    if (error.code === "23505") {
      if (error.constraint?.includes("user_id")) {
        throw createError(
          "You already have a Pulse profile.",
          409
        );
      }

      throw createError(
        "This Pulse username is already taken.",
        409
      );
    }

    throw error;
  }
}
