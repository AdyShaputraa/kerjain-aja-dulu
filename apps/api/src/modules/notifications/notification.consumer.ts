import { localeOrDefault, type EmailLocale } from "../../lib/email-templates.js";
import { logger as defaultLogger } from "../../lib/logger.js";

import type { NotificationTypeValue } from "../../lib/contracts/notifications.js";
import type { DomainEvent, DomainEventBus } from "../../lib/domain-events.js";
import type { ProjectAuthorizer } from "../rbac/project-authorization.js";
import type { OrganizationRole } from "../rbac/rbac.policy.js";
import type { TenantContext } from "../tenancy/tenant-context.js";
import type { NotificationServiceRepository } from "./notification.repository.js";
import type { NotificationService } from "./notification.service.js";
import type { Logger } from "pino";

const CONSUMED_EVENTS = [
  "comment.mentioned",
  "comment.created",
  "card.assignee_added",
  "card.due_soon",
  "card.sprint_changed",
  "sprint.started",
  "sprint.completed",
] as const;

type SprintNotificationEvent = "started" | "completed" | "moved";

export interface NotificationConsumerDeps {
  repository: NotificationServiceRepository;
  service: NotificationService;
  authorizer: ProjectAuthorizer;
  events?: DomainEventBus;
  appUrl: string;
  logger?: Pick<Logger, "warn">;
  now?: () => Date;
}

export interface NotificationConsumer {
  handle(event: DomainEvent): Promise<void>;
  start(): () => void;
}

interface NotificationCopyVariables {
  actorName: string;
  cardTitle: string;
  boardName: string;
  dueDate?: string;
  sprintName?: string;
  sprintEvent?: SprintNotificationEvent;
}

function copy(
  type: NotificationTypeValue,
  locale: EmailLocale,
  variables: NotificationCopyVariables,
): { title: string; body: string } {
  if (locale === "en") {
    switch (type) {
      case "mention":
        return {
          title: `You were mentioned in ${variables.cardTitle}`,
          body: `${variables.actorName} mentioned you in a comment on ${variables.boardName}.`,
        };
      case "assignment":
        return {
          title: `You were assigned to ${variables.cardTitle}`,
          body: `${variables.actorName} assigned you on ${variables.boardName}.`,
        };
      case "comment":
        return {
          title: `New comment on ${variables.cardTitle}`,
          body: `${variables.actorName} commented in ${variables.boardName}.`,
        };
      case "due_date":
        return {
          title: `${variables.cardTitle} is due soon`,
          body: `The card is due${variables.dueDate ? ` on ${variables.dueDate}` : " soon"}.`,
        };
      case "sprint":
        if (variables.sprintEvent === "moved") {
          return {
            title: `${variables.cardTitle} moved to ${variables.sprintName ?? "the backlog"}`,
            body: `${variables.actorName} moved ${variables.cardTitle} in ${variables.boardName}.`,
          };
        }

        return variables.sprintEvent === "completed"
          ? {
              title: `${variables.sprintName ?? variables.cardTitle} completed`,
              body: `${variables.actorName} completed ${variables.sprintName ?? variables.cardTitle} in ${variables.boardName}.`,
            }
          : {
              title: `${variables.sprintName ?? variables.cardTitle} started`,
              body: `${variables.actorName} started ${variables.sprintName ?? variables.cardTitle} in ${variables.boardName}.`,
            };
    }
  }

  switch (type) {
    case "mention":
      return {
        title: `Anda disebut di ${variables.cardTitle}`,
        body: `${variables.actorName} menyebut Anda dalam komentar pada ${variables.boardName}.`,
      };
    case "assignment":
      return {
        title: `Anda ditugaskan ke ${variables.cardTitle}`,
        body: `${variables.actorName} menugaskan Anda pada ${variables.boardName}.`,
      };
    case "comment":
      return {
        title: `Komentar baru di ${variables.cardTitle}`,
        body: `${variables.actorName} mengomentari card pada ${variables.boardName}.`,
      };
    case "due_date":
      return {
        title: `Tenggat ${variables.cardTitle} mendekat`,
        body: `Card ini mendekati tenggat${variables.dueDate ? ` pada ${variables.dueDate}` : ""}.`,
      };
    case "sprint":
      if (variables.sprintEvent === "moved") {
        return {
          title: `${variables.cardTitle} dipindahkan ke ${variables.sprintName ?? "backlog"}`,
          body: `${variables.actorName} memindahkan ${variables.cardTitle} di ${variables.boardName}.`,
        };
      }

      return variables.sprintEvent === "completed"
        ? {
            title: `${variables.sprintName ?? variables.cardTitle} selesai`,
            body: `${variables.actorName} menyelesaikan ${variables.sprintName ?? variables.cardTitle} di ${variables.boardName}.`,
          }
        : {
            title: `${variables.sprintName ?? variables.cardTitle} dimulai`,
            body: `${variables.actorName} memulai ${variables.sprintName ?? variables.cardTitle} di ${variables.boardName}.`,
          };
  }
}

function payloadString(event: DomainEvent, key: string): string | null {
  const value = event.payload[key];

  return typeof value === "string" && value.length > 0 ? value : null;
}

function payloadStrings(event: DomainEvent, key: string): string[] {
  const value = event.payload[key];

  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === "string")
    : [];
}

export function createNotificationConsumer(deps: NotificationConsumerDeps): NotificationConsumer {
  const logger = deps.logger ?? defaultLogger;
  let unsubscribe: (() => void) | null = null;

  async function canReadBoard(
    tenant: TenantContext,
    userId: string,
    projectId: string,
  ): Promise<boolean> {
    const role = await deps.repository.findMembershipRole(tenant, userId);

    if (role === null) {
      return false;
    }

    try {
      await deps.authorizer.authorize(
        { userId, role: role as OrganizationRole, tenant },
        projectId,
        "content:read",
      );

      return true;
    } catch {
      return false;
    }
  }

  async function actorNameFor(actorId: string): Promise<string> {
    const contact = await deps.repository.findUserContact(actorId);

    return contact?.name ?? contact?.email ?? "Seorang anggota";
  }

  async function deliver(input: {
    event: DomainEvent;
    tenant: TenantContext;
    userId: string;
    type: NotificationTypeValue;
    variables: NotificationCopyVariables;
    boardId: string | null;
    projectId: string;
    cardId: string | null;
    sprintId?: string | null;
    url: string;
    dedupeSuffix?: string;
  }): Promise<void> {
    if (input.userId === input.event.actorId && input.type !== "due_date") {
      return;
    }

    const contact = await deps.repository.findUserContact(input.userId);

    if (contact === null) {
      return;
    }

    const localized = copy(input.type, localeOrDefault(contact.locale), input.variables);
    const url = `${deps.appUrl.replace(/\/$/, "")}${input.url}`;
    const dedupeKey = `${input.event.name}:${input.event.id}:${input.userId}${input.dedupeSuffix ?? ""}`;

    await deps.service.createForUser({
      tenant: input.tenant,
      actorId: input.event.actorId,
      userId: input.userId,
      type: input.type,
      title: localized.title,
      body: localized.body,
      data: {
        ...(input.boardId !== null ? { boardId: input.boardId } : {}),
        projectId: input.projectId,
        ...(input.cardId !== null ? { cardId: input.cardId } : {}),
        ...(input.sprintId ? { sprintId: input.sprintId } : {}),
        ...(input.variables.sprintName ? { sprintName: input.variables.sprintName } : {}),
        actorId: input.event.actorId,
        actorName: input.variables.actorName,
        cardTitle: input.variables.cardTitle,
        boardName: input.variables.boardName,
        ...(input.variables.dueDate ? { dueDate: input.variables.dueDate } : {}),
        url,
      },
      dedupeKey,
      email: {
        template: input.type,
        variables: {
          actorName: input.variables.actorName,
          cardTitle: input.variables.cardTitle,
          boardName: input.variables.boardName,
          url,
          ...(input.variables.dueDate ? { dueDate: input.variables.dueDate } : {}),
          ...(input.variables.sprintName ? { sprintName: input.variables.sprintName } : {}),
          ...(input.variables.sprintEvent ? { sprintEvent: input.variables.sprintEvent } : {}),
        },
      },
    });
  }

  async function handle(event: DomainEvent): Promise<void> {
    const tenant = { organizationId: event.organizationId };
    const actorName = await actorNameFor(event.actorId);

    if (event.name === "sprint.started" || event.name === "sprint.completed") {
      const sprintId = payloadString(event, "sprintId") ?? payloadString(event, "entityId");

      if (sprintId === null) {
        return;
      }

      const sprint = await deps.repository.findSprintContext(tenant, sprintId);

      if (sprint === null) {
        return;
      }

      for (const userId of sprint.assignees) {
        if (!(await canReadBoard(tenant, userId, sprint.projectId))) {
          continue;
        }

        await deliver({
          event,
          tenant,
          userId,
          type: "sprint",
          variables: {
            actorName,
            cardTitle: sprint.name,
            boardName: sprint.projectName,
            sprintName: sprint.name,
            sprintEvent: event.name === "sprint.started" ? "started" : "completed",
          },
          boardId: null,
          projectId: sprint.projectId,
          cardId: null,
          sprintId: sprint.sprintId,
          url: `/projects/${sprint.projectId}/sprints`,
        });
      }

      return;
    }

    const cardId = payloadString(event, "cardId") ?? payloadString(event, "entityId");

    if (cardId === null) {
      return;
    }

    const card = await deps.repository.findCardContext(tenant, cardId);

    if (card === null || card.listArchivedAt !== null) {
      return;
    }

    if (event.name === "card.sprint_changed") {
      const sprintId = payloadString(event, "sprintId");
      const sprintName = payloadString(event, "sprintName");

      for (const userId of card.assignees) {
        if (!(await canReadBoard(tenant, userId, card.projectId))) {
          continue;
        }

        await deliver({
          event,
          tenant,
          userId,
          type: "sprint",
          variables: {
            actorName,
            cardTitle: card.title,
            boardName: card.boardName,
            ...(sprintName !== null ? { sprintName } : {}),
            sprintEvent: "moved",
          },
          boardId: card.boardId,
          projectId: card.projectId,
          cardId: card.cardId,
          sprintId,
          url:
            sprintId !== null ? `/projects/${card.projectId}/sprints` : `/boards/${card.boardId}`,
        });
      }

      return;
    }

    if (event.name === "card.due_soon") {
      const userId = payloadString(event, "userId");

      if (userId === null || !(await canReadBoard(tenant, userId, card.projectId))) {
        return;
      }

      const dueDate = payloadString(event, "dueDate");

      await deliver({
        event,
        tenant,
        userId,
        type: "due_date",
        variables: {
          actorName,
          cardTitle: payloadString(event, "cardTitle") ?? card.title,
          boardName: payloadString(event, "boardName") ?? card.boardName,
          ...(dueDate ? { dueDate } : {}),
        },
        boardId: card.boardId,
        projectId: card.projectId,
        cardId: card.cardId,
        url: `/boards/${card.boardId}`,
        ...(dueDate ? { dedupeSuffix: `:${dueDate}` } : {}),
      });

      return;
    }

    if (event.name === "comment.mentioned" || event.name === "card.assignee_added") {
      const userId = payloadString(event, "userId");

      if (userId === null || !(await canReadBoard(tenant, userId, card.projectId))) {
        return;
      }

      const type = event.name === "comment.mentioned" ? "mention" : "assignment";

      await deliver({
        event,
        tenant,
        userId,
        type,
        variables: {
          actorName,
          cardTitle: card.title,
          boardName: card.boardName,
        },
        boardId: card.boardId,
        projectId: card.projectId,
        cardId: card.cardId,
        url: `/boards/${card.boardId}`,
      });

      return;
    }

    if (event.name === "comment.created") {
      const mentioned = new Set(payloadStrings(event, "mentions"));
      const recipients = card.assignees.filter(
        (userId) => userId !== event.actorId && !mentioned.has(userId),
      );

      for (const userId of recipients) {
        if (!(await canReadBoard(tenant, userId, card.projectId))) {
          continue;
        }

        await deliver({
          event,
          tenant,
          userId,
          type: "comment",
          variables: {
            actorName,
            cardTitle: card.title,
            boardName: card.boardName,
          },
          boardId: card.boardId,
          projectId: card.projectId,
          cardId: card.cardId,
          url: `/boards/${card.boardId}`,
        });
      }
    }
  }

  return {
    handle,

    start() {
      if (unsubscribe !== null) {
        return unsubscribe;
      }

      const unsubscribers = CONSUMED_EVENTS.map((name) =>
        deps.events?.subscribe(name, async (event) => {
          try {
            await handle(event);
          } catch (error) {
            logger.warn(
              { event: "notification.consumer_failed", name: event.name, err: error },
              "Notification consumer failed",
            );
          }
        }),
      ).filter((entry): entry is () => void => typeof entry === "function");

      unsubscribe = () => {
        for (const entry of unsubscribers) {
          entry();
        }
      };

      return unsubscribe;
    },
  };
}
