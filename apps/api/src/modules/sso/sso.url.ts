export interface RemoteUrlOptions {
  /** Allows plain HTTP and private hosts for local development and tests. */
  allowHttp?: boolean;
}

function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");

  if (host === "localhost" || host.endsWith(".localhost") || host === "::1") {
    return true;
  }

  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host)) {
    return true;
  }

  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host) || /^169\.254\./.test(host)) {
    return true;
  }

  return /^f[cd][0-9a-f]{2}:/i.test(host) || /^fe80:/i.test(host);
}

/**
 * Rejects credentials in the URL and, outside local development, plain HTTP
 * and loopback/private hosts. The URL is supplied by an organization owner, so
 * this is a defense-in-depth check against abusing the API as an SSRF proxy.
 */
export function assertSafeRemoteUrl(value: string, options: RemoteUrlOptions = {}): URL {
  let url: URL;

  try {
    url = new URL(value);
  } catch {
    throw new Error("Enter a valid URL.");
  }

  if (url.username.length > 0 || url.password.length > 0) {
    throw new Error("URLs must not contain credentials.");
  }

  if (url.protocol !== "https:") {
    if (options.allowHttp === true && url.protocol === "http:") {
      return url;
    }

    throw new Error("Use an https URL.");
  }

  if (options.allowHttp !== true && isPrivateHost(url.hostname)) {
    throw new Error("Use a public host for this URL.");
  }

  return url;
}
