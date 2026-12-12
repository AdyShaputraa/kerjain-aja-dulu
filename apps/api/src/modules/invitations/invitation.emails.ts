import type { MailMessage } from "../../lib/mailer.js";

const APP_NAME = "Kerjain Aja Dulu";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export interface InvitationEmailInput {
  to: string;
  organizationName: string;
  role: string;
  url: string;
}

export function buildInvitationEmail(input: InvitationEmailInput): MailMessage {
  const text = [
    "Halo,",
    "",
    `Kamu diundang bergabung dengan ${input.organizationName} di ${APP_NAME}.`,
    `Peran yang ditawarkan: ${input.role}.`,
    "Buka tautan berikut untuk menerima undangan:",
    input.url,
    "",
    "Tautan ini berlaku selama 7 hari dan hanya dapat dipakai sekali.",
    "Jika kamu tidak merasa diundang, abaikan email ini.",
  ].join("\n");
  const html = [
    "<p>Halo,</p>",
    `<p>Kamu diundang bergabung dengan ${escapeHtml(input.organizationName)} di ${APP_NAME}.</p>`,
    `<p>Peran yang ditawarkan: <strong>${escapeHtml(input.role)}</strong>.</p>`,
    `<p><a href="${escapeHtml(input.url)}">Terima undangan</a></p>`,
    "<p>Tautan ini berlaku selama 7 hari dan hanya dapat dipakai sekali.</p>",
    "<p>Jika kamu tidak merasa diundang, abaikan email ini.</p>",
  ].join("");

  return {
    to: input.to,
    subject: `Undangan bergabung dengan ${input.organizationName}`,
    text,
    html,
  };
}
