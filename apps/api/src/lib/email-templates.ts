import { APP_NAME } from "@kad/shared";

import { NOTIFICATION_TYPES, type NotificationTypeValue } from "./contracts/notifications.js";

export type EmailLocale = "id" | "en";

export interface NotificationEmailVariables {
  actorName: string;
  cardTitle: string;
  boardName: string;
  url: string;
  dueDate?: string;
  sprintName?: string;
  sprintEvent?: "started" | "completed" | "moved";
}

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function greeting(locale: EmailLocale): string {
  return locale === "id" ? "Halo," : "Hello,";
}

function footer(locale: EmailLocale): string {
  return locale === "id"
    ? "Anda menerima email ini karena preferensi notifikasi akun Anda."
    : "You received this email because of your notification preferences.";
}

function subjectFor(
  template: NotificationTypeValue,
  locale: EmailLocale,
  variables: NotificationEmailVariables,
): string {
  if (locale === "en") {
    switch (template) {
      case "mention":
        return `You were mentioned in ${variables.cardTitle}`;
      case "assignment":
        return `You were assigned to ${variables.cardTitle}`;
      case "comment":
        return `New comment on ${variables.cardTitle}`;
      case "due_date":
        return `${variables.cardTitle} is due soon`;
      case "sprint":
        if (variables.sprintEvent === "moved") {
          return `${variables.cardTitle} moved to ${variables.sprintName ?? "the backlog"}`;
        }

        return `${variables.sprintName ?? variables.cardTitle} ${
          variables.sprintEvent === "completed" ? "completed" : "started"
        }`;
    }
  }

  switch (template) {
    case "mention":
      return `Anda disebut di ${variables.cardTitle}`;
    case "assignment":
      return `Anda ditugaskan ke ${variables.cardTitle}`;
    case "comment":
      return `Komentar baru di ${variables.cardTitle}`;
    case "due_date":
      return `Tenggat ${variables.cardTitle} mendekat`;
    case "sprint":
      if (variables.sprintEvent === "moved") {
        return `${variables.cardTitle} dipindahkan ke ${variables.sprintName ?? "backlog"}`;
      }

      return `${variables.sprintName ?? variables.cardTitle} ${
        variables.sprintEvent === "completed" ? "selesai" : "dimulai"
      }`;
  }
}

function bodyFor(
  template: NotificationTypeValue,
  locale: EmailLocale,
  variables: NotificationEmailVariables,
): string {
  const due = variables.dueDate ? ` (${variables.dueDate})` : "";

  if (locale === "en") {
    switch (template) {
      case "mention":
        return `${variables.actorName} mentioned you in a comment on "${variables.cardTitle}" in ${variables.boardName}.`;
      case "assignment":
        return `${variables.actorName} assigned you to "${variables.cardTitle}" in ${variables.boardName}.`;
      case "comment":
        return `${variables.actorName} commented on "${variables.cardTitle}" in ${variables.boardName}.`;
      case "due_date":
        return `"${variables.cardTitle}" in ${variables.boardName} is due soon${due}.`;
      case "sprint":
        if (variables.sprintEvent === "moved") {
          return `${variables.actorName} moved "${variables.cardTitle}" to ${variables.sprintName ?? "the backlog"} in ${variables.boardName}.`;
        }

        return `${variables.actorName} ${variables.sprintEvent === "completed" ? "completed" : "started"} sprint "${variables.sprintName ?? variables.cardTitle}" in ${variables.boardName}.`;
    }
  }

  switch (template) {
    case "mention":
      return `${variables.actorName} menyebut Anda dalam komentar di "${variables.cardTitle}" pada ${variables.boardName}.`;
    case "assignment":
      return `${variables.actorName} menugaskan Anda ke "${variables.cardTitle}" pada ${variables.boardName}.`;
    case "comment":
      return `${variables.actorName} mengomentari "${variables.cardTitle}" pada ${variables.boardName}.`;
    case "due_date":
      return `"${variables.cardTitle}" pada ${variables.boardName} mendekati tenggat${due}.`;
    case "sprint":
      if (variables.sprintEvent === "moved") {
        return `${variables.actorName} memindahkan "${variables.cardTitle}" ke ${variables.sprintName ?? "backlog"} di ${variables.boardName}.`;
      }

      return `${variables.actorName} ${variables.sprintEvent === "completed" ? "menyelesaikan" : "memulai"} sprint "${variables.sprintName ?? variables.cardTitle}" di ${variables.boardName}.`;
  }
}

/**
 * Renders a plain-text and HTML notification email. Variables are escaped
 * before interpolation so a card title or display name cannot inject markup.
 */
export function renderNotificationEmail(input: {
  template: NotificationTypeValue;
  locale: EmailLocale;
  variables: NotificationEmailVariables;
}): RenderedEmail {
  const subject = subjectFor(input.template, input.locale, input.variables);
  const body = bodyFor(input.template, input.locale, input.variables);
  const safeUrl = /^https?:\/\//i.test(input.variables.url) ? input.variables.url : "#";
  const text = [
    greeting(input.locale),
    "",
    body,
    "",
    `${input.locale === "id" ? "Buka board" : "Open the board"}: ${safeUrl}`,
    "",
    footer(input.locale),
    APP_NAME,
  ].join("\n");
  const html = [
    `<p>${escapeHtml(greeting(input.locale))}</p>`,
    `<p>${escapeHtml(body)}</p>`,
    `<p><a href="${escapeHtml(safeUrl)}">${escapeHtml(
      input.locale === "id" ? "Buka board" : "Open the board",
    )}</a></p>`,
    `<p style="color:#64748b;font-size:12px">${escapeHtml(footer(input.locale))}</p>`,
    `<p style="color:#64748b;font-size:12px">${escapeHtml(APP_NAME)}</p>`,
  ].join("");

  return { subject, text, html };
}

export function localeOrDefault(locale: string | null | undefined): EmailLocale {
  return locale === "en" ? "en" : "id";
}

export function isNotificationEmailTemplate(value: string): value is NotificationTypeValue {
  return (NOTIFICATION_TYPES as readonly string[]).includes(value);
}
