import { APP_TIME_ZONE } from "@/i18n/routing";

const MONTH_PATTERN = /^(\d{4})-(\d{2})$/;

export interface CalendarCell {
  date: string;
  day: number;
}

export interface CalendarGrid {
  month: string;
  leadingBlanks: number;
  days: CalendarCell[];
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, "0");
}

export function isCalendarMonth(value: string | null): value is string {
  if (value === null) {
    return false;
  }

  const match = MONTH_PATTERN.exec(value);

  if (!match) {
    return false;
  }

  const month = Number(match[2]);

  return month >= 1 && month <= 12;
}

export function currentMonth(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const value = (type: string): string => parts.find((part) => part.type === type)?.value ?? "01";

  return `${value("year")}-${value("month")}`;
}

export function parseCalendarMonth(value: string | null): string {
  return isCalendarMonth(value) ? value : currentMonth();
}

export function shiftMonth(month: string, delta: number): string {
  const match = MONTH_PATTERN.exec(month);

  if (!match) {
    return currentMonth();
  }

  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1 + delta, 1, 0, 0, 0));

  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}`;
}

export function monthRange(month: string): { from: string; to: string } {
  const match = MONTH_PATTERN.exec(month);

  if (!match) {
    return monthRange(currentMonth());
  }

  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();

  return {
    from: `${month}-01`,
    to: `${month}-${pad(daysInMonth)}`,
  };
}

export function calendarGrid(month: string): CalendarGrid {
  const match = MONTH_PATTERN.exec(month);

  if (!match) {
    return calendarGrid(currentMonth());
  }

  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const first = new Date(Date.UTC(year, monthIndex, 1));
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const leadingBlanks = (first.getUTCDay() + 6) % 7;
  const days = Array.from({ length: daysInMonth }, (_, index) => {
    const day = index + 1;

    return { date: `${month}-${pad(day)}`, day };
  });

  return { month, leadingBlanks, days };
}

export function calendarDateLabel(date: string, locale: string): string {
  const parsed = new Date(`${date}T00:00:00.000Z`);

  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    dateStyle: "full",
  }).format(parsed);
}

export function monthLabel(month: string, locale: string): string {
  const parsed = new Date(`${month}-01T00:00:00.000Z`);

  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(parsed);
}
