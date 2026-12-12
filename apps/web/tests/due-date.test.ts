import { describe, expect, it } from "vitest";

import {
  dateInputValue,
  dueDateStatus,
  endOfDayIso,
} from "@/components/workspace/card-details/due-date-picker";

describe("due date helpers", () => {
  const now = Date.parse("2026-06-01T12:00:00.000Z");

  it("classifies overdue, due soon, and normal dates", () => {
    expect(dueDateStatus("2026-06-01T11:59:59.000Z", now)).toBe("overdue");
    expect(dueDateStatus("2026-06-02T11:59:59.000Z", now)).toBe("soon");
    expect(dueDateStatus("2026-06-10T12:00:00.000Z", now)).toBe("normal");
    expect(dueDateStatus(null, now)).toBeNull();
    expect(dueDateStatus("not-a-date", now)).toBeNull();
  });

  it("stores the selected day at the end of the Jakarta day", () => {
    expect(endOfDayIso("2026-12-31")).toBe("2026-12-31T16:59:59.999Z");
    expect(endOfDayIso("")).toBeNull();
  });

  it("formats a stored due date back to the Jakarta calendar day", () => {
    expect(dateInputValue("2026-12-31T16:59:59.999Z")).toBe("2026-12-31");
    expect(dateInputValue(null)).toBe("");
  });
});
