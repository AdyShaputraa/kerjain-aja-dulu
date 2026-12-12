import { OpenAPIRegistry, OpenApiGeneratorV31 } from "@asteasolutions/zod-to-openapi";

import {
  changePasswordRequestSchema,
  changePasswordResponseSchema,
  forgotPasswordRequestSchema,
  forgotPasswordResponseSchema,
  loginRequestSchema,
  loginResponseSchema,
  meResponseSchema,
  refreshResponseSchema,
  registerRequestSchema,
  registerResponseSchema,
  resendVerificationRequestSchema,
  resendVerificationResponseSchema,
  resetPasswordRequestSchema,
  resetPasswordResponseSchema,
  verifyEmailRequestSchema,
  verifyEmailResponseSchema,
} from "../../lib/contracts/auth.js";
import {
  memberListResponseSchema,
  memberSchema,
  organizationResponseSchema,
  organizationSchema,
  updateMemberRoleRequestSchema,
  updateMemberRoleResponseSchema,
  updateOrganizationRequestSchema,
} from "../../lib/contracts/organizations.js";
import { z } from "../../lib/zod.js";

import {
  livenessSchema,
  problemDetailsSchema,
  readinessSchema,
  systemStatusSchema,
} from "./openapi.schemas.js";

import type { OpenAPIObject } from "openapi3-ts/oas31";

const registry = new OpenAPIRegistry();

const systemStatus = registry.register("SystemStatus", systemStatusSchema);
const liveness = registry.register("Liveness", livenessSchema);
const readiness = registry.register("Readiness", readinessSchema);
const problemDetails = registry.register("ProblemDetails", problemDetailsSchema);
const registerRequest = registry.register("RegisterRequest", registerRequestSchema);
const registerResponse = registry.register("RegisterResponse", registerResponseSchema);
const verifyEmailRequest = registry.register("VerifyEmailRequest", verifyEmailRequestSchema);
const verifyEmailResponse = registry.register("VerifyEmailResponse", verifyEmailResponseSchema);
const resendVerificationRequest = registry.register(
  "ResendVerificationRequest",
  resendVerificationRequestSchema,
);
const resendVerificationResponse = registry.register(
  "ResendVerificationResponse",
  resendVerificationResponseSchema,
);
const loginRequest = registry.register("LoginRequest", loginRequestSchema);
const loginResponse = registry.register("LoginResponse", loginResponseSchema);
const meResponse = registry.register("MeResponse", meResponseSchema);
const refreshResponse = registry.register("RefreshResponse", refreshResponseSchema);
const forgotPasswordRequest = registry.register(
  "ForgotPasswordRequest",
  forgotPasswordRequestSchema,
);
const forgotPasswordResponse = registry.register(
  "ForgotPasswordResponse",
  forgotPasswordResponseSchema,
);
const resetPasswordRequest = registry.register("ResetPasswordRequest", resetPasswordRequestSchema);
const resetPasswordResponse = registry.register(
  "ResetPasswordResponse",
  resetPasswordResponseSchema,
);
const changePasswordRequest = registry.register(
  "ChangePasswordRequest",
  changePasswordRequestSchema,
);
const changePasswordResponse = registry.register(
  "ChangePasswordResponse",
  changePasswordResponseSchema,
);
registry.register("Organization", organizationSchema);
const organizationResponse = registry.register("OrganizationResponse", organizationResponseSchema);
const updateOrganizationRequest = registry.register(
  "UpdateOrganizationRequest",
  updateOrganizationRequestSchema,
);
registry.register("OrganizationMember", memberSchema);
const memberListResponse = registry.register("MemberListResponse", memberListResponseSchema);
const updateMemberRoleRequest = registry.register(
  "UpdateMemberRoleRequest",
  updateMemberRoleRequestSchema,
);
const updateMemberRoleResponse = registry.register(
  "UpdateMemberRoleResponse",
  updateMemberRoleResponseSchema,
);
registry.registerComponent("securitySchemes", "bearerAuth", {
  type: "http",
  scheme: "bearer",
  bearerFormat: "JWT",
});

const problemContent = {
  "application/problem+json": {
    schema: problemDetails,
  },
};

const rateLimitedResponse = {
  description: "Too many attempts. Try again after the Retry-After delay.",
  headers: {
    "Retry-After": {
      description: "Seconds to wait before retrying.",
      schema: { type: "string" },
    },
  },
  content: problemContent,
} as const;

registry.registerPath({
  method: "get",
  path: "/health",
  tags: ["Health"],
  summary: "Liveness probe",
  responses: {
    200: {
      description: "The API process is running.",
      content: {
        "application/json": { schema: liveness },
      },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/ready",
  tags: ["Health"],
  summary: "Readiness probe",
  description: "Reports PostgreSQL and Redis connectivity.",
  responses: {
    200: {
      description: "Every dependency is available.",
      content: {
        "application/json": { schema: readiness },
      },
    },
    503: {
      description: "At least one dependency is unavailable.",
      content: {
        "application/json": { schema: readiness },
      },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/ping",
  tags: ["System"],
  summary: "Ping the API",
  responses: {
    200: {
      description: "The API responds with its status.",
      content: {
        "application/json": { schema: systemStatus },
      },
    },
    400: {
      description: "The request failed validation.",
      content: problemContent,
    },
    401: {
      description: "Authentication is required.",
      content: problemContent,
    },
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/register",
  tags: ["Auth"],
  summary: "Register with an allowed email domain",
  description:
    "Creates an unverified account and sends a single-use verification email. Self-registration is limited to domains allowed by an organization.",
  request: {
    body: {
      content: {
        "application/json": {
          schema: registerRequest,
        },
      },
    },
  },
  responses: {
    201: {
      description: "The account was created and a verification email was sent.",
      content: {
        "application/json": { schema: registerResponse },
      },
    },
    400: {
      description: "The request failed validation.",
      content: problemContent,
    },
    403: {
      description: "The email domain is not allowed to register.",
      content: problemContent,
    },
    409: {
      description: "An account with this email already exists.",
      content: problemContent,
    },
    502: {
      description: "The verification email could not be delivered.",
      content: problemContent,
    },
    429: rateLimitedResponse,
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/verify-email",
  tags: ["Auth"],
  summary: "Verify an email address",
  description: "Consumes a single-use verification token and activates the invited membership.",
  request: {
    body: {
      content: {
        "application/json": {
          schema: verifyEmailRequest,
        },
      },
    },
  },
  responses: {
    200: {
      description: "The email address is verified.",
      content: {
        "application/json": { schema: verifyEmailResponse },
      },
    },
    400: {
      description: "The token is invalid, expired, or already used.",
      content: problemContent,
    },
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/resend-verification",
  tags: ["Auth"],
  summary: "Resend the verification email",
  description:
    "Always responds with 202 to avoid exposing whether an account exists or is already verified.",
  request: {
    body: {
      content: {
        "application/json": {
          schema: resendVerificationRequest,
        },
      },
    },
  },
  responses: {
    202: {
      description: "The request was accepted. An email is sent only for unverified accounts.",
      content: {
        "application/json": { schema: resendVerificationResponse },
      },
    },
    400: {
      description: "The request failed validation.",
      content: problemContent,
    },
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/login",
  tags: ["Auth"],
  summary: "Log in with email and password",
  description:
    "Returns a 15 minute access token and sets a 30 day httpOnly refresh cookie. Failed logins use a generic 401 to avoid account enumeration.",
  request: {
    body: {
      content: {
        "application/json": {
          schema: loginRequest,
        },
      },
    },
  },
  responses: {
    200: {
      description: "The credentials are valid.",
      headers: {
        "Set-Cookie": {
          description: "Refresh token cookie (httpOnly, SameSite=Lax).",
          schema: { type: "string" },
        },
      },
      content: {
        "application/json": { schema: loginResponse },
      },
    },
    400: {
      description: "The request failed validation.",
      content: problemContent,
    },
    401: {
      description: "The email or password is invalid.",
      content: problemContent,
    },
    403: {
      description: "The email address has not been verified.",
      content: problemContent,
    },
    429: rateLimitedResponse,
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/refresh",
  tags: ["Auth"],
  summary: "Rotate the refresh token",
  description:
    "Consumes the refresh cookie, revokes the old token, issues a new access token, and sets a new refresh cookie. Reusing a rotated token revokes the whole token family.",
  responses: {
    200: {
      description: "The refresh token was rotated.",
      headers: {
        "Set-Cookie": {
          description: "Rotated refresh token cookie (httpOnly, SameSite=Lax).",
          schema: { type: "string" },
        },
      },
      content: {
        "application/json": { schema: refreshResponse },
      },
    },
    401: {
      description: "The refresh token is missing, invalid, expired, or reused.",
      content: problemContent,
    },
    403: {
      description: "The CSRF token is missing or invalid.",
      content: problemContent,
    },
    429: rateLimitedResponse,
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/logout",
  tags: ["Auth"],
  summary: "Log out the current session",
  description:
    "Revokes the refresh token family from the cookie and always responds with 204, even without a valid cookie.",
  responses: {
    204: {
      description: "The session was cleared.",
    },
    403: {
      description: "The CSRF token is missing or invalid.",
      content: problemContent,
    },
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/auth/me",
  tags: ["Auth"],
  summary: "Read the current user",
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "The authenticated user and active memberships.",
      content: {
        "application/json": { schema: meResponse },
      },
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/forgot-password",
  tags: ["Auth"],
  summary: "Request a password reset email",
  description:
    "Always responds with 202 to avoid exposing whether an account exists. Valid accounts receive a single-use reset link valid for 30 minutes.",
  request: {
    body: {
      content: {
        "application/json": {
          schema: forgotPasswordRequest,
        },
      },
    },
  },
  responses: {
    202: {
      description: "The reset request was accepted.",
      content: {
        "application/json": { schema: forgotPasswordResponse },
      },
    },
    400: {
      description: "The request failed validation.",
      content: problemContent,
    },
    429: rateLimitedResponse,
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/reset-password",
  tags: ["Auth"],
  summary: "Reset a password with a single-use token",
  description:
    "Consumes the reset token, updates the password hash, and revokes every refresh token for the user.",
  request: {
    body: {
      content: {
        "application/json": {
          schema: resetPasswordRequest,
        },
      },
    },
  },
  responses: {
    200: {
      description: "The password was reset and all sessions were revoked.",
      content: {
        "application/json": { schema: resetPasswordResponse },
      },
    },
    400: {
      description: "The token is invalid, expired, or already used.",
      content: problemContent,
    },
    429: rateLimitedResponse,
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/change-password",
  tags: ["Auth"],
  summary: "Change the current user's password",
  security: [{ bearerAuth: [] }],
  description:
    "Requires the current password, updates the password hash, and revokes every refresh token for the user.",
  request: {
    body: {
      content: {
        "application/json": {
          schema: changePasswordRequest,
        },
      },
    },
  },
  responses: {
    200: {
      description: "The password was changed and all sessions were revoked.",
      content: {
        "application/json": { schema: changePasswordResponse },
      },
    },
    400: {
      description: "The current password is incorrect or the new password is invalid.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/auth/oauth/{provider}",
  tags: ["Auth"],
  summary: "Start an OAuth login",
  description:
    "Redirects to Google or GitHub with a signed state cookie and PKCE challenge. Only configured providers are available.",
  request: {
    params: z.object({ provider: z.enum(["google", "github"]) }),
  },
  responses: {
    302: {
      description: "Redirect to the provider authorization page.",
      headers: {
        Location: {
          description: "Provider authorization URL.",
          schema: { type: "string" },
        },
      },
    },
    404: {
      description: "The provider is unknown or not configured.",
      content: problemContent,
    },
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/auth/oauth/{provider}/callback",
  tags: ["Auth"],
  summary: "Handle an OAuth callback",
  description:
    "Validates state and PKCE, exchanges the code, links or creates the account, sets the refresh cookie, and redirects to the web app. Invalid state returns 400 without creating a session; policy failures redirect to the login page with an error code.",
  request: {
    params: z.object({ provider: z.enum(["google", "github"]) }),
  },
  responses: {
    302: {
      description: "Redirect to the web app or login page.",
      headers: {
        Location: {
          description: "Web app callback or login URL with an error code.",
          schema: { type: "string" },
        },
      },
    },
    400: {
      description: "The state is invalid or the callback is missing a code.",
      content: problemContent,
    },
    404: {
      description: "The provider is unknown or not configured.",
      content: problemContent,
    },
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/organizations/current",
  tags: ["Organizations"],
  summary: "Read the current organization",
  security: [{ bearerAuth: [] }],
  description:
    "Resolves the organization from X-Organization-Id or the caller's first active membership.",
  responses: {
    200: {
      description: "The current organization settings.",
      content: {
        "application/json": { schema: organizationResponse },
      },
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The organization was not found or is not visible to the caller.",
      content: problemContent,
    },
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "patch",
  path: "/api/v1/organizations/current",
  tags: ["Organizations"],
  summary: "Update the current organization",
  security: [{ bearerAuth: [] }],
  description:
    "Only organization owners can update the name, slug, allowed email domains, or default role.",
  request: {
    body: {
      content: {
        "application/json": {
          schema: updateOrganizationRequest,
        },
      },
    },
  },
  responses: {
    200: {
      description: "The organization settings were updated.",
      content: {
        "application/json": { schema: organizationResponse },
      },
    },
    400: {
      description: "The request failed validation.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller is not an organization owner.",
      content: problemContent,
    },
    409: {
      description: "The slug is already in use.",
      content: problemContent,
    },
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/organizations/current/members",
  tags: ["Members"],
  summary: "List active organization members",
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "Active members ordered by role rank.",
      content: {
        "application/json": { schema: memberListResponse },
      },
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The organization was not found or is not visible to the caller.",
      content: problemContent,
    },
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "patch",
  path: "/api/v1/organizations/current/members/{membershipId}",
  tags: ["Members"],
  summary: "Change a member's organization role",
  security: [{ bearerAuth: [] }],
  description:
    "Owners can assign every role; admins can assign member and viewer roles. The last active owner cannot be demoted.",
  request: {
    params: z.object({ membershipId: z.uuid() }),
    body: {
      content: {
        "application/json": {
          schema: updateMemberRoleRequest,
        },
      },
    },
  },
  responses: {
    200: {
      description: "The member role was updated.",
      content: {
        "application/json": { schema: updateMemberRoleResponse },
      },
    },
    400: {
      description: "The request failed validation.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot change this member's role.",
      content: problemContent,
    },
    404: {
      description: "The membership was not found in the current organization.",
      content: problemContent,
    },
    409: {
      description: "The change would remove the last active owner.",
      content: problemContent,
    },
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "delete",
  path: "/api/v1/organizations/current/members/{membershipId}",
  tags: ["Members"],
  summary: "Remove a member from the organization",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ membershipId: z.uuid() }),
  },
  responses: {
    204: {
      description: "The member was removed.",
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot remove this member.",
      content: problemContent,
    },
    404: {
      description: "The membership was not found in the current organization.",
      content: problemContent,
    },
    409: {
      description: "The removal would remove the last active owner.",
      content: problemContent,
    },
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

export function generateOpenApiDocument(): OpenAPIObject {
  const generator = new OpenApiGeneratorV31(registry.definitions);

  return generator.generateDocument({
    openapi: "3.1.0",
    info: {
      title: "Kerjain Aja Dulu API",
      version: "0.0.0",
      description:
        "Internal collaboration API. Errors follow RFC 7807 and use application/problem+json.",
    },
    servers: [{ url: "/" }],
  });
}
