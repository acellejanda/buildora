import { env } from "../config/env.js";

export async function buildoraApi(
  endpoint,
  {
    token,
    method = "GET",
    body
  } = {}
) {
  const base = env.BUILDORA_CORE_API_URL;

  if (!base) {
    throw new Error(
      "Central BUILDORA API is not configured."
    );
  }

  if (!token) {
    throw new Error(
      "A valid integration access token is required."
    );
  }

  if (
    !endpoint.startsWith("/") ||
    endpoint.startsWith("//")
  ) {
    throw new Error("Endpoint must be a relative API path.");
  }

  const response = await fetch(
    new URL(endpoint, base),
    {
      method,
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
        ...(
          body === undefined
            ? {}
            : { "Content-Type": "application/json" }
        )
      },
      body:
        body === undefined
          ? undefined
          : JSON.stringify(body),
      signal: AbortSignal.timeout(10000)
    }
  );

  if (!response.ok) {
    throw new Error(
      `BUILDORA API request failed (${response.status}).`
    );
  }

  return response.json();
}