import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createEmailQueue, emailJobId } from "../src/lib/email-queue";

import type { EmailQueue } from "../src/lib/email-queue";
import type { Mailer, MailMessage } from "../src/lib/mailer";

const hasRedis = Boolean(process.env["REDIS_URL"]);
const redisUrl = process.env["REDIS_URL"] ?? "redis://localhost:6379";

async function waitFor(predicate: () => Promise<boolean>, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (await predicate()) {
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  throw new Error("Timed out waiting for the email queue.");
}

function job(idempotencyKey: string) {
  return {
    to: "recipient@example.com",
    template: "mention" as const,
    locale: "id" as const,
    idempotencyKey,
    variables: {
      actorName: "Andi",
      cardTitle: "Fix login",
      boardName: "Roadmap",
      url: "http://localhost:3000/boards/board-1",
    },
  };
}

describe.skipIf(!hasRedis)("email queue integration", () => {
  const sent: MailMessage[] = [];
  let failing = false;
  let queue: EmailQueue;
  const mailer: Mailer = {
    async send(message) {
      if (failing) {
        throw new Error("SMTP unavailable");
      }

      sent.push(message);
    },
  };

  beforeAll(async () => {
    queue = createEmailQueue({
      redisUrl,
      mailer,
      queueName: `email-test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      attempts: 3,
      backoffMs: 50,
      cleanOnClose: true,
    });
    await queue.ready();
  });

  afterAll(async () => {
    await queue.close();
  });

  it("creates deterministic job ids", () => {
    expect(emailJobId("same")).toBe(emailJobId("same"));
    expect(emailJobId("same")).not.toBe(emailJobId("different"));
  });

  it("sends one email for duplicate idempotency keys", async () => {
    const key = `duplicate-${Date.now()}`;

    await expect(queue.enqueue(job(key))).resolves.toBe(true);
    await expect(queue.enqueue(job(key))).resolves.toBe(true);

    await waitFor(async () => (await queue.stats()).completed >= 1);

    expect(sent).toHaveLength(1);
    expect(sent[0]?.subject).toBe("Anda disebut di Fix login");
  });

  it("retries SMTP failures with backoff and records the failed job", async () => {
    failing = true;

    await queue.enqueue(job(`failure-${Date.now()}`));
    await waitFor(async () => (await queue.stats()).failed >= 1);

    const stats = await queue.stats();

    expect(stats.failed).toBeGreaterThanOrEqual(1);
    expect(stats.completed).toBe(1);
  });
});
