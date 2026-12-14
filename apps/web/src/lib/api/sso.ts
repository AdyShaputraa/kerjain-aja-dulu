import { apiRequest } from "./client";
import { authenticatedRequest } from "./workspace";

export type SsoProvider = "oidc" | "saml";
export type SsoRole = "owner" | "admin" | "member" | "viewer";
export type SsoMappedRole = "admin" | "member" | "viewer";
export type SsoTestStatus = "success" | "failed";

export interface SsoAttributeMapping {
  email: string;
  name: string;
}

export interface SsoRoleRule {
  value: string;
  role: SsoRole;
}

export interface SsoRoleMapping {
  claim: string;
  rules: SsoRoleRule[];
  defaultRole?: SsoMappedRole;
}

export interface SsoConfig {
  provider: SsoProvider;
  enabled: boolean;
  enforced: boolean;
  issuer: string | null;
  clientId: string | null;
  hasClientSecret: boolean;
  metadataUrl: string | null;
  ssoUrl: string | null;
  certificate: string | null;
  attributeMapping: SsoAttributeMapping;
  roleMapping: SsoRoleMapping;
  testedAt: string | null;
  testStatus: SsoTestStatus | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateSsoConfigInput {
  provider?: SsoProvider;
  enabled?: boolean;
  enforced?: boolean;
  confirmEnforcement?: boolean;
  issuer?: string;
  clientId?: string;
  clientSecret?: string;
  metadataUrl?: string;
  ssoUrl?: string;
  certificate?: string;
  attributeMapping?: SsoAttributeMapping;
  roleMapping?: SsoRoleMapping;
}

export interface SsoTestCheck {
  name: string;
  ok: boolean;
}

export interface SsoTestResult {
  status: SsoTestStatus;
  message: string;
  checks: SsoTestCheck[];
  testedAt: string;
}

export interface SsoPublicStatus {
  organizationName: string;
  provider: SsoProvider;
  enforced: boolean;
}

export function fetchSsoConfig(organizationId: string): Promise<SsoConfig> {
  return authenticatedRequest<{ sso: SsoConfig }>(
    organizationId,
    "/api/v1/organizations/current/sso",
  ).then((response) => response.sso);
}

export function updateSsoConfig(
  organizationId: string,
  input: UpdateSsoConfigInput,
): Promise<SsoConfig> {
  return authenticatedRequest<{ sso: SsoConfig }>(
    organizationId,
    "/api/v1/organizations/current/sso",
    { method: "PUT", body: input },
  ).then((response) => response.sso);
}

export function testSsoConnection(organizationId: string): Promise<SsoTestResult> {
  return authenticatedRequest<SsoTestResult>(
    organizationId,
    "/api/v1/organizations/current/sso/test",
    { method: "POST", body: {} },
  );
}

export function fetchSsoStatus(organizationSlug: string): Promise<SsoPublicStatus> {
  return apiRequest<{ sso: SsoPublicStatus }>(
    `/api/v1/auth/sso/${encodeURIComponent(organizationSlug)}`,
  ).then((response) => response.sso);
}

export function ssoStartUrl(
  provider: SsoProvider,
  organizationSlug: string,
  baseUrl: string,
): string {
  const base = baseUrl.replace(/\/+$/, "");

  return `${base}/api/v1/auth/sso/${provider}/${encodeURIComponent(organizationSlug)}/start`;
}
