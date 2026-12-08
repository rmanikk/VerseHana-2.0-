export class VerseServerIntegrationError extends Error {
  constructor(message, statusCode = 502) {
    super(message);
    this.name = "VerseServerIntegrationError";
    this.statusCode = statusCode;
  }
}

export async function createVerseServerFlowRequest(input) {
  const apiBaseUrl = process.env.VERSESERVER_API_URL?.trim();
  const serviceSecret = process.env.VERSEHANA_SERVICE_SECRET?.trim();

  if (!apiBaseUrl || !serviceSecret) {
    throw new VerseServerIntegrationError(
      "VerseServer integration is not configured.",
      503
    );
  }

  let response;

  try {
    response = await fetch(
      `${apiBaseUrl.replace(/\/+$/, "")}/api/v1/flow-requests`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-versehana-service-secret": serviceSecret,
        },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(15000),
      }
    );
  } catch (error) {
    console.error("VerseServer connection failed:", error.message);

    throw new VerseServerIntegrationError(
      "Could not connect to VerseServer.",
      502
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
      isValidationError ? 400 : 502
    );
  }

  if (!payload?.success || !payload?.data) {
    throw new VerseServerIntegrationError(
      "VerseServer returned an unexpected response.",
      502
    );
  }

  return payload.data;
}

async function requestVerseServerCatalogue(path) {
  const apiBaseUrl = process.env.VERSESERVER_API_URL?.trim();
  const serviceSecret = process.env.VERSEHANA_SERVICE_SECRET?.trim();

  if (!apiBaseUrl || !serviceSecret) {
    throw new VerseServerIntegrationError(
      "VerseServer integration is not configured.",
      503
    );
  }

  let response;

  try {
    response = await fetch(
      `${apiBaseUrl.replace(/\/+$/, "")}${path}`,
      {
        method: "GET",
        headers: {
          "x-versehana-service-secret": serviceSecret,
        },
        signal: AbortSignal.timeout(15000),
      }
    );
  } catch (error) {
    console.error("VerseServer catalogue connection failed:", error.message);

    throw new VerseServerIntegrationError(
      "Could not connect to the music catalogue.",
      502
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
      response.status === 404 ? 404 : 502
    );
  }

  if (!payload?.success || payload.data === undefined) {
    throw new VerseServerIntegrationError(
      "VerseServer returned an unexpected catalogue response.",
      502
    );
  }

  return payload.data;
}

export async function getVerseServerMoods() {
  return requestVerseServerCatalogue(
    "/api/v1/versehana-catalogue/moods"
  );
}

export async function getVerseServerMoodArtists(moodSlug) {
  return requestVerseServerCatalogue(
    `/api/v1/versehana-catalogue/moods/${encodeURIComponent(moodSlug)}/artists`
  );
}
