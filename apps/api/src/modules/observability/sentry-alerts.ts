export interface SentryAlertDefinition {
  name: string;
  [key: string]: unknown;
}

export interface SentryAlertPlan {
  issueAlerts: SentryAlertDefinition[];
  metricAlerts: SentryAlertDefinition[];
}

export interface SentryAlertSummary {
  created: string[];
  updated: string[];
}

export interface SentryAlertApi {
  listIssueAlerts(): Promise<SentryAlertDefinition[]>;
  createIssueAlert(definition: SentryAlertDefinition): Promise<void>;
  updateIssueAlert(id: string, definition: SentryAlertDefinition): Promise<void>;
  listMetricAlerts(): Promise<SentryAlertDefinition[]>;
  createMetricAlert(definition: SentryAlertDefinition): Promise<void>;
  updateMetricAlert(id: string, definition: SentryAlertDefinition): Promise<void>;
}

interface SentryRecord {
  id?: unknown;
  name?: unknown;
}

function idOf(record: SentryRecord): string | null {
  return typeof record.id === "string" || typeof record.id === "number" ? String(record.id) : null;
}

function nameOf(record: SentryRecord): string | null {
  return typeof record.name === "string" ? record.name : null;
}

function assertUniqueNames(definitions: SentryAlertDefinition[]): void {
  const names = new Set<string>();

  for (const definition of definitions) {
    if (names.has(definition.name)) {
      throw new Error(`The Sentry alert plan contains a duplicate name: ${definition.name}`);
    }

    names.add(definition.name);
  }
}

async function applyGroup(
  definitions: SentryAlertDefinition[],
  existing: SentryAlertDefinition[],
  create: (definition: SentryAlertDefinition) => Promise<void>,
  update: (id: string, definition: SentryAlertDefinition) => Promise<void>,
  summary: SentryAlertSummary,
): Promise<void> {
  const byName = new Map<string, string>();

  for (const record of existing) {
    const id = idOf(record as SentryRecord);
    const name = nameOf(record as SentryRecord);

    if (id && name) {
      byName.set(name, id);
    }
  }

  for (const definition of definitions) {
    const id = byName.get(definition.name);

    if (id) {
      await update(id, definition);
      summary.updated.push(definition.name);
    } else {
      await create(definition);
      summary.created.push(definition.name);
    }
  }
}

/**
 * Applies both issue alerts and metric alerts by name. Repeated runs converge:
 * an alert with a known name is updated in place, a new name is created.
 */
export async function applySentryAlertPlan(
  plan: SentryAlertPlan,
  api: SentryAlertApi,
): Promise<SentryAlertSummary> {
  assertUniqueNames([...plan.issueAlerts, ...plan.metricAlerts]);

  const summary: SentryAlertSummary = { created: [], updated: [] };
  const [issueAlerts, metricAlerts] = await Promise.all([
    api.listIssueAlerts(),
    api.listMetricAlerts(),
  ]);

  await applyGroup(
    plan.issueAlerts,
    issueAlerts,
    (definition) => api.createIssueAlert(definition),
    (id, definition) => api.updateIssueAlert(id, definition),
    summary,
  );
  await applyGroup(
    plan.metricAlerts,
    metricAlerts,
    (definition) => api.createMetricAlert(definition),
    (id, definition) => api.updateMetricAlert(id, definition),
    summary,
  );

  return summary;
}

export interface SentryHttpClientOptions {
  token: string;
  organization: string;
  project: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

export type SentryHttpClient = SentryAlertApi;

function asList(body: unknown): SentryAlertDefinition[] {
  if (!Array.isArray(body)) {
    throw new Error("Sentry returned an unexpected alert list.");
  }

  return body as SentryAlertDefinition[];
}

export function createSentryHttpClient(options: SentryHttpClientOptions): SentryHttpClient {
  const baseUrl = (options.baseUrl ?? "https://sentry.io/api/0").replace(/\/+$/, "");
  const fetchImpl = options.fetchImpl ?? fetch;

  async function request(method: string, path: string, body?: unknown): Promise<unknown> {
    const response = await fetchImpl(`${baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${options.token}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

    if (!response.ok) {
      let detail: string;

      try {
        detail = (await response.text()).slice(0, 500);
      } catch {
        detail = "";
      }

      throw new Error(
        `Sentry API ${method} ${path} failed with ${response.status}${
          detail.length > 0 ? `: ${detail}` : ""
        }`,
      );
    }

    if (response.status === 204) {
      return null;
    }

    return response.json();
  }

  const projectPath = `/projects/${encodeURIComponent(options.organization)}/${encodeURIComponent(options.project)}`;
  const organizationPath = `/organizations/${encodeURIComponent(options.organization)}`;

  return {
    async listIssueAlerts() {
      return asList(await request("GET", `${projectPath}/rules/`));
    },
    async createIssueAlert(definition) {
      await request("POST", `${projectPath}/rules/`, definition);
    },
    async updateIssueAlert(id, definition) {
      await request("PUT", `${projectPath}/rules/${encodeURIComponent(id)}/`, definition);
    },
    async listMetricAlerts() {
      return asList(await request("GET", `${organizationPath}/alert-rules/`));
    },
    async createMetricAlert(definition) {
      await request("POST", `${organizationPath}/alert-rules/`, definition);
    },
    async updateMetricAlert(id, definition) {
      await request(
        "PUT",
        `${organizationPath}/alert-rules/${encodeURIComponent(id)}/`,
        definition,
      );
    },
  };
}
