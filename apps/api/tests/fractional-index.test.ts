import { describe, expect, it } from "vitest";

import {
  INITIAL_POSITION,
  PositionExhaustedError,
  positionBetween,
  rebalancedPosition,
} from "../src/lib/fractional-index";

describe("positionBetween", () => {
  it("creates a non-empty initial position", () => {
    expect(INITIAL_POSITION.length).toBeGreaterThan(0);
    expect(INITIAL_POSITION).toMatch(/^[0-9a-z]+$/);
  });

  it("places a position strictly between two bounds", () => {
    const position = positionBetween("a", "b");

    expect(position > "a").toBe(true);
    expect(position < "b").toBe(true);
  });

  it("appends after the last position", () => {
    const position = positionBetween("i", null);

    expect(position > "i").toBe(true);
  });

  it("prepends before the first position", () => {
    const position = positionBetween(null, "i");

    expect(position < "i").toBe(true);
  });

  it("handles adjacent digits and grows the key", () => {
    expect(positionBetween("a", "a1")).toBe("a0");
    expect(positionBetween("a", "a01")).toBe("a00");
  });

  it("throws when there is no lexicographic room", () => {
    expect(() => positionBetween("a", "a0")).toThrow(PositionExhaustedError);
    expect(() => positionBetween(null, "0")).toThrow(PositionExhaustedError);
  });

  it("rejects inverted and invalid bounds", () => {
    expect(() => positionBetween("b", "a")).toThrow(RangeError);
    expect(() => positionBetween("A", null)).toThrow(TypeError);
    expect(() => positionBetween("", null)).toThrow(TypeError);
  });

  it("keeps inserting between the same bounds in sorted order", () => {
    const positions = ["a", "b"];
    let lower = "a";
    const upper = "b";

    for (let index = 0; index < 100; index += 1) {
      const next = positionBetween(lower, upper);
      positions.splice(positions.indexOf(upper), 0, next);
      lower = next;
    }

    const sorted = [...positions].sort();

    expect(positions).toEqual(sorted);
    expect(new Set(positions).size).toBe(positions.length);
  });

  it("supports many sequential appends without duplicates", () => {
    const positions = [INITIAL_POSITION];

    for (let index = 0; index < 500; index += 1) {
      const next = positionBetween(positions[positions.length - 1] ?? null, null);
      positions.push(next);
    }

    expect(new Set(positions).size).toBe(positions.length);
    expect([...positions].sort()).toEqual(positions);
  });
});

describe("rebalancedPosition", () => {
  it("returns sorted fixed-width positions", () => {
    const positions = Array.from({ length: 20 }, (_, index) => rebalancedPosition(index));

    expect(positions.every((position) => position.length === 12)).toBe(true);
    expect([...positions].sort()).toEqual(positions);
  });

  it("leaves room for inserts between rebalanced neighbours", () => {
    const first = rebalancedPosition(0);
    const second = rebalancedPosition(1);
    const between = positionBetween(first, second);

    expect(between > first).toBe(true);
    expect(between < second).toBe(true);
  });

  it("rejects invalid indexes", () => {
    expect(() => rebalancedPosition(-1)).toThrow(RangeError);
    expect(() => rebalancedPosition(1.5)).toThrow(RangeError);
  });
});
