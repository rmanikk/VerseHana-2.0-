import jwt from "jsonwebtoken";

export class VerseServerIntegrationError extends Error {
  constructor(message, statusCode = 502) {
    super(message);
    this.name = "VerseServerIntegrationError";
    this.statusCode = statusCode;
  }
}

function integrationConfig() {
  const raw = process.env.VERSESERVER_API_URL?.trim();
  const secret = process.env.VERSEHANA_SERVICE_SECRET?.trim();
  if (!raw || !secret) {
    throw new VerseServerIntegrationError(
      "VerseServer integration is not configured.",
      503,
    );
  }
  const invalid = new VerseServerIntegrationError(
    "Invalid VerseServer service URL.",
    503,
  );
  // Validate the literal authority too. URL normalizes numeric host aliases.
  const match = /^(https?):\/\/([^/?#]+)(?:\/[^?#]*)?$/i.exec(raw);
  if (!match || /[\\\s]/.test(raw) || match[2].includes("@")) throw invalid;
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw invalid;
  }
  const local = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(match[2]);
  if (
    url.username ||
    url.password ||
    (url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        local &&
        process.env.NODE_ENV !== "production"
      ))
  ) {
    throw invalid;
  }
  return { base: url.href.replace(/\/+$/, ""), secret };
}

export async function createVerseServerFlowRequest(input) {
  const { base, secret } = integrationConfig();
  let response;

  try {
    response = await fetch(`${base}/api/v1/flow-requests`, {
      redirect: "error",
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-versehana-service-secret": secret,
      },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new VerseServerIntegrationError(
      "Could not connect to VerseServer.",
      502,
    );
  }

  let payload = null;

  try {
    payload = await response.json();
  } catch {
    // Handle an unexpected non-JSON response below.
  }

  if (!response.ok) {
    const isValidationError = response.status === 400;

    throw new VerseServerIntegrationError(
      isValidationError
        ? payload?.message || "Invalid Flow request details."
        : "VerseServer could not accept the request.",
      isValidationError ? 400 : 502,
    );
  }

  if (!payload?.success || !payload?.data) {
    throw new VerseServerIntegrationError(
      "VerseServer returned an unexpected response.",
      502,
    );
  }

  return payload.data;
}

async function requestVerseServerCatalogue(path) {
  const { base, secret } = integrationConfig();
  let response;

  try {
    response = await fetch(`${base}${path}`, {
      redirect: "error",
      method: "GET",
      headers: {
        "x-versehana-service-secret": secret,
      },
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new VerseServerIntegrationError(
      "Could not connect to the music catalogue.",
      502,
    );
  }

  let payload = null;

  try {
    payload = await response.json();
  } catch {
    // Handle unexpected non-JSON responses below.
  }

  if (!response.ok) {
    throw new VerseServerIntegrationError(
      response.status === 404
        ? "The requested mood was not found."
        : "Could not load the music catalogue.",
      response.status === 404 ? 404 : 502,
    );
  }

  if (!payload?.success || payload.data === undefined) {
    throw new VerseServerIntegrationError(
      "VerseServer returned an unexpected catalogue response.",
      502,
    );
  }

  return payload.data;
}

export async function getVerseServerMoods() {
  return requestVerseServerCatalogue("/api/v1/versehana-catalogue/moods");
}

export async function getVerseServerMoodArtists(moodSlug) {
  return requestVerseServerCatalogue(
    `/api/v1/versehana-catalogue/moods/${encodeURIComponent(moodSlug)}/artists`,
  );
}

export const flowRoot = "/api/v1/versehana/flows";

export async function requestPublishedFlow(
  account,
  path,
  { method, body, range, signal },
) {
  const { base, secret } = integrationConfig();
  const name = account.full_name?.trim() || account.username?.trim();
  const sub = String(account.id);
  if (
    !name ||
    name.length > 160 ||
    !sub ||
    sub.length > 191 ||
    sub !== sub.trim()
  ) {
    throw new VerseServerIntegrationError("Invalid Flow account.", 403);
  }
  const assertion = jwt.sign(
    { sub, name, role: "USER" },
    Buffer.from(secret, "utf8"),
    {
      algorithm: "HS256",
      issuer: "versehana",
      audience: "verseserver-flows",
      expiresIn: 120,
    },
  );
  return fetch(base + flowRoot + path, {
    method,
    redirect: "error",
    signal,
    headers: {
      "x-versehana-service-secret": secret,
      Authorization: "Bearer " + assertion,
      ...(range && { Range: range }),
      ...(body && { "Content-Type": "application/json" }),
    },
    body: body && JSON.stringify(body),
  });
}
