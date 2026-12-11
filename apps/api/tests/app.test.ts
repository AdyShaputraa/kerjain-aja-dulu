import request from "supertest";
import { describe, expect, it } from "vitest";

import { createApp } from "../src/app";

describe("API bootstrap", () => {
  it("responds to GET /api/v1/ping", async () => {
    const response = await request(createApp()).get("/api/v1/ping");

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: "ok", service: "api" });
    expect(typeof response.body.timestamp).toBe("string");
  });

  it("returns JSON 404 for unknown routes", async () => {
    const response = await request(createApp()).get("/api/v1/unknown");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: "Not Found" });
  });

  it("returns 400 for malformed JSON", async () => {
    const response = await request(createApp())
      .post("/api/v1/ping")
      .set("Content-Type", "application/json")
      .send("{");

    expect(response.status).toBe(400);
  });
});
