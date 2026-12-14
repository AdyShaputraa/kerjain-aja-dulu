import type { SsoAttributeMapping, SsoRoleMapping, SsoRoleValue } from "../../lib/contracts/sso.js";
import type { MembershipRole } from "@prisma/client";

export interface SsoExternalIdentity {
  email: string;
  name: string | null;
  emailVerified: boolean;
  groups: string[];
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function emailDomain(email: string): string {
  return email.slice(email.lastIndexOf("@") + 1);
}

function stringValue(value: unknown): string | null {
  if (typeof value === "string") {
    return value.trim().length > 0 ? value.trim() : null;
  }

  if (Array.isArray(value)) {
    const first = value.find((entry) => typeof entry === "string");

    return typeof first === "string" && first.trim().length > 0 ? first.trim() : null;
  }

  return null;
}

export function readClaim(claims: Record<string, unknown>, name: string): string | null {
  return stringValue(claims[name]);
}

export function readGroups(claims: Record<string, unknown>, claim: string): string[] {
  const value = claims[claim];

  if (Array.isArray(value)) {
    return value
      .map((entry) => (typeof entry === "string" ? entry.trim() : ""))
      .filter((entry) => entry.length > 0);
  }

  if (typeof value === "string") {
    return value
      .split(/[,;]/)
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0);
  }

  return [];
}

export function identityFromClaims(
  claims: Record<string, unknown>,
  attributeMapping: SsoAttributeMapping,
  roleMapping: SsoRoleMapping,
): SsoExternalIdentity {
  const verified = claims["email_verified"];

  return {
    email: readClaim(claims, attributeMapping.email) ?? "",
    name: readClaim(claims, attributeMapping.name),
    emailVerified: verified === true || verified === "true",
    groups: readGroups(claims, roleMapping.claim),
  };
}

export function mapRole(
  roleMapping: SsoRoleMapping,
  groups: string[],
  fallbackRole: MembershipRole,
): SsoRoleValue {
  const matched = roleMapping.rules.find((rule) => groups.includes(rule.value));

  if (matched) {
    return matched.role;
  }

  const fallback: SsoRoleValue = roleMapping.defaultRole ?? fallbackRole;

  // Owner is only reachable through an explicit rule, never through a default.
  return fallback === "owner" ? "member" : fallback;
}

export function normalizeAttributeMapping(value: unknown): SsoAttributeMapping {
  const record =
    typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const email =
    typeof record["email"] === "string" && record["email"].length > 0 ? record["email"] : "email";
  const name =
    typeof record["name"] === "string" && record["name"].length > 0 ? record["name"] : "name";

  return { email, name };
}

export function normalizeRoleMapping(value: unknown): SsoRoleMapping {
  const record =
    typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const claim =
    typeof record["claim"] === "string" && record["claim"].length > 0 ? record["claim"] : "groups";
  const rules = Array.isArray(record["rules"])
    ? record["rules"]
        .map((entry) => {
          if (typeof entry !== "object" || entry === null) {
            return null;
          }

          const rule = entry as Record<string, unknown>;
          const ruleValue = typeof rule["value"] === "string" ? rule["value"].trim() : "";
          const role = rule["role"];

          if (ruleValue.length === 0 || typeof role !== "string") {
            return null;
          }

          if (role !== "owner" && role !== "admin" && role !== "member" && role !== "viewer") {
            return null;
          }

          return { value: ruleValue, role };
        })
        .filter((entry): entry is { value: string; role: SsoRoleValue } => entry !== null)
    : [];
  const defaultRole = record["defaultRole"];
  const normalized: SsoRoleMapping = { claim, rules };

  if (defaultRole === "admin" || defaultRole === "member" || defaultRole === "viewer") {
    normalized.defaultRole = defaultRole;
  }

  return normalized;
}

export function hasExplicitOwnerRule(roleMapping: SsoRoleMapping): boolean {
  return roleMapping.rules.some((rule) => rule.role === "owner");
}
