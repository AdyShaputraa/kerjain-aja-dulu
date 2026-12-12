interface ScrubbableBreadcrumb {
  data?: Record<string, unknown>;
}

export interface ScrubbableEvent {
  request?: {
    url?: string;
    query_string?: unknown;
    cookies?: unknown;
    headers?: Record<string, string>;
    data?: unknown;
  };
  user?: unknown;
  breadcrumbs?: ScrubbableBreadcrumb[];
}

const urlKeys = ["url", "from", "to"] as const;

export function stripUrlQuery(value: string): string {
  const withoutHash = value.split("#")[0] ?? value;

  return withoutHash.split("?")[0] ?? withoutHash;
}

export function scrubSentryEvent<T extends ScrubbableEvent>(event: T): T {
  if (event.request) {
    delete event.request.cookies;
    delete event.request.headers;
    delete event.request.query_string;
    delete event.request.data;

    if (typeof event.request.url === "string") {
      event.request.url = stripUrlQuery(event.request.url);
    }
  }

  delete event.user;

  for (const breadcrumb of event.breadcrumbs ?? []) {
    const data = breadcrumb.data;

    if (!data) {
      continue;
    }

    for (const key of urlKeys) {
      const value = data[key];

      if (typeof value === "string") {
        data[key] = stripUrlQuery(value);
      }
    }
  }

  return event;
}
