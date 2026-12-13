import { describe, expect, it } from "vitest";

import {
  calendarDateLabel,
  calendarGrid,
  currentMonth,
  isCalendarMonth,
  monthLabel,
  monthRange,
  parseCalendarMonth,
  shiftMonth,
} from "@/lib/views/calendar";

describe("calendar utilities", () => {
  it("derives the current month in the app timezone", () => {
    expect(currentMonth(new Date("2026-12-13T08:00:00.000Z"))).toBe("2026-12");
    expect(currentMonth(new Date("2026-12-31T18:00:00.000Z"))).toBe("2027-01");
  });

  it("validates and shifts months across year boundaries", () => {
    expect(isCalendarMonth("2026-12")).toBe(true);
    expect(isCalendarMonth("2026-13")).toBe(false);
    expect(isCalendarMonth("not-a-month")).toBe(false);
    expect(parseCalendarMonth("2026-12")).toBe("2026-12");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-12", 0)).toBe("2026-12");
  });

  it("returns inclusive month ranges and honours leap years", () => {
    expect(monthRange("2026-02")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(monthRange("2024-02")).toEqual({ from: "2024-02-01", to: "2024-02-29" });
    expect(monthRange("2026-12")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
  });

  it("builds a Monday-first calendar grid", () => {
    const grid = calendarGrid("2026-12");

    expect(grid.leadingBlanks).toBe(1);
    expect(grid.days).toHaveLength(31);
    expect(grid.days[0]).toEqual({ date: "2026-12-01", day: 1 });
    expect(grid.days[30]).toEqual({ date: "2026-12-31", day: 31 });
  });

  it("formats month and full-date labels in a locale", () => {
    expect(monthLabel("2026-12", "id")).toMatch(/Desember 2026/);
    expect(calendarDateLabel("2026-12-10", "id")).toMatch(/10 Desember 2026/);
  });
});
