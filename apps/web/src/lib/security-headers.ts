export interface SecurityHeader {
  key: string;
  value: string;
}

export interface SecurityHeaderOptions {
  apiUrl: string;
  s3Url?: string | undefined;
  production: boolean;
}

function websocketOrigin(apiUrl: string): string {
  const url = new URL(apiUrl);

  return `${url.protocol === "https:" ? "wss:" : "ws:"}//${url.host}`;
}

/**
 * Headers applied to every Next.js response. The CSP keeps scripts same-origin
 * but allows inline hydration scripts (and eval only during development for
 * the next dev overlay). WebSocket, API, and object-storage origins are
 * allowlisted so realtime and direct uploads work.
 */
export function buildSecurityHeaders({
  apiUrl,
  s3Url,
  production,
}: SecurityHeaderOptions): SecurityHeader[] {
  const api = new URL(apiUrl);
  const storage = s3Url ? new URL(s3Url) : null;
  const scriptSources = ["'self'", "'unsafe-inline'", ...(production ? [] : ["'unsafe-eval'"])];
  const connectSources = [
    "'self'",
    api.origin,
    websocketOrigin(apiUrl),
    ...(storage ? [storage.origin] : []),
    "https:",
    "wss:",
  ];
  const contentSecurityPolicy = [
    "default-src 'self'",
    `script-src ${scriptSources.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: https:${storage ? ` ${storage.origin}` : ""}`,
    "font-src 'self' data:",
    `connect-src ${connectSources.join(" ")}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ");

  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=()",
    },
    ...(production
      ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]
      : []),
  ];
}
