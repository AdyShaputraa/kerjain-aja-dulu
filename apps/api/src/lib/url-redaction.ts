const SECRET_PATH_PATTERN = /\/(invitations)\/[^/?#]+/gi;
const SECRET_QUERY_PATTERN =
  /([?&](?:token|code|state|code_verifier|access_token|refresh_token|csrf_token)=)[^&#]*/gi;
const SECRET_KEYS = new Set([
  "token",
  "code",
  "state",
  "code_verifier",
  "access_token",
  "refresh_token",
  "csrf_token",
]);

/**
 * Removes one-time secrets that appear in URLs before they reach logs or error
 * trackers. Invitation tokens and OAuth authorization codes are bearer
 * credentials, so they must never be persisted.
 */
export function redactSensitiveUrl(url: string): string {
  return url
    .replaceAll(SECRET_PATH_PATTERN, (_match, segment: string) => `/${segment}/[redacted]`)
    .replaceAll(SECRET_QUERY_PATTERN, (_match, prefix: string) => `${prefix}[redacted]`);
}

export function redactSensitiveRecord(record: unknown): unknown {
  if (record === null || typeof record !== "object" || Array.isArray(record)) {
    return record;
  }

  return Object.fromEntries(
    Object.entries(record).map(([key, value]) => [
      key,
      SECRET_KEYS.has(key.toLowerCase()) ? "[redacted]" : value,
    ]),
  );
}
