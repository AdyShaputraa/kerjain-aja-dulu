import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { createResponseCache } from "../src/middleware/response-cache";

describe("response cache middleware", () => {
  it("serves a repeated authenticated GET from memory", async () => {
    let calls = 0;
    const app = express();

    app.use(createResponseCache({ ttlSeconds: 60 }));
    app.get("/api/v1/projects", (_request, response) => {
      calls += 1;
      response.setHeader("ETag", '"v1"');
      response.json({ projects: [{ id: "project-1" }] });
    });

    const first = await request(app).get("/api/v1/projects").set("Authorization", "Bearer token-a");
    const second = await request(app)
      .get("/api/v1/projects")
      .set("Authorization", "Bearer token-a");

    expect(first.status).toBe(200);
    expect(first.headers["x-cache"]).toBe("MISS");
    expect(second.status).toBe(200);
    expect(second.headers["x-cache"]).toBe("HIT");
    expect(second.body).toEqual({ projects: [{ id: "project-1" }] });
    expect(calls).toBe(1);
  });

  it("never shares a cached body between tokens or organizations", async () => {
    const app = express();

    app.use(createResponseCache({ ttlSeconds: 60 }));
    app.get("/api/v1/projects", (request_, response) => {
      response.json({ owner: request_.headers.authorization ?? "anonymous" });
    });

    await request(app).get("/api/v1/projects").set("Authorization", "Bearer token-a");
    const otherToken = await request(app)
      .get("/api/v1/projects")
      .set("Authorization", "Bearer token-b");
    const otherOrganization = await request(app)
      .get("/api/v1/projects")
      .set("Authorization", "Bearer token-a")
      .set("X-Organization-Id", "org-b");

    expect(otherToken.headers["x-cache"]).toBe("MISS");
    expect(otherToken.body).toEqual({ owner: "Bearer token-b" });
    expect(otherOrganization.headers["x-cache"]).toBe("MISS");
  });

  it("answers a matching If-None-Match with 304", async () => {
    const app = express();

    app.use(createResponseCache({ ttlSeconds: 60 }));
    app.get("/api/v1/boards/board-1/snapshot", (_request, response) => {
      response.setHeader("ETag", '"snapshot-v1"');
      response.json({ snapshot: { cards: [] } });
    });

    await request(app).get("/api/v1/boards/board-1/snapshot");
    const cached = await request(app)
      .get("/api/v1/boards/board-1/snapshot")
      .set("If-None-Match", '"snapshot-v1"');

    expect(cached.status).toBe(304);
    expect(cached.headers["x-cache"]).toBe("HIT");
  });

  it("does not cache mutations or unrelated paths", async () => {
    let calls = 0;
    const app = express();

    app.use(createResponseCache({ ttlSeconds: 60 }));
    app.get("/api/v1/auth/me", (_request, response) => {
      calls += 1;
      response.json({ me: true });
    });
    app.post("/api/v1/projects", (_request, response) => {
      calls += 1;
      response.status(201).json({ created: true });
    });

    await request(app).get("/api/v1/auth/me");
    await request(app).get("/api/v1/auth/me");
    await request(app).post("/api/v1/projects");

    expect(calls).toBe(3);
  });

  it("stops serving a body after the TTL expires", async () => {
    let now = 1_000;
    let calls = 0;
    const app = express();

    app.use(createResponseCache({ ttlSeconds: 1, now: () => now }));
    app.get("/api/v1/projects", (_request, response) => {
      calls += 1;
      response.json({ call: calls });
    });

    await request(app).get("/api/v1/projects");
    now += 1_500;
    const fresh = await request(app).get("/api/v1/projects");

    expect(fresh.headers["x-cache"]).toBe("MISS");
    expect(calls).toBe(2);
  });
});
