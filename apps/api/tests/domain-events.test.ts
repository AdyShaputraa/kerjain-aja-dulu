import { describe, expect, it, vi } from "vitest";

import { createDomainEventBus } from "../src/lib/domain-events";

const baseInput = {
  name: "project.created" as const,
  organizationId: "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
  actorId: "6f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
  payload: { entityId: "7f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e", version: "1" },
  dedupeKey: "project.created:test",
};

function flush(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

describe("domain event bus", () => {
  it("publishes a minimal event with a deterministic id", async () => {
    const now = new Date("2026-01-01T00:00:00Z");
    const logger = { info: vi.fn(), warn: vi.fn() };
    const handler = vi.fn();
    const bus = createDomainEventBus({ logger, now: () => now });

    bus.subscribe("project.created", handler);
    bus.publish(baseInput);

    await flush();

    expect(handler).toHaveBeenCalledTimes(1);

    const event = handler.mock.calls[0]?.[0];

    expect(event).toMatchObject({
      name: "project.created",
      occurredAt: now.toISOString(),
      organizationId: baseInput.organizationId,
      actorId: baseInput.actorId,
      payload: baseInput.payload,
    });
    expect(event.id).toMatch(/^[a-f0-9]{32}$/);
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: "domain.event", domainEventId: event.id }),
      expect.any(String),
    );

    const secondHandler = vi.fn();
    const secondBus = createDomainEventBus({ logger, now: () => now });

    secondBus.subscribe("project.created", secondHandler);
    secondBus.publish(baseInput);
    await flush();

    expect(secondHandler.mock.calls[0]?.[0].id).toBe(event.id);
  });

  it("skips duplicate events with the same dedupe key", async () => {
    const logger = { info: vi.fn(), warn: vi.fn() };
    const handler = vi.fn();
    const bus = createDomainEventBus({ logger });

    bus.subscribe("project.created", handler);
    bus.publish(baseInput);
    bus.publish(baseInput);
    bus.publish({ ...baseInput, dedupeKey: "project.created:other" });

    await flush();

    expect(handler).toHaveBeenCalledTimes(2);
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: "domain.event.duplicate" }),
      expect.any(String),
    );
  });

  it("contains handler failures without throwing or blocking other handlers", async () => {
    const logger = { info: vi.fn(), warn: vi.fn() };
    const failing = vi.fn(() => {
      throw new Error("notification down");
    });
    const healthy = vi.fn();
    const bus = createDomainEventBus({ logger });

    bus.subscribe("project.created", failing);
    bus.subscribe("project.created", healthy);

    expect(() => bus.publish(baseInput)).not.toThrow();

    await flush();

    expect(failing).toHaveBeenCalledTimes(1);
    expect(healthy).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ event: "domain.event.handler_failed" }),
      expect.any(String),
    );
  });

  it("supports unsubscribing", async () => {
    const handler = vi.fn();
    const bus = createDomainEventBus();
    const unsubscribe = bus.subscribe("project.updated", handler);

    unsubscribe();
    bus.publish({ ...baseInput, name: "project.updated", dedupeKey: "updated:test" });
    await flush();

    expect(handler).not.toHaveBeenCalled();
  });
});
