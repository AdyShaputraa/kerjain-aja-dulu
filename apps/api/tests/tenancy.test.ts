import { describe, expect, it } from "vitest";

import { AppError } from "../src/lib/app-error";
import { toProblemDetails } from "../src/lib/problem-details";
import {
  createTenantContext,
  requireTenantResource,
  tenantWhere,
} from "../src/modules/tenancy/tenant-context";

import type { Request } from "express";

const ORGANIZATION_ID = "5f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e";

function fakeRequest(): Request {
  return { headers: {}, originalUrl: "/api/v1/example" } as unknown as Request;
}

describe("tenant context", () => {
  it("accepts a valid organization id and freezes the context", () => {
    const tenant = createTenantContext({ organizationId: ORGANIZATION_ID });

    expect(tenant).toEqual({ organizationId: ORGANIZATION_ID });
    expect(Object.isFrozen(tenant)).toBe(true);
  });

  it("rejects a missing or malformed organization id with a ZodError", () => {
    expect(() => createTenantContext({})).toThrow();
    expect(() => createTenantContext({ organizationId: "not-a-uuid" })).toThrow();
    expect(() => createTenantContext({ organizationId: 42 })).toThrow();
  });

  it("maps invalid tenant input to a 400 problem+json with field details", () => {
    let error: unknown;

    try {
      createTenantContext({ organizationId: "not-a-uuid" });
    } catch (caught) {
      error = caught;
    }

    const problem = toProblemDetails(error, fakeRequest());

    expect(problem).toMatchObject({
      title: "Validation Error",
      status: 400,
      detail: "Request validation failed.",
      errors: [{ path: "organizationId" }],
    });
  });

  it("builds the tenant filter from the context", () => {
    const tenant = createTenantContext({ organizationId: ORGANIZATION_ID });

    expect(tenantWhere(tenant)).toEqual({ organizationId: ORGANIZATION_ID });
  });

  it("returns the resource when it belongs to the tenant", () => {
    const resource = { id: "resource-1", organizationId: ORGANIZATION_ID };

    expect(requireTenantResource(resource)).toBe(resource);
  });

  it("returns 404 when the resource is missing or foreign", () => {
    for (const value of [null, undefined]) {
      let error: unknown;

      try {
        requireTenantResource(value);
      } catch (caught) {
        error = caught;
      }

      expect(error).toBeInstanceOf(AppError);
      expect(toProblemDetails(error, fakeRequest())).toMatchObject({
        title: "Not Found",
        status: 404,
        detail: "The requested resource was not found.",
      });
    }
  });
});
