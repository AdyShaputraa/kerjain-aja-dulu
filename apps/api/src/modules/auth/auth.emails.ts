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

export interface VerificationEmailInput {
  to: string;
  name?: string | undefined;
  url: string;
}

export function buildVerificationEmail(input: VerificationEmailInput): MailMessage {
  const greeting = input.name ? `Halo ${input.name},` : "Halo,";
  const text = [
    greeting,
    "",
    `Terima kasih sudah mendaftar di ${APP_NAME}.`,
    "Buka tautan berikut untuk memverifikasi email kamu:",
    input.url,
    "",
    "Tautan ini berlaku selama 24 jam dan hanya dapat dipakai sekali.",
    "Jika kamu tidak merasa mendaftar, abaikan email ini.",
  ].join("\n");

  const html = [
    `<p>${escapeHtml(greeting)}</p>`,
    `<p>Terima kasih sudah mendaftar di ${APP_NAME}.</p>`,
    `<p><a href="${escapeHtml(input.url)}">Verifikasi email</a></p>`,
    "<p>Tautan ini berlaku selama 24 jam dan hanya dapat dipakai sekali.</p>",
    "<p>Jika kamu tidak merasa mendaftar, abaikan email ini.</p>",
  ].join("");

  return {
    to: input.to,
    subject: `Verifikasi email ${APP_NAME}`,
    text,
    html,
  };
}

export interface ResetPasswordEmailInput {
  to: string;
  name?: string | undefined;
  url: string;
}

export function buildPasswordResetEmail(input: ResetPasswordEmailInput): MailMessage {
  const greeting = input.name ? `Halo ${input.name},` : "Halo,";
  const text = [
    greeting,
    "",
    `Kami menerima permintaan reset password untuk akun ${APP_NAME} kamu.`,
    "Buka tautan berikut untuk membuat password baru:",
    input.url,
    "",
    "Tautan ini berlaku selama 30 menit dan hanya dapat dipakai sekali.",
    "Jika kamu tidak meminta reset password, abaikan email ini.",
  ].join("\n");

  const html = [
    `<p>${escapeHtml(greeting)}</p>`,
    `<p>Kami menerima permintaan reset password untuk akun ${APP_NAME} kamu.</p>`,
    `<p><a href="${escapeHtml(input.url)}">Reset password</a></p>`,
    "<p>Tautan ini berlaku selama 30 menit dan hanya dapat dipakai sekali.</p>",
    "<p>Jika kamu tidak meminta reset password, abaikan email ini.</p>",
  ].join("");

  return {
    to: input.to,
    subject: `Reset password ${APP_NAME}`,
    text,
    html,
  };
}
