export interface LocalDateParts {
  year: number;
  month: number;
  day: number;
}

function safeTimeZone(timeZone: string): string {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date());

    return timeZone;
  } catch {
    return "UTC";
  }
}

export function localDateParts(date: Date, timeZone: string): LocalDateParts {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTimeZone(timeZone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = (type: string): number =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);

  return { year: value("year"), month: value("month"), day: value("day") };
}

function timeZoneOffsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: safeTimeZone(timeZone),
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const value = (type: string): number =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  const asUtc = Date.UTC(
    value("year"),
    value("month") - 1,
    value("day"),
    value("hour"),
    value("minute"),
    value("second"),
  );

  return asUtc - date.getTime();
}

export function zonedMidnight(parts: LocalDateParts, timeZone: string): Date {
  const guess = Date.UTC(parts.year, parts.month - 1, parts.day, 0, 0, 0);
  const first = new Date(guess - timeZoneOffsetMs(new Date(guess), timeZone));
  const second = new Date(guess - timeZoneOffsetMs(first, timeZone));

  return Math.abs(second.getTime() - first.getTime()) < 1_000 ? first : second;
}

export function startOfLocalDay(date: Date, timeZone: string): Date {
  return zonedMidnight(localDateParts(date, timeZone), timeZone);
}

export function addLocalDays(date: Date, days: number, timeZone: string): Date {
  const parts = localDateParts(date, timeZone);
  const next = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));

  return zonedMidnight(
    {
      year: next.getUTCFullYear(),
      month: next.getUTCMonth() + 1,
      day: next.getUTCDate(),
    },
    timeZone,
  );
}
