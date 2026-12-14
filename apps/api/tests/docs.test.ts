import request from "supertest";
import { describe, expect, it } from "vitest";

import { createApp } from "../src/app";
import {
  livenessSchema,
  readinessSchema,
  systemStatusSchema,
} from "../src/modules/docs/openapi.schemas";

describe("OpenAPI documentation", () => {
  it("serves a valid OpenAPI 3.1 document", async () => {
    const response = await request(createApp()).get("/api/v1/openapi.json");

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.body).toMatchObject({
      openapi: "3.1.0",
      info: { title: "Kerjain Aja Dulu API" },
    });
  });

  it("registers the versioned and operational endpoints", async () => {
    const response = await request(createApp()).get("/api/v1/openapi.json");

    expect(Object.keys(response.body.paths)).toEqual(
      expect.arrayContaining([
        "/health",
        "/ready",
        "/api/v1/ping",
        "/api/v1/metrics",
        "/api/v1/auth/register",
        "/api/v1/auth/verify-email",
        "/api/v1/auth/resend-verification",
        "/api/v1/auth/login",
        "/api/v1/auth/logout",
        "/api/v1/auth/me",
        "/api/v1/auth/refresh",
        "/api/v1/auth/forgot-password",
        "/api/v1/auth/reset-password",
        "/api/v1/auth/change-password",
        "/api/v1/auth/oauth/{provider}",
        "/api/v1/auth/oauth/{provider}/callback",
        "/api/v1/organizations/current",
        "/api/v1/organizations/current/sso",
        "/api/v1/organizations/current/sso/test",
        "/api/v1/auth/sso/{orgSlug}",
        "/api/v1/auth/sso/oidc/{orgSlug}/start",
        "/api/v1/auth/sso/oidc/{orgSlug}/callback",
        "/api/v1/auth/sso/saml/{orgSlug}/start",
        "/api/v1/auth/sso/saml/{orgSlug}/acs",
        "/api/v1/auth/sso/saml/{orgSlug}/metadata",
        "/api/v1/organizations/current/members",
        "/api/v1/organizations/current/members/{membershipId}",
        "/api/v1/organizations/current/invitations",
        "/api/v1/organizations/current/invitations/{invitationId}",
        "/api/v1/invitations/{token}",
        "/api/v1/invitations/{token}/accept",
        "/api/v1/projects",
        "/api/v1/projects/{projectId}",
        "/api/v1/projects/{projectId}/archive",
        "/api/v1/projects/{projectId}/favorite",
        "/api/v1/projects/{projectId}/access",
        "/api/v1/projects/{projectId}/access/{userId}",
        "/api/v1/projects/{projectId}/boards",
        "/api/v1/projects/{projectId}/custom-fields",
        "/api/v1/custom-fields/{fieldId}",
        "/api/v1/cards/{cardId}/custom-fields/{fieldId}",
        "/api/v1/projects/{projectId}/views/filters",
        "/api/v1/projects/{projectId}/views/list",
        "/api/v1/projects/{projectId}/views/calendar",
        "/api/v1/boards/{boardId}",
        "/api/v1/boards/{boardId}/archive",
        "/api/v1/boards/{boardId}/favorite",
        "/api/v1/boards/{boardId}/labels",
        "/api/v1/labels/{labelId}",
        "/api/v1/cards/{cardId}",
        "/api/v1/cards/{cardId}/assignees",
        "/api/v1/cards/{cardId}/assignees/{userId}",
        "/api/v1/cards/{cardId}/labels/{labelId}",
        "/api/v1/cards/{cardId}/checklist-items",
        "/api/v1/checklist-items/{itemId}",
        "/api/v1/checklist-items/{itemId}/move",
        "/api/v1/cards/{cardId}/subtasks",
        "/api/v1/subtasks/{subtaskId}",
        "/api/v1/cards/{cardId}/comments",
        "/api/v1/comments/{commentId}",
        "/api/v1/cards/{cardId}/attachments",
        "/api/v1/cards/{cardId}/attachments/presign",
        "/api/v1/cards/{cardId}/attachments/complete",
        "/api/v1/attachments/{attachmentId}/download",
        "/api/v1/attachments/{attachmentId}",
        "/api/v1/cards/{cardId}/activities",
        "/api/v1/boards/{boardId}/activities",
        "/api/v1/boards/{boardId}/presence",
        "/api/v1/notifications",
        "/api/v1/notifications/unread-count",
        "/api/v1/notifications/read-all",
        "/api/v1/notifications/{notificationId}/read",
        "/api/v1/notification-preferences",
        "/api/v1/search",
        "/api/v1/users/me",
        "/api/v1/users/me/preferences",
      ]),
    );
  });

  it("exposes component schemas and the bearer auth scheme", async () => {
    const response = await request(createApp()).get("/api/v1/openapi.json");
    const { components } = response.body as {
      components: {
        schemas: Record<string, unknown>;
        securitySchemes: Record<string, unknown>;
      };
    };

    expect(Object.keys(components.schemas)).toEqual(
      expect.arrayContaining([
        "SystemStatus",
        "Liveness",
        "Readiness",
        "ProblemDetails",
        "RegisterRequest",
        "RegisterResponse",
        "VerifyEmailRequest",
        "VerifyEmailResponse",
        "ResendVerificationRequest",
        "ResendVerificationResponse",
        "LoginRequest",
        "LoginResponse",
        "MeResponse",
        "RefreshResponse",
        "ForgotPasswordRequest",
        "ForgotPasswordResponse",
        "ResetPasswordRequest",
        "ResetPasswordResponse",
        "ChangePasswordRequest",
        "ChangePasswordResponse",
        "Organization",
        "OrganizationResponse",
        "UpdateOrganizationRequest",
        "SsoConfig",
        "SsoConfigResponse",
        "UpdateSsoConfigRequest",
        "SsoTestResponse",
        "SsoTestCheck",
        "SsoPublicStatus",
        "SsoPublicStatusResponse",
        "SsoAttributeMapping",
        "SsoRoleMapping",
        "SsoRoleRule",
        "OrganizationMember",
        "MemberListResponse",
        "UpdateMemberRoleRequest",
        "UpdateMemberRoleResponse",
        "Invitation",
        "InvitationListResponse",
        "CreateInvitationRequest",
        "CreateInvitationResponse",
        "InvitationDetails",
        "AcceptInvitationRequest",
        "AcceptInvitationResponse",
        "Project",
        "ProjectResponse",
        "ProjectListResponse",
        "CreateProjectRequest",
        "UpdateProjectRequest",
        "ArchiveProjectRequest",
        "FavoriteProjectRequest",
        "ListProjectsQuery",
        "ProjectAccessMember",
        "ProjectAccessListResponse",
        "ProjectAccessResponse",
        "SetProjectAccessRequest",
        "Board",
        "BoardResponse",
        "BoardListResponse",
        "CreateBoardRequest",
        "UpdateBoardRequest",
        "ArchiveBoardRequest",
        "FavoriteBoardRequest",
        "ListBoardsQuery",
        "CardDetailResponse",
        "CustomField",
        "CustomFieldResponse",
        "CustomFieldCollectionResponse",
        "CreateCustomFieldRequest",
        "UpdateCustomFieldRequest",
        "SetCustomFieldValueRequest",
        "CustomFieldValueResponse",
        "ViewFilterMetadataResponse",
        "ViewListResponse",
        "ViewCalendarResponse",
        "SetAssigneesRequest",
        "CardAssignee",
        "Subtask",
        "Label",
        "LabelResponse",
        "LabelCollectionResponse",
        "CreateLabelRequest",
        "UpdateLabelRequest",
        "ChecklistItem",
        "ChecklistItemResponse",
        "ChecklistCollectionResponse",
        "CreateChecklistItemRequest",
        "UpdateChecklistItemRequest",
        "MoveChecklistItemRequest",
        "CreateSubtaskRequest",
        "UpdateSubtaskRequest",
        "SubtaskResponse",
        "SubtaskCollectionResponse",
        "Comment",
        "CommentResponse",
        "CommentCollectionResponse",
        "CreateCommentRequest",
        "UpdateCommentRequest",
        "Attachment",
        "AttachmentResponse",
        "AttachmentCollectionResponse",
        "PresignAttachmentRequest",
        "PresignAttachmentResponse",
        "CompleteAttachmentRequest",
        "AttachmentDownloadResponse",
        "Activity",
        "ActivityListResponse",
        "ActivityQuery",
        "PresenceMember",
        "PresenceResponse",
        "Notification",
        "NotificationListResponse",
        "NotificationResponse",
        "NotificationQuery",
        "UnreadCountResponse",
        "NotificationPreference",
        "NotificationPreferencesResponse",
        "UpdateNotificationPreferencesRequest",
        "MarkAllReadResponse",
        "SearchResult",
        "SearchResponse",
        "SearchQuery",
        "UserPreferences",
        "UserProfile",
        "UserProfileResponse",
        "UpdateUserProfileRequest",
        "UpdateUserPreferencesRequest",
      ]),
    );
    expect(components.securitySchemes["bearerAuth"]).toEqual({
      type: "http",
      scheme: "bearer",
      bearerFormat: "JWT",
    });
    expect(components.securitySchemes["metricsBearerAuth"]).toMatchObject({
      type: "http",
      scheme: "bearer",
    });
  });

  it("documents RFC 7807 problem responses with stable codes", async () => {
    const response = await request(createApp()).get("/api/v1/openapi.json");
    const ping = response.body.paths["/api/v1/ping"].get;
    const register = response.body.paths["/api/v1/auth/register"].post;
    const problem = response.body.components.schemas.ProblemDetails;

    expect(ping.responses["400"].content).toHaveProperty("application/problem+json");
    expect(ping.responses["500"].content).toHaveProperty("application/problem+json");
    expect(register.responses["403"].content).toHaveProperty("application/problem+json");
    expect(register.responses["409"].content).toHaveProperty("application/problem+json");
    expect(
      response.body.paths["/api/v1/organizations/current/invitations"].post.responses["409"]
        .content,
    ).toHaveProperty("application/problem+json");
    expect(problem.properties.code).toEqual({ type: "string" });
  });

  it("keeps documented schemas in sync with the live responses", async () => {
    const app = createApp({
      readinessChecks: {
        database: () => Promise.resolve(),
        redis: () => Promise.resolve(),
      },
    });

    const ping = await request(app).get("/api/v1/ping");
    const health = await request(app).get("/health");
    const ready = await request(app).get("/ready");

    expect(systemStatusSchema.safeParse(ping.body).success).toBe(true);
    expect(livenessSchema.safeParse(health.body).success).toBe(true);
    expect(readinessSchema.safeParse(ready.body).success).toBe(true);
  });

  it("serves the Scalar API reference pointing at the OpenAPI document", async () => {
    const response = await request(createApp()).get("/api/v1/docs");

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("text/html");
    expect(response.text).toContain("/api/v1/openapi.json");
  });
});
