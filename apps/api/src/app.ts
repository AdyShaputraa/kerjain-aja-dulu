import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";

import { env } from "./env.js";
import { domainEvents } from "./lib/domain-events.js";
import { createLogger } from "./lib/logger.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { createMetricsMiddleware } from "./middleware/metrics.js";
import { createRequestLogger } from "./middleware/request-logger.js";
import { createResponseCache } from "./middleware/response-cache.js";
import { startActivityConsumer } from "./modules/activities/activity.consumer.js";
import { createActivityRouter } from "./modules/activities/activity.routes.js";
import { createAttachmentRouter } from "./modules/attachments/attachment.routes.js";
import { createAuditRouter } from "./modules/audit/audit.routes.js";
import { createAuthRouter } from "./modules/auth/auth.routes.js";
import { createAutomationRouter } from "./modules/automation/automation.routes.js";
import { createBacklogRouter } from "./modules/backlog/backlog.routes.js";
import { createBoardRouter } from "./modules/boards/board.routes.js";
import { createCardRouter } from "./modules/cards/card.routes.js";
import { createChecklistRouter } from "./modules/checklists/checklist.routes.js";
import { createCommentRouter } from "./modules/comments/comment.routes.js";
import { createCustomFieldRouter } from "./modules/custom-fields/custom-field.routes.js";
import { docsRouter } from "./modules/docs/docs.routes.js";
import { createHealthRouter } from "./modules/health/health.routes.js";
import { createInvitationRouter } from "./modules/invitations/invitation.routes.js";
import { createLabelRouter } from "./modules/labels/label.routes.js";
import { createListRouter } from "./modules/lists/list.routes.js";
import { createMembershipRouter } from "./modules/memberships/membership.routes.js";
import { createNotificationRouter } from "./modules/notifications/notification.routes.js";
import { createObservabilityRouter } from "./modules/observability/observability.routes.js";
import { createOrganizationRouter } from "./modules/organizations/organization.routes.js";
import { createPrivacyRouter } from "./modules/privacy/privacy.routes.js";
import { createProjectAccessRouter } from "./modules/project-access/project-access.routes.js";
import { createProjectRouter } from "./modules/projects/project.routes.js";
import { createRealtimeRouter } from "./modules/realtime/realtime.routes.js";
import { createReportsRouter } from "./modules/reports/reports.routes.js";
import { createSearchRouter } from "./modules/search/search.routes.js";
import { createSprintRouter } from "./modules/sprints/sprint.routes.js";
import { createDefaultSsoEnforcement } from "./modules/sso/sso.factory.js";
import { createOrganizationSsoRouter, createSsoAuthRouter } from "./modules/sso/sso.routes.js";
import { createSubtaskRouter } from "./modules/subtasks/subtask.routes.js";
import { systemRouter } from "./modules/system/system.routes.js";
import { createTwoFactorRouter } from "./modules/two-factor/two-factor.routes.js";
import { createUserRouter } from "./modules/users/user.routes.js";
import { createViewRouter } from "./modules/views/view.routes.js";

import type { Mailer } from "./lib/mailer.js";
import type { OAuthClients } from "./modules/auth/auth.oauth.js";
import type { AuthRateLimiters } from "./modules/auth/auth.rate-limits.js";
import type { SsoGate } from "./modules/auth/auth.service.js";
import type { ReadinessChecks } from "./modules/health/health.service.js";
import type { Logger } from "pino";

export interface CreateAppOptions {
  logger?: Logger;
  readinessChecks?: ReadinessChecks;
  corsOrigins?: string[];
  mailer?: Mailer;
  oauthClients?: OAuthClients;
  rateLimiters?: AuthRateLimiters | false;
  sso?: SsoGate;
  metricsToken?: string | undefined;
  metricsChecks?: ReadinessChecks | undefined;
  responseCacheTtlSeconds?: number;
  trustProxyHops?: number;
}

export function createApp(options: CreateAppOptions = {}): express.Express {
  const app = express();
  const logger = options.logger ?? createLogger();

  app.disable("x-powered-by");
  startActivityConsumer();

  if (options.trustProxyHops && options.trustProxyHops > 0) {
    app.set("trust proxy", options.trustProxyHops);
  }

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );
  app.use(createRequestLogger(logger));
  app.use(createMetricsMiddleware());
  app.use(
    createResponseCache({
      ttlSeconds: options.responseCacheTtlSeconds ?? env.READ_CACHE_SECONDS ?? 0,
      events: domainEvents,
    }),
  );
  app.use(cookieParser());

  if (options.corsOrigins && options.corsOrigins.length > 0) {
    app.use(
      cors({
        origin: options.corsOrigins,
        credentials: true,
        allowedHeaders: [
          "Content-Type",
          "Authorization",
          "X-Request-Id",
          "X-CSRF-Token",
          "X-Organization-Id",
        ],
        exposedHeaders: ["X-Request-Id"],
      }),
    );
  }

  app.use(express.json({ limit: "1mb" }));
  app.use("/api/v1", (_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Pragma", "no-cache");
    next();
  });
  app.use(createHealthRouter(options.readinessChecks));
  app.use("/api/v1", docsRouter);
  app.use("/api/v1", systemRouter);
  app.use(
    "/api/v1",
    createObservabilityRouter({
      token: options.metricsToken ?? env.METRICS_TOKEN,
      checks: options.metricsChecks ?? options.readinessChecks,
    }),
  );
  app.use(
    "/api/v1/auth",
    createAuthRouter({
      mailer: options.mailer,
      logger,
      oauthClients: options.oauthClients,
      rateLimiters: options.rateLimiters,
      sso: options.sso ?? createDefaultSsoEnforcement(logger),
    }),
  );
  app.use("/api/v1/auth", createTwoFactorRouter());
  app.use("/api/v1/auth", createSsoAuthRouter());
  app.use("/api/v1/organizations", createOrganizationRouter());
  app.use("/api/v1/organizations", createOrganizationSsoRouter());
  app.use("/api/v1/organizations", createMembershipRouter());
  app.use("/api/v1", createInvitationRouter({ mailer: options.mailer, logger }));
  app.use("/api/v1", createBoardRouter());
  app.use("/api/v1", createListRouter());
  app.use("/api/v1", createCardRouter());
  app.use("/api/v1", createCustomFieldRouter());
  app.use("/api/v1", createSprintRouter());
  app.use("/api/v1", createBacklogRouter());
  app.use("/api/v1", createLabelRouter());
  app.use("/api/v1", createChecklistRouter());
  app.use("/api/v1", createSubtaskRouter());
  app.use("/api/v1", createCommentRouter());
  app.use("/api/v1", createAttachmentRouter());
  app.use("/api/v1", createActivityRouter());
  app.use("/api/v1", createRealtimeRouter());
  app.use("/api/v1", createNotificationRouter());
  app.use("/api/v1", createSearchRouter());
  app.use("/api/v1", createUserRouter());
  app.use("/api/v1", createViewRouter());
  app.use("/api/v1", createReportsRouter());
  app.use("/api/v1", createAutomationRouter());
  app.use("/api/v1", createAuditRouter());
  app.use("/api/v1", createPrivacyRouter());
  app.use("/api/v1/projects", createProjectAccessRouter());
  app.use("/api/v1/projects", createProjectRouter());
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
