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
