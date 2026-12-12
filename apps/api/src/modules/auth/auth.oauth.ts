import { createHash, randomBytes } from "node:crypto";

export const OAUTH_PROVIDERS = ["google", "github"] as const;

export type OAuthProviderName = (typeof OAUTH_PROVIDERS)[number];

export interface OAuthProfile {
  providerAccountId: string;
  email: string;
  emailVerified: boolean;
  name?: string | undefined;
}

export interface OAuthAuthorizationInput {
  state: string;
  codeChallenge: string;
  redirectUri: string;
}

export interface OAuthExchangeInput {
  code: string;
  codeVerifier: string;
  redirectUri: string;
}

export interface OAuthClient {
  createAuthorizationUrl(input: OAuthAuthorizationInput): string;
  exchangeCode(input: OAuthExchangeInput): Promise<OAuthProfile>;
}

export type OAuthClients = Partial<Record<OAuthProviderName, OAuthClient>>;

export interface OAuthClientConfiguration {
  google?: { clientId: string; clientSecret: string } | undefined;
  github?: { clientId: string; clientSecret: string } | undefined;
}

export class OAuthProviderError extends Error {
  readonly provider: OAuthProviderName;

  constructor(provider: OAuthProviderName, message: string) {
    super(message);
    this.name = "OAuthProviderError";
    this.provider = provider;
  }
}

export function isOAuthProvider(value: string): value is OAuthProviderName {
  return (OAUTH_PROVIDERS as readonly string[]).includes(value);
}

export function createOAuthState(): string {
  return randomBytes(32).toString("base64url");
}

export function createPkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");

  return { verifier, challenge };
}

async function readJson<T>(response: Response, provider: OAuthProviderName): Promise<T> {
  if (!response.ok) {
    throw new OAuthProviderError(provider, `${provider} responded with ${response.status}`);
  }

  return (await response.json()) as T;
}

interface GoogleTokenResponse {
  access_token?: string;
}

interface GoogleUserInfo {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
}

function createGoogleClient(clientId: string, clientSecret: string): OAuthClient {
  return {
    createAuthorizationUrl(input) {
      const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");

      url.searchParams.set("client_id", clientId);
      url.searchParams.set("redirect_uri", input.redirectUri);
      url.searchParams.set("response_type", "code");
      url.searchParams.set("scope", "openid email profile");
      url.searchParams.set("state", input.state);
      url.searchParams.set("code_challenge", input.codeChallenge);
      url.searchParams.set("code_challenge_method", "S256");
      url.searchParams.set("prompt", "select_account");

      return url.toString();
    },

    async exchangeCode(input) {
      const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code: input.code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: input.redirectUri,
          code_verifier: input.codeVerifier,
        }),
      });
      const token = await readJson<GoogleTokenResponse>(tokenResponse, "google");

      if (!token.access_token) {
        throw new OAuthProviderError("google", "google did not return an access token");
      }

      const userResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
        headers: {
          authorization: `Bearer ${token.access_token}`,
        },
      });
      const user = await readJson<GoogleUserInfo>(userResponse, "google");

      return {
        providerAccountId: user.sub ?? "",
        email: user.email ?? "",
        emailVerified: user.email_verified === true,
        name: user.name,
      };
    },
  };
}

interface GithubTokenResponse {
  access_token?: string;
  error?: string;
}

interface GithubUser {
  id?: number;
  name?: string | null;
}

interface GithubEmail {
  email?: string;
  primary?: boolean;
  verified?: boolean;
}

const GITHUB_HEADERS = {
  accept: "application/vnd.github+json",
  "x-github-api-version": "2022-11-28",
  "user-agent": "kerjain-aja-dulu",
};

function githubEmail(emails: GithubEmail[]): string | undefined {
  const primary = emails.find((email) => email.primary && email.verified);

  if (primary?.email) {
    return primary.email;
  }

  return emails.find((email) => email.verified)?.email;
}

function createGithubClient(clientId: string, clientSecret: string): OAuthClient {
  return {
    createAuthorizationUrl(input) {
      const url = new URL("https://github.com/login/oauth/authorize");

      url.searchParams.set("client_id", clientId);
      url.searchParams.set("redirect_uri", input.redirectUri);
      url.searchParams.set("scope", "read:user user:email");
      url.searchParams.set("state", input.state);
      url.searchParams.set("code_challenge", input.codeChallenge);
      url.searchParams.set("code_challenge_method", "S256");

      return url.toString();
    },

    async exchangeCode(input) {
      const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          code: input.code,
          redirect_uri: input.redirectUri,
          code_verifier: input.codeVerifier,
        }),
      });
      const token = await readJson<GithubTokenResponse>(tokenResponse, "github");

      if (!token.access_token) {
        throw new OAuthProviderError("github", "github did not return an access token");
      }

      const [userResponse, emailsResponse] = await Promise.all([
        fetch("https://api.github.com/user", {
          headers: {
            ...GITHUB_HEADERS,
            authorization: `Bearer ${token.access_token}`,
          },
        }),
        fetch("https://api.github.com/user/emails", {
          headers: {
            ...GITHUB_HEADERS,
            authorization: `Bearer ${token.access_token}`,
          },
        }),
      ]);
      const user = await readJson<GithubUser>(userResponse, "github");
      const emails = await readJson<GithubEmail[]>(emailsResponse, "github");
      const email = githubEmail(emails);

      return {
        providerAccountId: typeof user.id === "number" ? String(user.id) : "",
        email: email ?? "",
        emailVerified: email !== undefined,
        name: user.name ?? undefined,
      };
    },
  };
}

export function createOAuthClients(configuration: OAuthClientConfiguration): OAuthClients {
  const clients: OAuthClients = {};

  if (configuration.google) {
    clients.google = createGoogleClient(
      configuration.google.clientId,
      configuration.google.clientSecret,
    );
  }

  if (configuration.github) {
    clients.github = createGithubClient(
      configuration.github.clientId,
      configuration.github.clientSecret,
    );
  }

  return clients;
}
