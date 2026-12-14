import { OpenAPIRegistry, OpenApiGeneratorV31 } from "@asteasolutions/zod-to-openapi";

import {
  activityListResponseSchema,
  activitySchema,
  activityQuerySchema,
} from "../../lib/contracts/activities.js";
import {
  attachmentCollectionResponseSchema,
  attachmentDownloadResponseSchema,
  attachmentResponseSchema,
  attachmentSchema,
  completeAttachmentRequestSchema,
  presignAttachmentRequestSchema,
  presignAttachmentResponseSchema,
} from "../../lib/contracts/attachments.js";
import { auditLogListResponseSchema, auditLogQuerySchema } from "../../lib/contracts/audit.js";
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
  automationProjectParamsSchema,
  automationRuleListResponseSchema,
  automationRuleParamsSchema,
  automationRuleResponseSchema,
  automationRunListResponseSchema,
  automationRunQuerySchema,
  createAutomationRuleRequestSchema,
  updateAutomationRuleRequestSchema,
} from "../../lib/contracts/automation.js";
import {
  assignCardSprintRequestSchema,
  backlogCardResponseSchema,
  backlogResponseSchema,
  moveBacklogCardRequestSchema,
} from "../../lib/contracts/backlog.js";
import {
  archiveBoardRequestSchema,
  boardListResponseSchema,
  boardResponseSchema,
  boardSchema,
  boardSnapshotQuerySchema,
  boardSnapshotResponseSchema,
  createBoardRequestSchema,
  favoriteBoardRequestSchema,
  listBoardsQuerySchema,
  updateBoardRequestSchema,
} from "../../lib/contracts/boards.js";
import {
  cardAssigneeSchema,
  cardDetailResponseSchema,
  setAssigneesRequestSchema,
  subtaskSchema,
} from "../../lib/contracts/card-details.js";
import {
  cardCollectionResponseSchema,
  cardResponseSchema,
  cardSchema,
  createCardRequestSchema,
  moveCardRequestSchema,
  updateCardRequestSchema,
} from "../../lib/contracts/cards.js";
import {
  checklistCollectionResponseSchema,
  checklistItemResponseSchema,
  checklistItemSchema,
  createChecklistItemRequestSchema,
  moveChecklistItemRequestSchema,
  updateChecklistItemRequestSchema,
} from "../../lib/contracts/checklists.js";
import {
  commentCollectionResponseSchema,
  commentResponseSchema,
  commentSchema,
  createCommentRequestSchema,
  updateCommentRequestSchema,
} from "../../lib/contracts/comments.js";
import {
  createCustomFieldRequestSchema,
  customFieldCollectionResponseSchema,
  customFieldResponseSchema,
  customFieldSchema,
  customFieldValueResponseSchema,
  setCustomFieldValueRequestSchema,
  updateCustomFieldRequestSchema,
} from "../../lib/contracts/custom-fields.js";
import {
  createLabelRequestSchema,
  labelCollectionResponseSchema,
  labelResponseSchema,
  labelSchema,
  updateLabelRequestSchema,
} from "../../lib/contracts/labels.js";
import {
  createListRequestSchema,
  listCollectionResponseSchema,
  listResponseSchema,
  listSchema,
  moveListRequestSchema,
  updateListRequestSchema,
} from "../../lib/contracts/lists.js";
import {
  notificationListResponseSchema,
  notificationPreferenceSchema,
  notificationPreferencesResponseSchema,
  notificationQuerySchema,
  notificationResponseSchema,
  notificationSchema,
  unreadCountResponseSchema,
  updateNotificationPreferencesRequestSchema,
} from "../../lib/contracts/notifications.js";
import {
  acceptInvitationRequestSchema,
  acceptInvitationResponseSchema,
  createInvitationRequestSchema,
  createInvitationResponseSchema,
  invitationDetailsSchema,
  invitationListResponseSchema,
  invitationSchema,
  memberListResponseSchema,
  memberSchema,
  organizationResponseSchema,
  organizationSchema,
  updateMemberRoleRequestSchema,
  updateMemberRoleResponseSchema,
  updateOrganizationRequestSchema,
} from "../../lib/contracts/organizations.js";
import {
  accountDeletionCancelRequestSchema,
  accountDeletionRequestSchema,
  accountDeletionResponseSchema,
  dataExportDownloadResponseSchema,
  dataExportListResponseSchema,
  dataExportResponseSchema,
  exportParamsSchema,
  retentionResponseSchema,
  updateRetentionRequestSchema,
} from "../../lib/contracts/privacy.js";
import {
  archiveProjectRequestSchema,
  createProjectRequestSchema,
  favoriteProjectRequestSchema,
  listProjectsQuerySchema,
  projectAccessListResponseSchema,
  projectAccessMemberSchema,
  projectAccessResponseSchema,
  projectListResponseSchema,
  projectResponseSchema,
  projectSchema,
  setProjectAccessRequestSchema,
  updateProjectRequestSchema,
} from "../../lib/contracts/projects.js";
import { presenceMemberSchema, presenceResponseSchema } from "../../lib/contracts/realtime.js";
import {
  burndownQuerySchema,
  projectReportParamsSchema,
  reportBurndownResponseSchema,
  reportRangeQuerySchema,
  reportSummaryResponseSchema,
  reportThroughputResponseSchema,
  reportWorkloadResponseSchema,
} from "../../lib/contracts/reports.js";
import {
  searchQuerySchema,
  searchResponseSchema,
  searchResultSchema,
} from "../../lib/contracts/search.js";
import {
  completeSprintRequestSchema,
  createSprintRequestSchema,
  sprintBoardResponseSchema,
  sprintCollectionResponseSchema,
  sprintResponseSchema,
  sprintSchema,
  startSprintRequestSchema,
  updateSprintRequestSchema,
} from "../../lib/contracts/sprints.js";
import {
  ssoAttributeMappingSchema,
  ssoConfigResponseSchema,
  ssoConfigSchema,
  ssoPublicStatusResponseSchema,
  ssoPublicStatusSchema,
  ssoRoleMappingSchema,
  ssoRoleRuleSchema,
  ssoTestCheckSchema,
  ssoTestResponseSchema,
  updateSsoConfigRequestSchema,
} from "../../lib/contracts/sso.js";
import {
  createSubtaskRequestSchema,
  updateSubtaskRequestSchema,
} from "../../lib/contracts/subtasks.js";
import {
  recoveryCodeResponseSchema,
  twoFactorChallengeRequestSchema,
  twoFactorChallengeResponseSchema,
  twoFactorDisableRequestSchema,
  twoFactorEnrollmentResponseSchema,
  twoFactorRecoverResponseSchema,
  twoFactorStatusResponseSchema,
  twoFactorVerifyRequestSchema,
  twoFactorVerifyResponseSchema,
} from "../../lib/contracts/two-factor.js";
import {
  updateUserPreferencesRequestSchema,
  updateUserProfileRequestSchema,
  userPreferencesSchema,
  userProfileResponseSchema,
  userProfileSchema,
} from "../../lib/contracts/users.js";
import {
  viewCalendarQuerySchema,
  viewCalendarResponseSchema,
  viewFilterMetadataResponseSchema,
  viewListQuerySchema,
  viewListResponseSchema,
} from "../../lib/contracts/views.js";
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
registry.register("Invitation", invitationSchema);
const invitationListResponse = registry.register(
  "InvitationListResponse",
  invitationListResponseSchema,
);
const createInvitationRequest = registry.register(
  "CreateInvitationRequest",
  createInvitationRequestSchema,
);
const createInvitationResponse = registry.register(
  "CreateInvitationResponse",
  createInvitationResponseSchema,
);
const invitationDetails = registry.register("InvitationDetails", invitationDetailsSchema);
const acceptInvitationRequest = registry.register(
  "AcceptInvitationRequest",
  acceptInvitationRequestSchema,
);
const acceptInvitationResponse = registry.register(
  "AcceptInvitationResponse",
  acceptInvitationResponseSchema,
);
registry.register("SsoAttributeMapping", ssoAttributeMappingSchema);
registry.register("SsoRoleRule", ssoRoleRuleSchema);
registry.register("SsoRoleMapping", ssoRoleMappingSchema);
registry.register("SsoConfig", ssoConfigSchema);
const ssoConfigResponse = registry.register("SsoConfigResponse", ssoConfigResponseSchema);
const updateSsoConfigRequest = registry.register(
  "UpdateSsoConfigRequest",
  updateSsoConfigRequestSchema,
);
registry.register("SsoTestCheck", ssoTestCheckSchema);
const ssoTestResponse = registry.register("SsoTestResponse", ssoTestResponseSchema);
registry.register("SsoPublicStatus", ssoPublicStatusSchema);
const ssoPublicStatusResponse = registry.register(
  "SsoPublicStatusResponse",
  ssoPublicStatusResponseSchema,
);
registry.register("Project", projectSchema);
const projectResponse = registry.register("ProjectResponse", projectResponseSchema);
const projectListResponse = registry.register("ProjectListResponse", projectListResponseSchema);
const createProjectRequest = registry.register("CreateProjectRequest", createProjectRequestSchema);
const updateProjectRequest = registry.register("UpdateProjectRequest", updateProjectRequestSchema);
const archiveProjectRequest = registry.register(
  "ArchiveProjectRequest",
  archiveProjectRequestSchema,
);
const favoriteProjectRequest = registry.register(
  "FavoriteProjectRequest",
  favoriteProjectRequestSchema,
);
const listProjectsQuery = registry.register("ListProjectsQuery", listProjectsQuerySchema);
registry.register("ProjectAccessMember", projectAccessMemberSchema);
const projectAccessListResponse = registry.register(
  "ProjectAccessListResponse",
  projectAccessListResponseSchema,
);
const projectAccessResponse = registry.register(
  "ProjectAccessResponse",
  projectAccessResponseSchema,
);
const setProjectAccessRequest = registry.register(
  "SetProjectAccessRequest",
  setProjectAccessRequestSchema,
);
registry.register("Board", boardSchema);
const boardResponse = registry.register("BoardResponse", boardResponseSchema);
const boardListResponse = registry.register("BoardListResponse", boardListResponseSchema);
const createBoardRequest = registry.register("CreateBoardRequest", createBoardRequestSchema);
const updateBoardRequest = registry.register("UpdateBoardRequest", updateBoardRequestSchema);
const archiveBoardRequest = registry.register("ArchiveBoardRequest", archiveBoardRequestSchema);
const favoriteBoardRequest = registry.register("FavoriteBoardRequest", favoriteBoardRequestSchema);
const listBoardsQuery = registry.register("ListBoardsQuery", listBoardsQuerySchema);
const boardSnapshotResponse = registry.register(
  "BoardSnapshotResponse",
  boardSnapshotResponseSchema,
);
registry.register("List", listSchema);
const listResponse = registry.register("ListResponse", listResponseSchema);
const listCollectionResponse = registry.register(
  "ListCollectionResponse",
  listCollectionResponseSchema,
);
const createListRequest = registry.register("CreateListRequest", createListRequestSchema);
const updateListRequest = registry.register("UpdateListRequest", updateListRequestSchema);
const moveListRequest = registry.register("MoveListRequest", moveListRequestSchema);
registry.register("Card", cardSchema);
const cardResponse = registry.register("CardResponse", cardResponseSchema);
const cardCollectionResponse = registry.register(
  "CardCollectionResponse",
  cardCollectionResponseSchema,
);
const createCardRequest = registry.register("CreateCardRequest", createCardRequestSchema);
const updateCardRequest = registry.register("UpdateCardRequest", updateCardRequestSchema);
const moveCardRequest = registry.register("MoveCardRequest", moveCardRequestSchema);
const cardDetailResponse = registry.register("CardDetailResponse", cardDetailResponseSchema);
registry.register("CustomField", customFieldSchema);
const customFieldResponse = registry.register("CustomFieldResponse", customFieldResponseSchema);
const customFieldCollectionResponse = registry.register(
  "CustomFieldCollectionResponse",
  customFieldCollectionResponseSchema,
);
const createCustomFieldRequest = registry.register(
  "CreateCustomFieldRequest",
  createCustomFieldRequestSchema,
);
const updateCustomFieldRequest = registry.register(
  "UpdateCustomFieldRequest",
  updateCustomFieldRequestSchema,
);
const setCustomFieldValueRequest = registry.register(
  "SetCustomFieldValueRequest",
  setCustomFieldValueRequestSchema,
);
const customFieldValueResponse = registry.register(
  "CustomFieldValueResponse",
  customFieldValueResponseSchema,
);
const viewFilterMetadataResponse = registry.register(
  "ViewFilterMetadataResponse",
  viewFilterMetadataResponseSchema,
);
const viewListResponse = registry.register("ViewListResponse", viewListResponseSchema);
const viewCalendarResponse = registry.register("ViewCalendarResponse", viewCalendarResponseSchema);
registry.register("Sprint", sprintSchema);
const sprintResponse = registry.register("SprintResponse", sprintResponseSchema);
const sprintCollectionResponse = registry.register(
  "SprintCollectionResponse",
  sprintCollectionResponseSchema,
);
const sprintBoardResponse = registry.register("SprintBoardResponse", sprintBoardResponseSchema);
const createSprintRequest = registry.register("CreateSprintRequest", createSprintRequestSchema);
const updateSprintRequest = registry.register("UpdateSprintRequest", updateSprintRequestSchema);
const startSprintRequest = registry.register("StartSprintRequest", startSprintRequestSchema);
const completeSprintRequest = registry.register(
  "CompleteSprintRequest",
  completeSprintRequestSchema,
);
const backlogResponse = registry.register("BacklogResponse", backlogResponseSchema);
const backlogCardResponse = registry.register("BacklogCardResponse", backlogCardResponseSchema);
const assignCardSprintRequest = registry.register(
  "AssignCardSprintRequest",
  assignCardSprintRequestSchema,
);
const moveBacklogCardRequest = registry.register(
  "MoveBacklogCardRequest",
  moveBacklogCardRequestSchema,
);
const setAssigneesRequest = registry.register("SetAssigneesRequest", setAssigneesRequestSchema);
registry.register("CardAssignee", cardAssigneeSchema);
registry.register("Subtask", subtaskSchema);
registry.register("Label", labelSchema);
const labelResponse = registry.register("LabelResponse", labelResponseSchema);
const labelCollectionResponse = registry.register(
  "LabelCollectionResponse",
  labelCollectionResponseSchema,
);
const createLabelRequest = registry.register("CreateLabelRequest", createLabelRequestSchema);
const updateLabelRequest = registry.register("UpdateLabelRequest", updateLabelRequestSchema);
registry.register("ChecklistItem", checklistItemSchema);
const checklistItemResponse = registry.register(
  "ChecklistItemResponse",
  checklistItemResponseSchema,
);
const checklistCollectionResponse = registry.register(
  "ChecklistCollectionResponse",
  checklistCollectionResponseSchema,
);
const createChecklistItemRequest = registry.register(
  "CreateChecklistItemRequest",
  createChecklistItemRequestSchema,
);
const updateChecklistItemRequest = registry.register(
  "UpdateChecklistItemRequest",
  updateChecklistItemRequestSchema,
);
const moveChecklistItemRequest = registry.register(
  "MoveChecklistItemRequest",
  moveChecklistItemRequestSchema,
);
const createSubtaskRequest = registry.register("CreateSubtaskRequest", createSubtaskRequestSchema);
const updateSubtaskRequest = registry.register("UpdateSubtaskRequest", updateSubtaskRequestSchema);
const subtaskResponse = registry.register("SubtaskResponse", z.object({ subtask: subtaskSchema }));
const subtaskCollectionResponse = registry.register(
  "SubtaskCollectionResponse",
  z.object({ subtasks: z.array(subtaskSchema) }),
);
registry.register("Comment", commentSchema);
const commentResponse = registry.register("CommentResponse", commentResponseSchema);
const commentCollectionResponse = registry.register(
  "CommentCollectionResponse",
  commentCollectionResponseSchema,
);
const createCommentRequest = registry.register("CreateCommentRequest", createCommentRequestSchema);
const updateCommentRequest = registry.register("UpdateCommentRequest", updateCommentRequestSchema);
registry.register("Attachment", attachmentSchema);
const attachmentResponse = registry.register("AttachmentResponse", attachmentResponseSchema);
const attachmentCollectionResponse = registry.register(
  "AttachmentCollectionResponse",
  attachmentCollectionResponseSchema,
);
const presignAttachmentRequest = registry.register(
  "PresignAttachmentRequest",
  presignAttachmentRequestSchema,
);
const presignAttachmentResponse = registry.register(
  "PresignAttachmentResponse",
  presignAttachmentResponseSchema,
);
const completeAttachmentRequest = registry.register(
  "CompleteAttachmentRequest",
  completeAttachmentRequestSchema,
);
const attachmentDownloadResponse = registry.register(
  "AttachmentDownloadResponse",
  attachmentDownloadResponseSchema,
);
registry.register("Activity", activitySchema);
const activityListResponse = registry.register("ActivityListResponse", activityListResponseSchema);
const activityQuery = registry.register("ActivityQuery", activityQuerySchema);
registry.register("PresenceMember", presenceMemberSchema);
const presenceResponse = registry.register("PresenceResponse", presenceResponseSchema);
registry.register("SearchResult", searchResultSchema);
const searchResponse = registry.register("SearchResponse", searchResponseSchema);
const searchQuery = registry.register("SearchQuery", searchQuerySchema);
registry.register("UserPreferences", userPreferencesSchema);
registry.register("UserProfile", userProfileSchema);
const userProfileResponse = registry.register("UserProfileResponse", userProfileResponseSchema);
const updateUserProfileRequest = registry.register(
  "UpdateUserProfileRequest",
  updateUserProfileRequestSchema,
);
const updateUserPreferencesRequest = registry.register(
  "UpdateUserPreferencesRequest",
  updateUserPreferencesRequestSchema,
);
registry.register("Notification", notificationSchema);
const notificationListResponse = registry.register(
  "NotificationListResponse",
  notificationListResponseSchema,
);
const notificationResponse = registry.register("NotificationResponse", notificationResponseSchema);
const notificationQuery = registry.register("NotificationQuery", notificationQuerySchema);
const unreadCountResponse = registry.register("UnreadCountResponse", unreadCountResponseSchema);
registry.register("NotificationPreference", notificationPreferenceSchema);
const notificationPreferencesResponse = registry.register(
  "NotificationPreferencesResponse",
  notificationPreferencesResponseSchema,
);
const updateNotificationPreferencesRequest = registry.register(
  "UpdateNotificationPreferencesRequest",
  updateNotificationPreferencesRequestSchema,
);
const markAllReadResponse = registry.register(
  "MarkAllReadResponse",
  z.object({ updated: z.number().int().nonnegative(), unreadCount: z.literal(0) }),
);

registry.registerComponent("securitySchemes", "bearerAuth", {
  type: "http",
  scheme: "bearer",
  bearerFormat: "JWT",
});

registry.registerComponent("securitySchemes", "metricsBearerAuth", {
  type: "http",
  scheme: "bearer",
  description: "Static token from METRICS_TOKEN.",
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
  method: "get",
  path: "/api/v1/metrics",
  tags: ["Observability"],
  summary: "Read Prometheus metrics",
  description:
    "Requires the static METRICS_TOKEN bearer token. Returns HTTP, dependency, and background queue metrics.",
  security: [{ metricsBearerAuth: [] }],
  responses: {
    200: {
      description: "Prometheus text exposition.",
      content: {
        "text/plain": { schema: z.string() },
      },
    },
    401: {
      description: "The metrics token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "Metrics are disabled because METRICS_TOKEN is not configured.",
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
    202: {
      description: "A two-factor challenge is required before a session is created.",
      content: {
        "application/json": { schema: twoFactorChallengeResponseSchema },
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
      description: "The email address has not been verified, or the account is pending deletion.",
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

registry.registerPath({
  method: "get",
  path: "/api/v1/organizations/current/invitations",
  tags: ["Invitations"],
  summary: "List pending invitations",
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "Pending invitations that have not expired.",
      content: {
        "application/json": { schema: invitationListResponse },
      },
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot view invitations.",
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
  path: "/api/v1/organizations/current/invitations",
  tags: ["Invitations"],
  summary: "Invite a member by email",
  security: [{ bearerAuth: [] }],
  description:
    "Creates a single-use invitation valid for 7 days and emails an acceptance link. Owners can invite any role; admins can invite member and viewer roles.",
  request: {
    body: {
      content: {
        "application/json": {
          schema: createInvitationRequest,
        },
      },
    },
  },
  responses: {
    201: {
      description: "The invitation was created and the email was sent.",
      content: {
        "application/json": { schema: createInvitationResponse },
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
      description: "The caller cannot invite that role.",
      content: problemContent,
    },
    409: {
      description: "The email is already a member or already has a pending invitation.",
      content: problemContent,
    },
    502: {
      description: "The invitation email could not be delivered.",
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
  path: "/api/v1/organizations/current/invitations/{invitationId}",
  tags: ["Invitations"],
  summary: "Revoke a pending invitation",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ invitationId: z.uuid() }),
  },
  responses: {
    204: {
      description: "The invitation was revoked.",
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot revoke invitations.",
      content: problemContent,
    },
    404: {
      description: "The invitation was not found in the current organization.",
      content: problemContent,
    },
    409: {
      description: "The invitation was already accepted.",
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
  path: "/api/v1/invitations/{token}",
  tags: ["Invitations"],
  summary: "Read an invitation by token",
  description: "Public endpoint used by the acceptance page. It never returns the token hash.",
  request: {
    params: z.object({ token: z.string().min(20).max(512) }),
  },
  responses: {
    200: {
      description: "The pending invitation summary.",
      content: {
        "application/json": { schema: invitationDetails },
      },
    },
    404: {
      description: "The invitation token is unknown or the organization was deleted.",
      content: problemContent,
    },
    410: {
      description: "The invitation was already accepted, revoked, or has expired.",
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
  path: "/api/v1/invitations/{token}/accept",
  tags: ["Invitations"],
  summary: "Accept an invitation",
  description:
    "Signed-in users can accept an invitation for their own email. New users set a password and name to create a verified account and active membership. Tokens are single use.",
  request: {
    params: z.object({ token: z.string().min(20).max(512) }),
    body: {
      required: false,
      content: {
        "application/json": {
          schema: acceptInvitationRequest,
        },
      },
    },
  },
  responses: {
    200: {
      description: "The invitation was accepted and the membership is active.",
      content: {
        "application/json": { schema: acceptInvitationResponse },
      },
    },
    400: {
      description: "The request failed validation or account setup is required.",
      content: problemContent,
    },
    401: {
      description: "Sign in is required to accept an invitation for an existing account.",
      content: problemContent,
    },
    403: {
      description: "The invitation belongs to a different email.",
      content: problemContent,
    },
    404: {
      description: "The invitation token is unknown.",
      content: problemContent,
    },
    410: {
      description: "The invitation was already accepted, revoked, or has expired.",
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
  path: "/api/v1/projects",
  tags: ["Projects"],
  summary: "List projects",
  security: [{ bearerAuth: [] }],
  description:
    "Lists non-deleted projects in the active organization. Archived projects are hidden by default; use archived=all to include them. Favorites are returned per caller.",
  request: {
    query: listProjectsQuery,
  },
  responses: {
    200: {
      description: "Projects ordered by newest first.",
      content: {
        "application/json": { schema: projectListResponse },
      },
    },
    400: {
      description: "The query failed validation.",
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
  method: "post",
  path: "/api/v1/projects",
  tags: ["Projects"],
  summary: "Create a project",
  security: [{ bearerAuth: [] }],
  description:
    "Members and above can create projects. Keys are normalized to uppercase and must be unique within the organization.",
  request: {
    body: {
      content: {
        "application/json": {
          schema: createProjectRequest,
        },
      },
    },
  },
  responses: {
    201: {
      description: "The project was created.",
      content: {
        "application/json": { schema: projectResponse },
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
      description: "The caller cannot create projects.",
      content: problemContent,
    },
    409: {
      description: "The project key is already in use in this organization.",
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
  path: "/api/v1/projects/{projectId}",
  tags: ["Projects"],
  summary: "Read a project",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ projectId: z.uuid() }),
  },
  responses: {
    200: {
      description: "The project with the caller's favorite state.",
      content: {
        "application/json": { schema: projectResponse },
      },
    },
    400: {
      description: "The project id is not a valid UUID.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The project was not found in the active organization.",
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
  path: "/api/v1/projects/{projectId}",
  tags: ["Projects"],
  summary: "Update a project",
  security: [{ bearerAuth: [] }],
  description:
    "Members and above can update the name, key, or description. Archived projects remain editable.",
  request: {
    params: z.object({ projectId: z.uuid() }),
    body: {
      content: {
        "application/json": {
          schema: updateProjectRequest,
        },
      },
    },
  },
  responses: {
    200: {
      description: "The project was updated.",
      content: {
        "application/json": { schema: projectResponse },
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
      description: "The caller cannot update projects.",
      content: problemContent,
    },
    404: {
      description: "The project was not found in the active organization.",
      content: problemContent,
    },
    409: {
      description: "The project key is already in use in this organization.",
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
  path: "/api/v1/projects/{projectId}",
  tags: ["Projects"],
  summary: "Delete a project",
  security: [{ bearerAuth: [] }],
  description:
    "Owners and admins soft-delete a project. Archive is the normal way to hide work; deletion is reserved for cleanup and privacy workflows.",
  request: {
    params: z.object({ projectId: z.uuid() }),
  },
  responses: {
    204: {
      description: "The project was deleted.",
    },
    400: {
      description: "The project id is not a valid UUID.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot delete projects.",
      content: problemContent,
    },
    404: {
      description: "The project was not found in the active organization.",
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
  path: "/api/v1/projects/{projectId}/archive",
  tags: ["Projects"],
  summary: "Archive or restore a project",
  security: [{ bearerAuth: [] }],
  description:
    "Archiving hides the project from the default list without deleting its data. Send archived=false to restore it.",
  request: {
    params: z.object({ projectId: z.uuid() }),
    body: {
      required: false,
      content: {
        "application/json": {
          schema: archiveProjectRequest,
        },
      },
    },
  },
  responses: {
    200: {
      description: "The project archive state was updated.",
      content: {
        "application/json": { schema: projectResponse },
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
      description: "The caller cannot archive projects.",
      content: problemContent,
    },
    404: {
      description: "The project was not found in the active organization.",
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
  path: "/api/v1/projects/{projectId}/favorite",
  tags: ["Projects"],
  summary: "Favorite or unfavorite a project",
  security: [{ bearerAuth: [] }],
  description:
    "Stores the favorite state per user. Every active member, including viewers, can favorite a project.",
  request: {
    params: z.object({ projectId: z.uuid() }),
    body: {
      content: {
        "application/json": {
          schema: favoriteProjectRequest,
        },
      },
    },
  },
  responses: {
    200: {
      description: "The favorite state was updated.",
      content: {
        "application/json": { schema: projectResponse },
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
    404: {
      description: "The project was not found in the active organization.",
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
  path: "/api/v1/projects/{projectId}/boards",
  tags: ["Boards"],
  summary: "List boards in a project",
  security: [{ bearerAuth: [] }],
  description:
    "Lists non-deleted boards in a project. Archived boards are hidden by default; use archived=all to include them. Favorites are returned per caller.",
  request: {
    params: z.object({ projectId: z.uuid() }),
    query: listBoardsQuery,
  },
  responses: {
    200: {
      description: "Boards ordered by newest first.",
      content: {
        "application/json": { schema: boardListResponse },
      },
    },
    400: {
      description: "The project id or query failed validation.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The project was not found in the active organization.",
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
  path: "/api/v1/projects/{projectId}/boards",
  tags: ["Boards"],
  summary: "Create a board",
  security: [{ bearerAuth: [] }],
  description:
    "Members and above can create boards. The board inherits the project's organization and accepts one of the available background presets.",
  request: {
    params: z.object({ projectId: z.uuid() }),
    body: {
      content: {
        "application/json": {
          schema: createBoardRequest,
        },
      },
    },
  },
  responses: {
    201: {
      description: "The board was created.",
      content: {
        "application/json": { schema: boardResponse },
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
      description: "The caller cannot create boards.",
      content: problemContent,
    },
    404: {
      description: "The project was not found in the active organization.",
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
  path: "/api/v1/boards/{boardId}",
  tags: ["Boards"],
  summary: "Read a board",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ boardId: z.uuid() }),
  },
  responses: {
    200: {
      description: "The board with the caller's favorite state.",
      content: {
        "application/json": { schema: boardResponse },
      },
    },
    400: {
      description: "The board id is not a valid UUID.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The board was not found in the active organization.",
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
  path: "/api/v1/boards/{boardId}",
  tags: ["Boards"],
  summary: "Update a board",
  security: [{ bearerAuth: [] }],
  description:
    "Members and above can update the name, description, or background preset. Archived boards remain editable.",
  request: {
    params: z.object({ boardId: z.uuid() }),
    body: {
      content: {
        "application/json": {
          schema: updateBoardRequest,
        },
      },
    },
  },
  responses: {
    200: {
      description: "The board was updated.",
      content: {
        "application/json": { schema: boardResponse },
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
      description: "The caller cannot update boards.",
      content: problemContent,
    },
    404: {
      description: "The board was not found in the active organization.",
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
  path: "/api/v1/boards/{boardId}",
  tags: ["Boards"],
  summary: "Delete a board",
  security: [{ bearerAuth: [] }],
  description:
    "Members and above soft-delete a board. Archive is the normal way to hide work; deletion is reserved for cleanup and privacy workflows.",
  request: {
    params: z.object({ boardId: z.uuid() }),
  },
  responses: {
    204: {
      description: "The board was deleted.",
    },
    400: {
      description: "The board id is not a valid UUID.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot delete boards.",
      content: problemContent,
    },
    404: {
      description: "The board was not found in the active organization.",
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
  path: "/api/v1/boards/{boardId}/archive",
  tags: ["Boards"],
  summary: "Archive or restore a board",
  security: [{ bearerAuth: [] }],
  description:
    "Archiving hides the board from the default list without deleting its data. Send archived=false to restore it.",
  request: {
    params: z.object({ boardId: z.uuid() }),
    body: {
      required: false,
      content: {
        "application/json": {
          schema: archiveBoardRequest,
        },
      },
    },
  },
  responses: {
    200: {
      description: "The board archive state was updated.",
      content: {
        "application/json": { schema: boardResponse },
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
      description: "The caller cannot archive boards.",
      content: problemContent,
    },
    404: {
      description: "The board was not found in the active organization.",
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
  path: "/api/v1/boards/{boardId}/favorite",
  tags: ["Boards"],
  summary: "Favorite or unfavorite a board",
  security: [{ bearerAuth: [] }],
  description:
    "Stores the favorite state per user. Every active member, including viewers, can favorite a board.",
  request: {
    params: z.object({ boardId: z.uuid() }),
    body: {
      content: {
        "application/json": {
          schema: favoriteBoardRequest,
        },
      },
    },
  },
  responses: {
    200: {
      description: "The favorite state was updated.",
      content: {
        "application/json": { schema: boardResponse },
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
    404: {
      description: "The board was not found in the active organization.",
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
  path: "/api/v1/projects/{projectId}/access",
  tags: ["Project access"],
  summary: "List effective project roles",
  security: [{ bearerAuth: [] }],
  description:
    "Lists active organization members with their organization role, project override, effective role, and role source. Owners and admins always bypass overrides.",
  request: {
    params: z.object({ projectId: z.uuid() }),
  },
  responses: {
    200: {
      description: "Members with effective project access.",
      content: {
        "application/json": { schema: projectAccessListResponse },
      },
    },
    400: {
      description: "The project id is not a valid UUID.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The project was not found in the active organization.",
      content: problemContent,
    },
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "put",
  path: "/api/v1/projects/{projectId}/access/{userId}",
  tags: ["Project access"],
  summary: "Set a project role override",
  security: [{ bearerAuth: [] }],
  description:
    "Owners and admins can demote a member or viewer for one project. Overrides cannot exceed the member's organization role and do not apply to owners or admins.",
  request: {
    params: z.object({ projectId: z.uuid(), userId: z.uuid() }),
    body: {
      content: {
        "application/json": {
          schema: setProjectAccessRequest,
        },
      },
    },
  },
  responses: {
    200: {
      description: "The override was saved.",
      content: {
        "application/json": {
          schema: projectAccessResponse,
        },
      },
    },
    400: {
      description: "The request failed validation or the override is not applicable.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot manage access or the role would escalate.",
      content: problemContent,
    },
    404: {
      description: "The project or target user was not found in the active organization.",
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
  path: "/api/v1/projects/{projectId}/access/{userId}",
  tags: ["Project access"],
  summary: "Remove a project role override",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ projectId: z.uuid(), userId: z.uuid() }),
  },
  responses: {
    204: {
      description: "The override was removed.",
    },
    400: {
      description: "The project or user id is not a valid UUID.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot manage project access.",
      content: problemContent,
    },
    404: {
      description: "The project or target user was not found in the active organization.",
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
  path: "/api/v1/boards/{boardId}/snapshot",
  tags: ["Boards"],
  summary: "Read a minimal board snapshot",
  security: [{ bearerAuth: [] }],
  description:
    "Returns the board, its active lists, and its active cards ordered by fractional position in two batched queries. Designed for boards with up to 500 cards. Optional assignee, label, and due filters can be combined; filters are applied before the snapshot is assembled.",
  request: {
    params: z.object({ boardId: z.uuid() }),
    query: boardSnapshotQuerySchema,
  },
  responses: {
    200: {
      description: "The board snapshot.",
      headers: {
        ETag: {
          description: "Version tag derived from the newest list, card, or board update.",
          schema: { type: "string" },
        },
        "Cache-Control": {
          description: "Private revalidation policy.",
          schema: { type: "string" },
        },
      },
      content: {
        "application/json": { schema: boardSnapshotResponse },
      },
    },
    304: {
      description: "The snapshot has not changed for the supplied If-None-Match tag.",
    },
    400: {
      description: "The board id is not a valid UUID.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The board was not found in the active organization.",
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
  path: "/api/v1/boards/{boardId}/lists",
  tags: ["Lists"],
  summary: "List active lists on a board",
  security: [{ bearerAuth: [] }],
  description: "Lists active lists ordered by fractional position.",
  request: {
    params: z.object({ boardId: z.uuid() }),
  },
  responses: {
    200: {
      description: "Lists ordered by position.",
      content: {
        "application/json": { schema: listCollectionResponse },
      },
    },
    400: {
      description: "The board id is not a valid UUID.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The board was not found in the active organization.",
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
  path: "/api/v1/boards/{boardId}/lists",
  tags: ["Lists"],
  summary: "Create a list",
  security: [{ bearerAuth: [] }],
  description:
    "Members and above can create a list. The server assigns a fractional position at the end of the board.",
  request: {
    params: z.object({ boardId: z.uuid() }),
    body: {
      content: {
        "application/json": { schema: createListRequest },
      },
    },
  },
  responses: {
    201: {
      description: "The list was created.",
      content: {
        "application/json": { schema: listResponse },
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
      description: "The caller cannot create content on this board.",
      content: problemContent,
    },
    404: {
      description: "The board was not found in the active organization.",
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
  path: "/api/v1/lists/{listId}",
  tags: ["Lists"],
  summary: "Rename a list",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ listId: z.uuid() }),
    body: {
      content: {
        "application/json": { schema: updateListRequest },
      },
    },
  },
  responses: {
    200: {
      description: "The list was updated.",
      content: {
        "application/json": { schema: listResponse },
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
      description: "The caller cannot update this list.",
      content: problemContent,
    },
    404: {
      description: "The list was not found or is archived.",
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
  path: "/api/v1/lists/{listId}/move",
  tags: ["Lists"],
  summary: "Move a list",
  security: [{ bearerAuth: [] }],
  description:
    "Computes a new fractional position on the server from beforeId and/or afterId. Omit both bounds to append the list to the board.",
  request: {
    params: z.object({ listId: z.uuid() }),
    body: {
      required: false,
      content: {
        "application/json": { schema: moveListRequest },
      },
    },
  },
  responses: {
    200: {
      description: "The list was moved.",
      content: {
        "application/json": { schema: listResponse },
      },
    },
    400: {
      description: "The move bounds are invalid.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot move this list.",
      content: problemContent,
    },
    404: {
      description: "The list was not found or is archived.",
      content: problemContent,
    },
    409: {
      description: "No fractional position is available.",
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
  path: "/api/v1/lists/{listId}",
  tags: ["Lists"],
  summary: "Archive a list",
  security: [{ bearerAuth: [] }],
  description: "Archives the list without deleting its cards. Already archived lists are a no-op.",
  request: {
    params: z.object({ listId: z.uuid() }),
  },
  responses: {
    204: {
      description: "The list was archived.",
    },
    400: {
      description: "The list id is not a valid UUID.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot archive this list.",
      content: problemContent,
    },
    404: {
      description: "The list was not found.",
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
  path: "/api/v1/lists/{listId}/cards",
  tags: ["Cards"],
  summary: "List cards in a list",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ listId: z.uuid() }),
  },
  responses: {
    200: {
      description: "Active cards ordered by fractional position.",
      content: {
        "application/json": { schema: cardCollectionResponse },
      },
    },
    400: {
      description: "The list id is not a valid UUID.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The list was not found, is archived, or belongs to another organization.",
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
  path: "/api/v1/lists/{listId}/cards",
  tags: ["Cards"],
  summary: "Create a card",
  security: [{ bearerAuth: [] }],
  description:
    "Members and above can create a card. The server assigns a fractional position at the end of the list.",
  request: {
    params: z.object({ listId: z.uuid() }),
    body: {
      content: {
        "application/json": { schema: createCardRequest },
      },
    },
  },
  responses: {
    201: {
      description: "The card was created.",
      content: {
        "application/json": { schema: cardResponse },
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
      description: "The caller cannot create content on this board.",
      content: problemContent,
    },
    404: {
      description: "The list was not found or is archived.",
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
  path: "/api/v1/cards/{cardId}",
  tags: ["Card details"],
  summary: "Read a card with its details",
  security: [{ bearerAuth: [] }],
  description:
    "Returns the card with its labels, assignees, checklist items, and one-level subtasks. Viewer roles can read.",
  request: {
    params: z.object({ cardId: z.uuid() }),
  },
  responses: {
    200: {
      description: "The card detail.",
      content: {
        "application/json": { schema: cardDetailResponse },
      },
    },
    400: {
      description: "The card id is not a valid UUID.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The card was not found, is deleted, or its list is archived.",
      content: problemContent,
    },
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "put",
  path: "/api/v1/cards/{cardId}/assignees",
  tags: ["Card details"],
  summary: "Replace the assignees of a card",
  security: [{ bearerAuth: [] }],
  description:
    "Replaces the assignee set in one request. Every user must be an active member of the organization.",
  request: {
    params: z.object({ cardId: z.uuid() }),
    body: {
      content: {
        "application/json": { schema: setAssigneesRequest },
      },
    },
  },
  responses: {
    200: {
      description: "The updated card detail.",
      content: {
        "application/json": { schema: cardDetailResponse },
      },
    },
    400: {
      description: "A user is not an active member or the payload is invalid.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot update this card.",
      content: problemContent,
    },
    404: {
      description: "The card was not found.",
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
  path: "/api/v1/cards/{cardId}/assignees/{userId}",
  tags: ["Card details"],
  summary: "Add an assignee to a card",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ cardId: z.uuid(), userId: z.uuid() }),
  },
  responses: {
    200: {
      description: "The updated card detail.",
      content: {
        "application/json": { schema: cardDetailResponse },
      },
    },
    400: {
      description: "The user is not an active member.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot update this card.",
      content: problemContent,
    },
    404: {
      description: "The card was not found.",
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
  path: "/api/v1/cards/{cardId}/assignees/{userId}",
  tags: ["Card details"],
  summary: "Remove an assignee from a card",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ cardId: z.uuid(), userId: z.uuid() }),
  },
  responses: {
    200: {
      description: "The updated card detail.",
      content: {
        "application/json": { schema: cardDetailResponse },
      },
    },
    400: {
      description: "The card or user id is not a valid UUID.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot update this card.",
      content: problemContent,
    },
    404: {
      description: "The card was not found.",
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
  path: "/api/v1/cards/{cardId}",
  tags: ["Cards"],
  summary: "Update a card",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ cardId: z.uuid() }),
    body: {
      content: {
        "application/json": { schema: updateCardRequest },
      },
    },
  },
  responses: {
    200: {
      description: "The card was updated.",
      content: {
        "application/json": { schema: cardResponse },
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
      description: "The caller cannot update this card.",
      content: problemContent,
    },
    404: {
      description: "The card was not found or is deleted.",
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
  path: "/api/v1/cards/{cardId}/move",
  tags: ["Cards"],
  summary: "Move a card within or across lists",
  security: [{ bearerAuth: [] }],
  description:
    "Moves a card to another list on the same board and computes its fractional position from beforeId and/or afterId. Omit both bounds to append the card to the target list.",
  request: {
    params: z.object({ cardId: z.uuid() }),
    body: {
      content: {
        "application/json": { schema: moveCardRequest },
      },
    },
  },
  responses: {
    200: {
      description: "The card was moved.",
      content: {
        "application/json": { schema: cardResponse },
      },
    },
    400: {
      description: "The target list or move bounds are invalid.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot move this card.",
      content: problemContent,
    },
    404: {
      description: "The card or target list was not found.",
      content: problemContent,
    },
    409: {
      description: "No fractional position is available.",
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
  path: "/api/v1/cards/{cardId}",
  tags: ["Cards"],
  summary: "Delete a card",
  security: [{ bearerAuth: [] }],
  description: "Soft-deletes the card. The change is recorded in the card.deleted event.",
  request: {
    params: z.object({ cardId: z.uuid() }),
  },
  responses: {
    204: {
      description: "The card was deleted.",
    },
    400: {
      description: "The card id is not a valid UUID.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot delete this card.",
      content: problemContent,
    },
    404: {
      description: "The card was not found or is already deleted.",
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
  path: "/api/v1/boards/{boardId}/labels",
  tags: ["Labels"],
  summary: "List labels on a board",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ boardId: z.uuid() }),
  },
  responses: {
    200: {
      description: "Labels ordered by name.",
      content: {
        "application/json": { schema: labelCollectionResponse },
      },
    },
    400: {
      description: "The board id is not a valid UUID.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The board was not found.",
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
  path: "/api/v1/boards/{boardId}/labels",
  tags: ["Labels"],
  summary: "Create a board label",
  security: [{ bearerAuth: [] }],
  description: "Members and above can create labels. Names are unique per board.",
  request: {
    params: z.object({ boardId: z.uuid() }),
    body: {
      content: {
        "application/json": { schema: createLabelRequest },
      },
    },
  },
  responses: {
    201: {
      description: "The label was created.",
      content: {
        "application/json": { schema: labelResponse },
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
      description: "The caller cannot manage labels on this board.",
      content: problemContent,
    },
    404: {
      description: "The board was not found.",
      content: problemContent,
    },
    409: {
      description: "A label with this name already exists on the board.",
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
  path: "/api/v1/labels/{labelId}",
  tags: ["Labels"],
  summary: "Rename or recolor a label",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ labelId: z.uuid() }),
    body: {
      content: {
        "application/json": { schema: updateLabelRequest },
      },
    },
  },
  responses: {
    200: {
      description: "The label was updated.",
      content: {
        "application/json": { schema: labelResponse },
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
      description: "The caller cannot manage this label.",
      content: problemContent,
    },
    404: {
      description: "The label was not found.",
      content: problemContent,
    },
    409: {
      description: "A label with this name already exists on the board.",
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
  path: "/api/v1/labels/{labelId}",
  tags: ["Labels"],
  summary: "Delete a label",
  security: [{ bearerAuth: [] }],
  description: "Deleting a label removes it from every card on the board.",
  request: {
    params: z.object({ labelId: z.uuid() }),
  },
  responses: {
    204: {
      description: "The label was deleted.",
    },
    400: {
      description: "The label id is not a valid UUID.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot manage this label.",
      content: problemContent,
    },
    404: {
      description: "The label was not found.",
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
  path: "/api/v1/cards/{cardId}/labels/{labelId}",
  tags: ["Labels"],
  summary: "Assign a label to a card",
  security: [{ bearerAuth: [] }],
  description: "The label and card must belong to the same board.",
  request: {
    params: z.object({ cardId: z.uuid(), labelId: z.uuid() }),
  },
  responses: {
    204: {
      description: "The label was assigned.",
    },
    400: {
      description: "The label belongs to another board.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot update this card.",
      content: problemContent,
    },
    404: {
      description: "The card or label was not found.",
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
  path: "/api/v1/cards/{cardId}/labels/{labelId}",
  tags: ["Labels"],
  summary: "Remove a label from a card",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ cardId: z.uuid(), labelId: z.uuid() }),
  },
  responses: {
    204: {
      description: "The label was removed.",
    },
    400: {
      description: "The label belongs to another board.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot update this card.",
      content: problemContent,
    },
    404: {
      description: "The card or label was not found.",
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
  path: "/api/v1/cards/{cardId}/checklist-items",
  tags: ["Checklists"],
  summary: "List the checklist of a card",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ cardId: z.uuid() }),
  },
  responses: {
    200: {
      description: "Checklist items ordered by fractional position.",
      content: {
        "application/json": { schema: checklistCollectionResponse },
      },
    },
    400: {
      description: "The card id is not a valid UUID.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The card was not found or its list is archived.",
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
  path: "/api/v1/cards/{cardId}/checklist-items",
  tags: ["Checklists"],
  summary: "Add a checklist item",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ cardId: z.uuid() }),
    body: {
      content: {
        "application/json": { schema: createChecklistItemRequest },
      },
    },
  },
  responses: {
    201: {
      description: "The checklist item was created.",
      content: {
        "application/json": { schema: checklistItemResponse },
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
      description: "The caller cannot update this card.",
      content: problemContent,
    },
    404: {
      description: "The card was not found or its list is archived.",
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
  path: "/api/v1/checklist-items/{itemId}",
  tags: ["Checklists"],
  summary: "Update or toggle a checklist item",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ itemId: z.uuid() }),
    body: {
      content: {
        "application/json": { schema: updateChecklistItemRequest },
      },
    },
  },
  responses: {
    200: {
      description: "The checklist item was updated.",
      content: {
        "application/json": { schema: checklistItemResponse },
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
      description: "The caller cannot update this card.",
      content: problemContent,
    },
    404: {
      description: "The checklist item was not found.",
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
  path: "/api/v1/checklist-items/{itemId}/move",
  tags: ["Checklists"],
  summary: "Reorder a checklist item",
  security: [{ bearerAuth: [] }],
  description: "Computes a fractional position from beforeId and/or afterId.",
  request: {
    params: z.object({ itemId: z.uuid() }),
    body: {
      required: false,
      content: {
        "application/json": { schema: moveChecklistItemRequest },
      },
    },
  },
  responses: {
    200: {
      description: "The checklist item was moved.",
      content: {
        "application/json": { schema: checklistItemResponse },
      },
    },
    400: {
      description: "The move bounds are invalid.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot update this card.",
      content: problemContent,
    },
    404: {
      description: "The checklist item was not found.",
      content: problemContent,
    },
    409: {
      description: "No fractional position is available.",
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
  path: "/api/v1/checklist-items/{itemId}",
  tags: ["Checklists"],
  summary: "Delete a checklist item",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ itemId: z.uuid() }),
  },
  responses: {
    204: {
      description: "The checklist item was deleted.",
    },
    400: {
      description: "The item id is not a valid UUID.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot update this card.",
      content: problemContent,
    },
    404: {
      description: "The checklist item was not found.",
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
  path: "/api/v1/cards/{cardId}/subtasks",
  tags: ["Subtasks"],
  summary: "List the subtasks of a card",
  security: [{ bearerAuth: [] }],
  description: "Returns one-level child cards. A subtask cannot have its own subtasks.",
  request: {
    params: z.object({ cardId: z.uuid() }),
  },
  responses: {
    200: {
      description: "Subtasks ordered by completion and creation date.",
      content: {
        "application/json": { schema: subtaskCollectionResponse },
      },
    },
    400: {
      description: "The card id is not a valid UUID.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The card was not found.",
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
  path: "/api/v1/cards/{cardId}/subtasks",
  tags: ["Subtasks"],
  summary: "Create a subtask",
  security: [{ bearerAuth: [] }],
  description:
    "Creates a child card on the same board and organization. A subtask of a subtask is rejected.",
  request: {
    params: z.object({ cardId: z.uuid() }),
    body: {
      content: {
        "application/json": { schema: createSubtaskRequest },
      },
    },
  },
  responses: {
    201: {
      description: "The subtask was created.",
      content: {
        "application/json": { schema: subtaskResponse },
      },
    },
    400: {
      description: "The request failed validation or the parent is a subtask.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot create content on this board.",
      content: problemContent,
    },
    404: {
      description: "The parent card was not found.",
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
  path: "/api/v1/subtasks/{subtaskId}",
  tags: ["Subtasks"],
  summary: "Update or complete a subtask",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ subtaskId: z.uuid() }),
    body: {
      content: {
        "application/json": { schema: updateSubtaskRequest },
      },
    },
  },
  responses: {
    200: {
      description: "The subtask was updated.",
      content: {
        "application/json": { schema: subtaskResponse },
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
      description: "The caller cannot update this subtask.",
      content: problemContent,
    },
    404: {
      description: "The subtask was not found.",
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
  path: "/api/v1/subtasks/{subtaskId}",
  tags: ["Subtasks"],
  summary: "Delete a subtask",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ subtaskId: z.uuid() }),
  },
  responses: {
    204: {
      description: "The subtask was deleted.",
    },
    400: {
      description: "The subtask id is not a valid UUID.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot delete this subtask.",
      content: problemContent,
    },
    404: {
      description: "The subtask was not found.",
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
  path: "/api/v1/cards/{cardId}/comments",
  tags: ["Comments"],
  summary: "List comments on a card",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ cardId: z.uuid() }),
  },
  responses: {
    200: {
      description: "Active comments ordered oldest first.",
      content: {
        "application/json": { schema: commentCollectionResponse },
      },
    },
    400: {
      description: "The card id is not a valid UUID.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The card was not found or its list is archived.",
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
  path: "/api/v1/cards/{cardId}/comments",
  tags: ["Comments"],
  summary: "Create a comment",
  security: [{ bearerAuth: [] }],
  description:
    "Members and above can comment. Mentions must reference active organization members. Emits comment.created and comment.mentioned events.",
  request: {
    params: z.object({ cardId: z.uuid() }),
    body: {
      content: {
        "application/json": { schema: createCommentRequest },
      },
    },
  },
  responses: {
    201: {
      description: "The comment was created.",
      content: {
        "application/json": { schema: commentResponse },
      },
    },
    400: {
      description: "The body or mentions are invalid.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot comment on this card.",
      content: problemContent,
    },
    404: {
      description: "The card was not found or its list is archived.",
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
  path: "/api/v1/comments/{commentId}",
  tags: ["Comments"],
  summary: "Edit a comment",
  security: [{ bearerAuth: [] }],
  description: "Only the author, an admin, or the owner can edit a comment.",
  request: {
    params: z.object({ commentId: z.uuid() }),
    body: {
      content: {
        "application/json": { schema: updateCommentRequest },
      },
    },
  },
  responses: {
    200: {
      description: "The comment was updated.",
      content: {
        "application/json": { schema: commentResponse },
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
      description: "The caller cannot edit this comment.",
      content: problemContent,
    },
    404: {
      description: "The comment was not found.",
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
  path: "/api/v1/comments/{commentId}",
  tags: ["Comments"],
  summary: "Delete a comment",
  security: [{ bearerAuth: [] }],
  description: "Soft-deletes the comment. Only the author, an admin, or the owner can delete it.",
  request: {
    params: z.object({ commentId: z.uuid() }),
  },
  responses: {
    204: {
      description: "The comment was deleted.",
    },
    400: {
      description: "The comment id is not a valid UUID.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot delete this comment.",
      content: problemContent,
    },
    404: {
      description: "The comment was not found.",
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
  path: "/api/v1/cards/{cardId}/attachments",
  tags: ["Attachments"],
  summary: "List ready attachments on a card",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ cardId: z.uuid() }),
  },
  responses: {
    200: {
      description: "Ready attachments ordered oldest first.",
      content: {
        "application/json": { schema: attachmentCollectionResponse },
      },
    },
    400: {
      description: "The card id is not a valid UUID.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The card was not found or its list is archived.",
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
  path: "/api/v1/cards/{cardId}/attachments/presign",
  tags: ["Attachments"],
  summary: "Create a presigned attachment upload",
  security: [{ bearerAuth: [] }],
  description:
    "Validates the MIME type and 25 MB limit, stores an unguessable server-side storage key, and returns a PUT URL valid for 10 minutes. Pass attachmentId to retry a pending upload without creating duplicate metadata.",
  request: {
    params: z.object({ cardId: z.uuid() }),
    body: {
      content: {
        "application/json": { schema: presignAttachmentRequest },
      },
    },
  },
  responses: {
    201: {
      description: "The presigned upload target.",
      content: {
        "application/json": { schema: presignAttachmentResponse },
      },
    },
    400: {
      description: "The file type, size, or retry metadata is invalid.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot upload to this card.",
      content: problemContent,
    },
    404: {
      description: "The card or pending attachment was not found.",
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
  path: "/api/v1/cards/{cardId}/attachments/complete",
  tags: ["Attachments"],
  summary: "Complete an attachment upload",
  security: [{ bearerAuth: [] }],
  description:
    "Verifies the object with a HEAD request, checks its size and content type, marks the attachment ready, and emits attachment.uploaded.",
  request: {
    params: z.object({ cardId: z.uuid() }),
    body: {
      content: {
        "application/json": { schema: completeAttachmentRequest },
      },
    },
  },
  responses: {
    200: {
      description: "The attachment is ready.",
      content: {
        "application/json": { schema: attachmentResponse },
      },
    },
    400: {
      description: "The upload is missing or its metadata does not match.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot complete this upload.",
      content: problemContent,
    },
    404: {
      description: "The card or attachment was not found.",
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
  path: "/api/v1/attachments/{attachmentId}/download",
  tags: ["Attachments"],
  summary: "Create a presigned attachment download",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ attachmentId: z.uuid() }),
  },
  responses: {
    200: {
      description: "A download URL valid for 10 minutes.",
      content: {
        "application/json": { schema: attachmentDownloadResponse },
      },
    },
    400: {
      description: "The attachment id is not a valid UUID.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The attachment was not found or is not ready.",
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
  path: "/api/v1/attachments/{attachmentId}",
  tags: ["Attachments"],
  summary: "Delete an attachment",
  security: [{ bearerAuth: [] }],
  description:
    "Removes the storage object and metadata. Only the uploader, an admin, or the owner can delete it.",
  request: {
    params: z.object({ attachmentId: z.uuid() }),
  },
  responses: {
    204: {
      description: "The attachment was deleted.",
    },
    400: {
      description: "The attachment id is not a valid UUID.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot delete this attachment.",
      content: problemContent,
    },
    404: {
      description: "The attachment was not found.",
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
  path: "/api/v1/cards/{cardId}/activities",
  tags: ["Activities"],
  summary: "List card activity",
  security: [{ bearerAuth: [] }],
  description: "Returns newest-first activity with opaque cursor pagination.",
  request: {
    params: z.object({ cardId: z.uuid() }),
    query: activityQuery,
  },
  responses: {
    200: {
      description: "A page of card activity.",
      content: {
        "application/json": { schema: activityListResponse },
      },
    },
    400: {
      description: "The card id, limit, or cursor is invalid.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The card was not found or its list is archived.",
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
  path: "/api/v1/boards/{boardId}/activities",
  tags: ["Activities"],
  summary: "List board activity",
  security: [{ bearerAuth: [] }],
  description: "Returns newest-first activity with opaque cursor pagination.",
  request: {
    params: z.object({ boardId: z.uuid() }),
    query: activityQuery,
  },
  responses: {
    200: {
      description: "A page of board activity.",
      content: {
        "application/json": { schema: activityListResponse },
      },
    },
    400: {
      description: "The board id, limit, or cursor is invalid.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The board was not found.",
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
  path: "/api/v1/boards/{boardId}/presence",
  tags: ["Realtime"],
  summary: "List board presence",
  security: [{ bearerAuth: [] }],
  description:
    "Returns active board viewers from the Redis presence store. Used by the client as a polling fallback when the WebSocket connection is unavailable.",
  request: {
    params: z.object({ boardId: z.uuid() }),
  },
  responses: {
    200: {
      description: "Active board viewers ordered by join time.",
      content: {
        "application/json": { schema: presenceResponse },
      },
    },
    400: {
      description: "The board id is not a valid UUID.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The board was not found in the active organization.",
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
  path: "/api/v1/notifications",
  tags: ["Notifications"],
  summary: "List in-app notifications",
  security: [{ bearerAuth: [] }],
  description:
    "Returns only the authenticated user's notifications in the active organization, newest first, with opaque cursor pagination and the current unread count. Each item reports whether its board or card still exists.",
  request: {
    query: notificationQuery,
  },
  responses: {
    200: {
      description: "A page of notifications.",
      content: {
        "application/json": { schema: notificationListResponse },
      },
    },
    400: {
      description: "The limit, cursor, or filter is invalid.",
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
  path: "/api/v1/notifications/unread-count",
  tags: ["Notifications"],
  summary: "Read the unread notification count",
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "The unread count.",
      content: {
        "application/json": { schema: unreadCountResponse },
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
  path: "/api/v1/notifications/read-all",
  tags: ["Notifications"],
  summary: "Mark every notification as read",
  security: [{ bearerAuth: [] }],
  description:
    "Only the authenticated user's unread notifications in the active organization are updated.",
  responses: {
    200: {
      description: "The number of notifications updated.",
      content: {
        "application/json": { schema: markAllReadResponse },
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
  path: "/api/v1/notifications/{notificationId}/read",
  tags: ["Notifications"],
  summary: "Mark one notification as read",
  security: [{ bearerAuth: [] }],
  description:
    "Marking an already-read notification is a no-op. Another user's notification is reported as not found.",
  request: {
    params: z.object({ notificationId: z.uuid() }),
  },
  responses: {
    200: {
      description: "The updated notification.",
      content: {
        "application/json": { schema: notificationResponse },
      },
    },
    400: {
      description: "The notification id is not a valid UUID.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The notification was not found for this user.",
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
  path: "/api/v1/notification-preferences",
  tags: ["Notifications"],
  summary: "Read notification preferences",
  security: [{ bearerAuth: [] }],
  description:
    "Creates default preferences for every supported type on first read and returns the in-app and email channels.",
  responses: {
    200: {
      description: "Notification preferences per type.",
      content: {
        "application/json": { schema: notificationPreferencesResponse },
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
  method: "patch",
  path: "/api/v1/notification-preferences",
  tags: ["Notifications"],
  summary: "Update notification preferences",
  security: [{ bearerAuth: [] }],
  request: {
    body: {
      content: {
        "application/json": { schema: updateNotificationPreferencesRequest },
      },
    },
  },
  responses: {
    200: {
      description: "The updated preferences.",
      content: {
        "application/json": { schema: notificationPreferencesResponse },
      },
    },
    400: {
      description: "A type or channel is invalid.",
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
  path: "/api/v1/search",
  tags: ["Search"],
  summary: "Search projects, boards, and cards",
  security: [{ bearerAuth: [] }],
  description:
    "PostgreSQL full-text search with a simple configuration for mixed Indonesian and English content. Name/title is weighted above description, results are ranked with ts_rank and ordered by update time, and every result is scoped to the active organization.",
  request: {
    query: searchQuery,
  },
  responses: {
    200: {
      description: "A ranked page of search results.",
      content: {
        "application/json": { schema: searchResponse },
      },
    },
    400: {
      description: "The query, type, limit, or cursor is invalid.",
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
  path: "/api/v1/users/me",
  tags: ["Users"],
  summary: "Read the signed-in user's profile",
  security: [{ bearerAuth: [] }],
  description:
    "Returns the user's name, read-only email, locale, timezone, and saved theme/locale preferences. Default preferences are created on first read.",
  responses: {
    200: {
      description: "The user profile.",
      content: {
        "application/json": { schema: userProfileResponse },
      },
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The user no longer exists.",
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
  path: "/api/v1/users/me",
  tags: ["Users"],
  summary: "Update the signed-in user's profile",
  security: [{ bearerAuth: [] }],
  description:
    "Updates the display name, locale, or IANA timezone. Email is read-only. Changing the locale also updates the stored preference.",
  request: {
    body: {
      content: {
        "application/json": { schema: updateUserProfileRequest },
      },
    },
  },
  responses: {
    200: {
      description: "The updated profile.",
      content: {
        "application/json": { schema: userProfileResponse },
      },
    },
    400: {
      description: "The name, locale, or timezone is invalid.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The user no longer exists.",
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
  path: "/api/v1/users/me/preferences",
  tags: ["Users"],
  summary: "Update theme and locale preferences",
  security: [{ bearerAuth: [] }],
  description:
    "Stores the theme and locale for cross-device preferences and keeps the user's locale in sync for notifications.",
  request: {
    body: {
      content: {
        "application/json": { schema: updateUserPreferencesRequest },
      },
    },
  },
  responses: {
    200: {
      description: "The updated profile with preferences.",
      content: {
        "application/json": { schema: userProfileResponse },
      },
    },
    400: {
      description: "The theme or locale is invalid.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The user no longer exists.",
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
  path: "/api/v1/projects/{projectId}/sprints",
  tags: ["Sprints"],
  summary: "List project sprints",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ projectId: z.uuid() }),
  },
  responses: {
    200: {
      description: "Sprints ordered by active, planned, then completed.",
      content: {
        "application/json": { schema: sprintCollectionResponse },
      },
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The project was not found in the current organization.",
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
  path: "/api/v1/projects/{projectId}/sprints",
  tags: ["Sprints"],
  summary: "Create a planned sprint",
  security: [{ bearerAuth: [] }],
  description:
    "Members and above can create a planned sprint. End date must be on or after the start date.",
  request: {
    params: z.object({ projectId: z.uuid() }),
    body: {
      content: {
        "application/json": { schema: createSprintRequest },
      },
    },
  },
  responses: {
    201: {
      description: "The sprint was created.",
      content: {
        "application/json": { schema: sprintResponse },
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
      description: "The caller cannot create sprints in this project.",
      content: problemContent,
    },
    404: {
      description: "The project was not found.",
      content: problemContent,
    },
    409: {
      description: "The project is archived.",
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
  path: "/api/v1/sprints/{sprintId}",
  tags: ["Sprints"],
  summary: "Update a sprint",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ sprintId: z.uuid() }),
    body: {
      content: {
        "application/json": { schema: updateSprintRequest },
      },
    },
  },
  responses: {
    200: {
      description: "The sprint was updated.",
      content: {
        "application/json": { schema: sprintResponse },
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
      description: "The caller cannot update this sprint.",
      content: problemContent,
    },
    404: {
      description: "The sprint was not found.",
      content: problemContent,
    },
    409: {
      description: "The sprint is completed.",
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
  path: "/api/v1/sprints/{sprintId}",
  tags: ["Sprints"],
  summary: "Delete a planned sprint",
  security: [{ bearerAuth: [] }],
  description: "Only planned sprints can be deleted. Cards return to the backlog.",
  request: {
    params: z.object({ sprintId: z.uuid() }),
  },
  responses: {
    204: {
      description: "The sprint was deleted.",
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot delete this sprint.",
      content: problemContent,
    },
    404: {
      description: "The sprint was not found.",
      content: problemContent,
    },
    409: {
      description: "Only planned sprints can be deleted.",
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
  path: "/api/v1/sprints/{sprintId}/start",
  tags: ["Sprints"],
  summary: "Start a planned sprint",
  security: [{ bearerAuth: [] }],
  description: "A project can have only one active sprint.",
  request: {
    params: z.object({ sprintId: z.uuid() }),
    body: {
      content: {
        "application/json": { schema: startSprintRequest },
      },
    },
  },
  responses: {
    200: {
      description: "The sprint is active.",
      content: {
        "application/json": { schema: sprintResponse },
      },
    },
    400: {
      description: "The sprint dates are invalid.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot start this sprint.",
      content: problemContent,
    },
    404: {
      description: "The sprint was not found.",
      content: problemContent,
    },
    409: {
      description: "Another sprint is active or the status transition is invalid.",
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
  path: "/api/v1/sprints/{sprintId}/complete",
  tags: ["Sprints"],
  summary: "Complete an active sprint",
  security: [{ bearerAuth: [] }],
  description:
    "Unfinished cards move to the backlog by default or to another open sprint in the same project.",
  request: {
    params: z.object({ sprintId: z.uuid() }),
    body: {
      content: {
        "application/json": { schema: completeSprintRequest },
      },
    },
  },
  responses: {
    200: {
      description: "The sprint is completed.",
      content: {
        "application/json": { schema: sprintResponse },
      },
    },
    400: {
      description: "The carry-over target is invalid.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot complete this sprint.",
      content: problemContent,
    },
    404: {
      description: "The sprint or target sprint was not found.",
      content: problemContent,
    },
    409: {
      description: "The sprint is not active or it changed during completion.",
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
  path: "/api/v1/sprints/{sprintId}/board",
  tags: ["Sprints"],
  summary: "Read the active sprint scope",
  security: [{ bearerAuth: [] }],
  description:
    "Returns only cards assigned to the sprint, grouped by the project lists that hold them.",
  request: {
    params: z.object({ sprintId: z.uuid() }),
  },
  responses: {
    200: {
      description: "The sprint board.",
      content: {
        "application/json": { schema: sprintBoardResponse },
      },
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The sprint was not found.",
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
  path: "/api/v1/projects/{projectId}/backlog",
  tags: ["Backlog"],
  summary: "List the project backlog",
  security: [{ bearerAuth: [] }],
  description: "Top-level cards without a sprint, ordered by fractional backlog rank.",
  request: {
    params: z.object({ projectId: z.uuid() }),
  },
  responses: {
    200: {
      description: "The ordered backlog.",
      content: {
        "application/json": { schema: backlogResponse },
      },
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The project was not found.",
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
  path: "/api/v1/cards/{cardId}/sprint",
  tags: ["Backlog"],
  summary: "Assign a card to a sprint",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ cardId: z.uuid() }),
    body: {
      content: {
        "application/json": { schema: assignCardSprintRequest },
      },
    },
  },
  responses: {
    200: {
      description: "The card is in the sprint.",
      content: {
        "application/json": { schema: backlogCardResponse },
      },
    },
    400: {
      description: "The sprint is in another project or the card is a subtask.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot update this card.",
      content: problemContent,
    },
    404: {
      description: "The card or sprint was not found.",
      content: problemContent,
    },
    409: {
      description: "The sprint is completed.",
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
  path: "/api/v1/cards/{cardId}/backlog",
  tags: ["Backlog"],
  summary: "Move a card to the project backlog",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ cardId: z.uuid() }),
  },
  responses: {
    200: {
      description: "The card is in the backlog.",
      content: {
        "application/json": { schema: backlogCardResponse },
      },
    },
    400: {
      description: "The card is a subtask.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot update this card.",
      content: problemContent,
    },
    404: {
      description: "The card was not found.",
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
  path: "/api/v1/cards/{cardId}/backlog/move",
  tags: ["Backlog"],
  summary: "Reorder a backlog card",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ cardId: z.uuid() }),
    body: {
      content: {
        "application/json": { schema: moveBacklogCardRequest },
      },
    },
  },
  responses: {
    200: {
      description: "The card rank was updated.",
      content: {
        "application/json": { schema: backlogCardResponse },
      },
    },
    400: {
      description: "The move bounds are invalid or the card is not in the backlog.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot update this card.",
      content: problemContent,
    },
    404: {
      description: "The card was not found.",
      content: problemContent,
    },
    409: {
      description: "No fractional backlog position is available.",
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
  path: "/api/v1/sprints/{sprintId}/activities",
  tags: ["Activities"],
  summary: "List sprint activity",
  security: [{ bearerAuth: [] }],
  request: {
    params: z.object({ sprintId: z.uuid() }),
    query: activityQuery,
  },
  responses: {
    200: {
      description: "A page of sprint activity, newest first.",
      content: {
        "application/json": { schema: activityListResponse },
      },
    },
    400: {
      description: "The query or cursor is invalid.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The sprint was not found.",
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
  path: "/api/v1/projects/{projectId}/custom-fields",
  tags: ["Custom Fields"],
  summary: "List custom field definitions",
  security: [{ bearerAuth: [] }],
  description:
    "Lists the custom fields configured for a project in display order. Every active member can read the definitions.",
  request: {
    params: z.object({ projectId: z.uuid() }),
  },
  responses: {
    200: {
      description: "Custom field definitions ordered by position.",
      content: {
        "application/json": { schema: customFieldCollectionResponse },
      },
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The project was not found in the active organization.",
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
  path: "/api/v1/projects/{projectId}/custom-fields",
  tags: ["Custom Fields"],
  summary: "Create a custom field definition",
  security: [{ bearerAuth: [] }],
  description:
    "Only project Owners and Admins can create definitions. Keys are unique per project and may contain lowercase letters, numbers, and underscores. Select fields require at least one unique option.",
  request: {
    params: z.object({ projectId: z.uuid() }),
    body: {
      content: {
        "application/json": { schema: createCustomFieldRequest },
      },
    },
  },
  responses: {
    201: {
      description: "The custom field was created.",
      content: {
        "application/json": { schema: customFieldResponse },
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
      description: "The caller cannot manage project custom fields.",
      content: problemContent,
    },
    404: {
      description: "The project was not found in the active organization.",
      content: problemContent,
    },
    409: {
      description: "The key is already used in this project.",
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
  path: "/api/v1/custom-fields/{fieldId}",
  tags: ["Custom Fields"],
  summary: "Update a custom field definition",
  security: [{ bearerAuth: [] }],
  description:
    "Only project Owners and Admins can update definitions. A field type cannot change while cards have values, and options that are still in use cannot be removed.",
  request: {
    params: z.object({ fieldId: z.uuid() }),
    body: {
      content: {
        "application/json": { schema: updateCustomFieldRequest },
      },
    },
  },
  responses: {
    200: {
      description: "The updated custom field.",
      content: {
        "application/json": { schema: customFieldResponse },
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
      description: "The caller cannot manage project custom fields.",
      content: problemContent,
    },
    404: {
      description: "The field was not found in the active organization.",
      content: problemContent,
    },
    409: {
      description: "The key is taken, the type is locked, or an option is still in use.",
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
  path: "/api/v1/custom-fields/{fieldId}",
  tags: ["Custom Fields"],
  summary: "Delete a custom field definition",
  security: [{ bearerAuth: [] }],
  description:
    "Only project Owners and Admins can delete definitions. Values stored for the field are removed with it.",
  request: {
    params: z.object({ fieldId: z.uuid() }),
  },
  responses: {
    204: {
      description: "The custom field was deleted.",
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot manage project custom fields.",
      content: problemContent,
    },
    404: {
      description: "The field was not found in the active organization.",
      content: problemContent,
    },
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "put",
  path: "/api/v1/cards/{cardId}/custom-fields/{fieldId}",
  tags: ["Custom Fields"],
  summary: "Set a card custom field value",
  security: [{ bearerAuth: [] }],
  description:
    "Members and above can set typed values. The value must match the field type: text, number, YYYY-MM-DD date, or one of the field options. Required fields cannot be cleared.",
  request: {
    params: z.object({ cardId: z.uuid(), fieldId: z.uuid() }),
    body: {
      content: {
        "application/json": { schema: setCustomFieldValueRequest },
      },
    },
  },
  responses: {
    200: {
      description: "The stored custom field value.",
      content: {
        "application/json": { schema: customFieldValueResponse },
      },
    },
    400: {
      description: "The value does not match the field definition.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot change card values.",
      content: problemContent,
    },
    404: {
      description: "The card or field was not found in the active organization.",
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
  path: "/api/v1/cards/{cardId}/custom-fields/{fieldId}",
  tags: ["Custom Fields"],
  summary: "Clear a card custom field value",
  security: [{ bearerAuth: [] }],
  description: "Members and above can clear optional values. Required fields return 400.",
  request: {
    params: z.object({ cardId: z.uuid(), fieldId: z.uuid() }),
  },
  responses: {
    204: {
      description: "The value was cleared or already absent.",
    },
    400: {
      description: "The field is required.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    403: {
      description: "The caller cannot change card values.",
      content: problemContent,
    },
    404: {
      description: "The card or field was not found in the active organization.",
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
  path: "/api/v1/projects/{projectId}/views/filters",
  tags: ["Views"],
  summary: "Read shared view filter metadata",
  security: [{ bearerAuth: [] }],
  description:
    "Returns active project members with effective roles, labels, and custom fields used by the list and calendar views. Every project viewer can read it.",
  request: {
    params: z.object({ projectId: z.uuid() }),
  },
  responses: {
    200: {
      description: "Filter options for the project views.",
      content: {
        "application/json": { schema: viewFilterMetadataResponse },
      },
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The project was not found in the active organization.",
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
  path: "/api/v1/projects/{projectId}/views/list",
  tags: ["Views"],
  summary: "List project cards with shared filters and sorting",
  security: [{ bearerAuth: [] }],
  description:
    "Returns active cards across non-archived boards in the project. Supports assignee, label, due date, and custom field filters, sorting by title, due date, assignee, status, or updated time, and opaque cursor pagination.",
  request: {
    params: z.object({ projectId: z.uuid() }),
    query: viewListQuerySchema,
  },
  responses: {
    200: {
      description: "A page of matching cards.",
      content: {
        "application/json": { schema: viewListResponse },
      },
    },
    400: {
      description: "A filter, sort, cursor, or timezone is invalid.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The project was not found in the active organization.",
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
  path: "/api/v1/projects/{projectId}/views/calendar",
  tags: ["Views"],
  summary: "Read project cards grouped by due date",
  security: [{ bearerAuth: [] }],
  description:
    "Returns active cards with a due date inside the inclusive from/to range, grouped per calendar day in the requested timezone. The range may not exceed 366 days. Cards without a due date are excluded.",
  request: {
    params: z.object({ projectId: z.uuid() }),
    query: viewCalendarQuerySchema,
  },
  responses: {
    200: {
      description: "Calendar days and their cards.",
      content: {
        "application/json": { schema: viewCalendarResponse },
      },
    },
    400: {
      description: "The date range, filter, or timezone is invalid.",
      content: problemContent,
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    404: {
      description: "The project was not found in the active organization.",
      content: problemContent,
    },
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.register("ReportRangeQuery", reportRangeQuerySchema);
registry.register("ReportSummaryResponse", reportSummaryResponseSchema);
registry.register("ReportWorkloadResponse", reportWorkloadResponseSchema);
registry.register("ReportBurndownResponse", reportBurndownResponseSchema);
registry.register("ReportThroughputResponse", reportThroughputResponseSchema);
registry.register("AutomationRule", automationRuleResponseSchema);
registry.register("AutomationRuleListResponse", automationRuleListResponseSchema);
registry.register("CreateAutomationRuleRequest", createAutomationRuleRequestSchema);
registry.register("UpdateAutomationRuleRequest", updateAutomationRuleRequestSchema);
registry.register("AutomationRunListResponse", automationRunListResponseSchema);
registry.register("AutomationRunQuery", automationRunQuerySchema);
registry.register("TwoFactorEnrollmentResponse", twoFactorEnrollmentResponseSchema);
registry.register("TwoFactorStatusResponse", twoFactorStatusResponseSchema);
registry.register("TwoFactorVerifyRequest", twoFactorVerifyRequestSchema);
registry.register("TwoFactorVerifyResponse", twoFactorVerifyResponseSchema);
registry.register("TwoFactorDisableRequest", twoFactorDisableRequestSchema);
registry.register("TwoFactorRecoverResponse", twoFactorRecoverResponseSchema);
registry.register("RecoveryCodeResponse", recoveryCodeResponseSchema);
registry.register("TwoFactorChallengeRequest", twoFactorChallengeRequestSchema);
registry.register("TwoFactorChallengeResponse", twoFactorChallengeResponseSchema);
registry.register("AuditLogListResponse", auditLogListResponseSchema);
registry.register("AuditLogQuery", auditLogQuerySchema);
registry.register("DataExportResponse", dataExportResponseSchema);
registry.register("DataExportListResponse", dataExportListResponseSchema);
registry.register("DataExportDownloadResponse", dataExportDownloadResponseSchema);
registry.register("AccountDeletionRequest", accountDeletionRequestSchema);
registry.register("AccountDeletionCancelRequest", accountDeletionCancelRequestSchema);
registry.register("AccountDeletionResponse", accountDeletionResponseSchema);
registry.register("RetentionResponse", retentionResponseSchema);
registry.register("UpdateRetentionRequest", updateRetentionRequestSchema);

const reportQuery = {
  query: reportRangeQuerySchema,
} as const;

registry.registerPath({
  method: "get",
  path: "/api/v1/projects/{projectId}/reports/summary",
  tags: ["Reports"],
  summary: "Read project summary metrics",
  security: [{ bearerAuth: [] }],
  request: { params: projectReportParamsSchema, ...reportQuery },
  responses: {
    200: {
      description: "Card totals grouped by list, type, and assignee.",
      content: { "application/json": { schema: reportSummaryResponseSchema } },
    },
    400: { description: "The query failed validation.", content: problemContent },
    401: { description: "Authentication is required.", content: problemContent },
    404: { description: "The project is not visible to the caller.", content: problemContent },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/projects/{projectId}/reports/workload",
  tags: ["Reports"],
  summary: "Read workload per member",
  security: [{ bearerAuth: [] }],
  request: { params: projectReportParamsSchema, ...reportQuery },
  responses: {
    200: {
      description: "Assigned, completed, and overdue cards per member.",
      content: { "application/json": { schema: reportWorkloadResponseSchema } },
    },
    400: { description: "The query failed validation.", content: problemContent },
    401: { description: "Authentication is required.", content: problemContent },
    404: { description: "The project is not visible to the caller.", content: problemContent },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/projects/{projectId}/reports/burndown",
  tags: ["Reports"],
  summary: "Read burndown for a sprint",
  security: [{ bearerAuth: [] }],
  request: { params: projectReportParamsSchema, query: burndownQuerySchema },
  responses: {
    200: {
      description: "Daily remaining cards derived from sprint snapshots.",
      content: { "application/json": { schema: reportBurndownResponseSchema } },
    },
    400: { description: "The query failed validation.", content: problemContent },
    401: { description: "Authentication is required.", content: problemContent },
    404: {
      description: "The project or sprint is not visible to the caller.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/projects/{projectId}/reports/throughput",
  tags: ["Reports"],
  summary: "Read sprint throughput",
  security: [{ bearerAuth: [] }],
  request: { params: projectReportParamsSchema },
  responses: {
    200: {
      description: "Completed cards per completed sprint.",
      content: { "application/json": { schema: reportThroughputResponseSchema } },
    },
    401: { description: "Authentication is required.", content: problemContent },
    404: { description: "The project is not visible to the caller.", content: problemContent },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/projects/{projectId}/automation-rules",
  tags: ["Automation"],
  summary: "List automation rules",
  security: [{ bearerAuth: [] }],
  request: { params: automationProjectParamsSchema },
  responses: {
    200: {
      description: "Rules in the project.",
      content: { "application/json": { schema: automationRuleListResponseSchema } },
    },
    401: { description: "Authentication is required.", content: problemContent },
    404: { description: "The project is not visible to the caller.", content: problemContent },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/projects/{projectId}/automation-rules",
  tags: ["Automation"],
  summary: "Create an automation rule",
  security: [{ bearerAuth: [] }],
  request: {
    params: automationProjectParamsSchema,
    body: { content: { "application/json": { schema: createAutomationRuleRequestSchema } } },
  },
  responses: {
    201: {
      description: "The rule was created.",
      content: { "application/json": { schema: automationRuleResponseSchema } },
    },
    400: { description: "The rule failed validation.", content: problemContent },
    401: { description: "Authentication is required.", content: problemContent },
    403: { description: "Only project admins can manage rules.", content: problemContent },
    404: {
      description: "The project or a referenced list was not found.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "patch",
  path: "/api/v1/automation-rules/{ruleId}",
  tags: ["Automation"],
  summary: "Update or toggle an automation rule",
  security: [{ bearerAuth: [] }],
  request: {
    params: automationRuleParamsSchema,
    body: { content: { "application/json": { schema: updateAutomationRuleRequestSchema } } },
  },
  responses: {
    200: {
      description: "The rule was updated.",
      content: { "application/json": { schema: automationRuleResponseSchema } },
    },
    400: { description: "The rule failed validation.", content: problemContent },
    401: { description: "Authentication is required.", content: problemContent },
    403: { description: "Only project admins can manage rules.", content: problemContent },
    404: { description: "The rule was not found.", content: problemContent },
  },
});

registry.registerPath({
  method: "delete",
  path: "/api/v1/automation-rules/{ruleId}",
  tags: ["Automation"],
  summary: "Delete an automation rule",
  security: [{ bearerAuth: [] }],
  request: { params: automationRuleParamsSchema },
  responses: {
    204: { description: "The rule was deleted." },
    401: { description: "Authentication is required.", content: problemContent },
    403: { description: "Only project admins can manage rules.", content: problemContent },
    404: { description: "The rule was not found.", content: problemContent },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/automation-rules/{ruleId}/runs",
  tags: ["Automation"],
  summary: "List automation execution logs",
  security: [{ bearerAuth: [] }],
  request: { params: automationRuleParamsSchema, query: automationRunQuerySchema },
  responses: {
    200: {
      description: "Execution logs ordered newest first.",
      content: { "application/json": { schema: automationRunListResponseSchema } },
    },
    400: { description: "The query failed validation.", content: problemContent },
    401: { description: "Authentication is required.", content: problemContent },
    403: { description: "Only project admins can read run logs.", content: problemContent },
    404: { description: "The rule was not found.", content: problemContent },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/2fa/challenge",
  tags: ["Auth"],
  summary: "Complete a two-factor login challenge",
  request: {
    body: { content: { "application/json": { schema: twoFactorChallengeRequestSchema } } },
  },
  responses: {
    200: {
      description: "The challenge was accepted and a session was created.",
      content: { "application/json": { schema: loginResponseSchema } },
    },
    400: { description: "The request failed validation.", content: problemContent },
    401: { description: "The challenge or code is invalid.", content: problemContent },
    429: rateLimitedResponse,
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/auth/2fa/status",
  tags: ["Two-factor"],
  summary: "Read the caller's two-factor status",
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "Enrollment state and remaining recovery codes.",
      content: { "application/json": { schema: twoFactorStatusResponseSchema } },
    },
    401: { description: "Authentication is required.", content: problemContent },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/2fa/enroll",
  tags: ["Two-factor"],
  summary: "Start TOTP enrollment",
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "A one-time secret, otpauth URI, and QR image.",
      content: { "application/json": { schema: twoFactorEnrollmentResponseSchema } },
    },
    401: { description: "Authentication is required.", content: problemContent },
    409: { description: "Two-factor authentication is already enabled.", content: problemContent },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/2fa/verify",
  tags: ["Two-factor"],
  summary: "Verify a TOTP code and enable two-factor",
  security: [{ bearerAuth: [] }],
  request: { body: { content: { "application/json": { schema: twoFactorVerifyRequestSchema } } } },
  responses: {
    200: {
      description: "Two-factor is enabled and recovery codes are returned once.",
      content: { "application/json": { schema: twoFactorVerifyResponseSchema } },
    },
    400: { description: "The code is invalid.", content: problemContent },
    401: { description: "Authentication is required.", content: problemContent },
    409: { description: "Two-factor authentication is already enabled.", content: problemContent },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/2fa/disable",
  tags: ["Two-factor"],
  summary: "Disable two-factor authentication",
  security: [{ bearerAuth: [] }],
  request: { body: { content: { "application/json": { schema: twoFactorDisableRequestSchema } } } },
  responses: {
    200: {
      description: "Two-factor was disabled.",
      content: { "application/json": { schema: twoFactorRecoverResponseSchema } },
    },
    400: { description: "The confirmation is invalid.", content: problemContent },
    401: { description: "Authentication is required.", content: problemContent },
    404: { description: "Two-factor is not enabled.", content: problemContent },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/2fa/recovery-codes/regenerate",
  tags: ["Two-factor"],
  summary: "Regenerate recovery codes",
  security: [{ bearerAuth: [] }],
  request: { body: { content: { "application/json": { schema: twoFactorVerifyRequestSchema } } } },
  responses: {
    200: {
      description: "New recovery codes are returned once.",
      content: { "application/json": { schema: recoveryCodeResponseSchema } },
    },
    400: { description: "The code is invalid.", content: problemContent },
    401: { description: "Authentication is required.", content: problemContent },
    404: { description: "Two-factor is not enabled.", content: problemContent },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/audit-logs",
  tags: ["Audit"],
  summary: "Query the organization audit log",
  security: [{ bearerAuth: [] }],
  request: { query: auditLogQuerySchema },
  responses: {
    200: {
      description: "Audit entries ordered newest first.",
      content: { "application/json": { schema: auditLogListResponseSchema } },
    },
    400: { description: "The filters failed validation.", content: problemContent },
    401: { description: "Authentication is required.", content: problemContent },
    403: { description: "Only owners and admins can read the audit log.", content: problemContent },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/privacy/exports",
  tags: ["Privacy"],
  summary: "List personal data exports",
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "The caller's exports.",
      content: { "application/json": { schema: dataExportListResponseSchema } },
    },
    401: { description: "Authentication is required.", content: problemContent },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/privacy/exports",
  tags: ["Privacy"],
  summary: "Request a personal data export",
  security: [{ bearerAuth: [] }],
  responses: {
    202: {
      description: "The export was queued.",
      content: { "application/json": { schema: dataExportResponseSchema } },
    },
    401: { description: "Authentication is required.", content: problemContent },
    409: { description: "An export is already running.", content: problemContent },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/privacy/exports/{exportId}",
  tags: ["Privacy"],
  summary: "Read an export status",
  security: [{ bearerAuth: [] }],
  request: { params: exportParamsSchema },
  responses: {
    200: {
      description: "The export status.",
      content: { "application/json": { schema: dataExportResponseSchema } },
    },
    401: { description: "Authentication is required.", content: problemContent },
    404: { description: "The export was not found.", content: problemContent },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/privacy/exports/{exportId}/download",
  tags: ["Privacy"],
  summary: "Create a signed download link",
  security: [{ bearerAuth: [] }],
  request: { params: exportParamsSchema },
  responses: {
    200: {
      description: "A short-lived signed URL.",
      content: { "application/json": { schema: dataExportDownloadResponseSchema } },
    },
    401: { description: "Authentication is required.", content: problemContent },
    404: { description: "The export was not found.", content: problemContent },
    409: { description: "The export is not ready.", content: problemContent },
    410: { description: "The export has expired.", content: problemContent },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/privacy/account-deletion",
  tags: ["Privacy"],
  summary: "Read the latest account deletion request",
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "The latest deletion request or null.",
      content: { "application/json": { schema: accountDeletionResponseSchema } },
    },
    401: { description: "Authentication is required.", content: problemContent },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/privacy/account-deletion",
  tags: ["Privacy"],
  summary: "Request account deletion",
  security: [{ bearerAuth: [] }],
  request: { body: { content: { "application/json": { schema: accountDeletionRequestSchema } } } },
  responses: {
    202: {
      description: "The deletion is scheduled after the grace period.",
      content: { "application/json": { schema: accountDeletionResponseSchema } },
    },
    400: { description: "The confirmation is invalid.", content: problemContent },
    401: { description: "Authentication is required.", content: problemContent },
    409: {
      description: "The account is already pending deletion or is the last owner.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "delete",
  path: "/api/v1/privacy/account-deletion",
  tags: ["Privacy"],
  summary: "Cancel a pending account deletion",
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "The deletion was cancelled.",
      content: { "application/json": { schema: accountDeletionResponseSchema } },
    },
    401: { description: "Authentication is required.", content: problemContent },
    404: { description: "No pending deletion was found.", content: problemContent },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/privacy/account-deletion/cancel",
  tags: ["Privacy"],
  summary: "Cancel a pending deletion with email and password",
  description: "Used during the grace period when the account is disabled for normal sessions.",
  request: {
    body: { content: { "application/json": { schema: accountDeletionCancelRequestSchema } } },
  },
  responses: {
    200: {
      description: "The deletion was cancelled.",
      content: { "application/json": { schema: accountDeletionResponseSchema } },
    },
    401: { description: "The credentials are invalid.", content: problemContent },
    404: { description: "No pending deletion was found.", content: problemContent },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/organizations/current/retention",
  tags: ["Privacy"],
  summary: "Read retention settings",
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "The organization retention policy.",
      content: { "application/json": { schema: retentionResponseSchema } },
    },
    401: { description: "Authentication is required.", content: problemContent },
    403: {
      description: "Only owners and admins can read retention settings.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "patch",
  path: "/api/v1/organizations/current/retention",
  tags: ["Privacy"],
  summary: "Update retention settings",
  security: [{ bearerAuth: [] }],
  request: { body: { content: { "application/json": { schema: updateRetentionRequestSchema } } } },
  responses: {
    200: {
      description: "The retention policy was updated.",
      content: { "application/json": { schema: retentionResponseSchema } },
    },
    400: { description: "The retention values failed validation.", content: problemContent },
    401: { description: "Authentication is required.", content: problemContent },
    403: { description: "Only organization owners can change retention.", content: problemContent },
  },
});

const ssoOrgParams = z.object({ orgSlug: z.string().min(1).max(50) });

registry.registerPath({
  method: "get",
  path: "/api/v1/organizations/current/sso",
  tags: ["Single sign-on"],
  summary: "Read the organization SSO configuration",
  description: "Only organization owners can read the SSO configuration. Secrets are redacted.",
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "The SSO configuration without the stored client secret.",
      content: { "application/json": { schema: ssoConfigResponse } },
    },
    401: { description: "Authentication is required.", content: problemContent },
    403: {
      description: "Only organization owners can read SSO settings.",
      content: problemContent,
    },
    404: { description: "SSO is not configured for the organization.", content: problemContent },
  },
});

registry.registerPath({
  method: "put",
  path: "/api/v1/organizations/current/sso",
  tags: ["Single sign-on"],
  summary: "Create or update the organization SSO configuration",
  description:
    "Owners can configure OIDC or SAML. Changing the configuration resets the last connection test; enforcement requires a successful test and explicit confirmation.",
  security: [{ bearerAuth: [] }],
  request: {
    body: { content: { "application/json": { schema: updateSsoConfigRequest } } },
  },
  responses: {
    200: {
      description: "The SSO configuration was saved.",
      content: { "application/json": { schema: ssoConfigResponse } },
    },
    400: {
      description: "The configuration is invalid or enforcement is not ready.",
      content: problemContent,
    },
    401: { description: "Authentication is required.", content: problemContent },
    403: {
      description: "Only organization owners can change SSO settings.",
      content: problemContent,
    },
    409: {
      description: "The secret cannot be decrypted or enforcement must be disabled first.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/organizations/current/sso/test",
  tags: ["Single sign-on"],
  summary: "Test the SSO connection",
  description:
    "Checks the OIDC discovery document and JWKS, or the SAML metadata and signing certificate. The result is stored and gates enforcement.",
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "The connection test result.",
      content: { "application/json": { schema: ssoTestResponse } },
    },
    400: { description: "The configuration is incomplete.", content: problemContent },
    401: { description: "Authentication is required.", content: problemContent },
    403: { description: "Only organization owners can test SSO.", content: problemContent },
    404: { description: "SSO is not configured for the organization.", content: problemContent },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/auth/sso/{orgSlug}",
  tags: ["Single sign-on"],
  summary: "Read the public SSO status for an organization",
  request: { params: ssoOrgParams },
  responses: {
    200: {
      description: "The configured provider and enforcement state.",
      content: { "application/json": { schema: ssoPublicStatusResponse } },
    },
    404: { description: "SSO is not enabled for the organization.", content: problemContent },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/auth/sso/oidc/{orgSlug}/start",
  tags: ["Single sign-on"],
  summary: "Start an OIDC login",
  description:
    "Sets an HttpOnly flow cookie with state, nonce, and PKCE verifier, then redirects to the identity provider.",
  request: { params: ssoOrgParams },
  responses: {
    302: { description: "Redirect to the identity provider authorization endpoint." },
    404: { description: "OIDC is not enabled for the organization.", content: problemContent },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/auth/sso/oidc/{orgSlug}/callback",
  tags: ["Single sign-on"],
  summary: "Complete an OIDC login",
  description:
    "Validates state and nonce, verifies the identity token signature, issuer, audience, and expiry, then provisions the user and redirects to the web app.",
  request: { params: ssoOrgParams },
  responses: {
    302: { description: "Redirect to the web app with a session cookie." },
    400: { description: "The state or callback is invalid.", content: problemContent },
    401: { description: "The identity token or email is invalid.", content: problemContent },
    403: {
      description: "The identity is not allowed to join the organization.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/auth/sso/saml/{orgSlug}/start",
  tags: ["Single sign-on"],
  summary: "Start a SAML login",
  description: "Creates a signed-state AuthnRequest and redirects to the IdP SSO endpoint.",
  request: { params: ssoOrgParams },
  responses: {
    302: { description: "Redirect to the identity provider SSO endpoint." },
    400: { description: "The SAML configuration is incomplete.", content: problemContent },
    404: { description: "SAML is not enabled for the organization.", content: problemContent },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/sso/saml/{orgSlug}/acs",
  tags: ["Single sign-on"],
  summary: "Consume a SAML assertion",
  description:
    "Validates the assertion signature, audience, recipient, expiry, and replay cache, then provisions the user and redirects to the web app.",
  request: {
    params: ssoOrgParams,
    body: {
      content: {
        "application/x-www-form-urlencoded": {
          schema: z.object({ SAMLResponse: z.string(), RelayState: z.string().optional() }),
        },
      },
    },
  },
  responses: {
    302: { description: "Redirect to the web app with a session cookie." },
    400: { description: "The SAML response or login state is invalid.", content: problemContent },
    401: { description: "The assertion could not be verified.", content: problemContent },
    403: {
      description: "The identity is not allowed to join the organization.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/auth/sso/saml/{orgSlug}/metadata",
  tags: ["Single sign-on"],
  summary: "Read the service provider metadata",
  description: "Returns the SAML metadata XML used to register this application with the IdP.",
  request: { params: ssoOrgParams },
  responses: {
    200: {
      description: "SAML service provider metadata.",
      content: { "application/samlmetadata+xml": { schema: z.string() } },
    },
    400: { description: "The SAML configuration is incomplete.", content: problemContent },
    404: { description: "SAML is not configured for the organization.", content: problemContent },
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
