import type { Mailer, MailMessage } from "../src/lib/mailer";

export interface FakeMailer {
  mailer: Mailer;
  messages: MailMessage[];
}

export function createFakeMailer(): FakeMailer {
  const messages: MailMessage[] = [];

  return {
    messages,
    mailer: {
      async send(message: MailMessage): Promise<void> {
        messages.push(message);
      },
    },
  };
}

export function extractToken(message: MailMessage | undefined): string {
  const match = message?.text.match(/token=([^\s]+)/);

  if (!match?.[1]) {
    throw new Error("Verification token was not found in the email.");
  }

  return decodeURIComponent(match[1]);
}
