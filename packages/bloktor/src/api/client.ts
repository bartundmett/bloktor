import type {
  BloktorApiClient,
  Component,
  ComponentGroup,
  Datasource,
  DatasourceEntry,
  FixOperation,
  Preset,
  SpaceEnvironment,
  SpaceRole,
  SpaceData,
  StorySummary,
  Workflow,
} from "../core/types.js";
import { redactSecrets } from "../core/redact.js";

const REGION_BASE_URL: Record<string, string> = {
  eu: "https://mapi.storyblok.com/v1",
  us: "https://mapi-us.storyblok.com/v1",
  ca: "https://mapi-ca.storyblok.com/v1",
  ap: "https://mapi-ap.storyblok.com/v1",
};

export interface StoryblokManagementApiClientOptions {
  token: string;
  region?: string;
  baseUrl?: string;
  fetchTimeoutMs?: number;
  rateLimitMs?: number;
  fetchImpl?: typeof fetch;
  retryMaxAttempts?: number;
  retryBaseMs?: number;
  retryMaxMs?: number;
  retryJitterMs?: number;
  sleepImpl?: (ms: number) => Promise<void>;
  randomImpl?: () => number;
}

export class FixOperationApplyError extends Error {
  readonly failedOperationIndex: number;
  readonly totalOperations: number;
  readonly appliedOperationCount: number;
  readonly failedOperation: FixOperation;

  constructor(input: {
    failedOperationIndex: number;
    totalOperations: number;
    appliedOperationCount: number;
    failedOperation: FixOperation;
    causeMessage: string;
  }) {
    super(
      `Fix apply failed at operation ${input.failedOperationIndex + 1}/${input.totalOperations} (${input.failedOperation.type}) after applying ${input.appliedOperationCount} operation(s): ${input.causeMessage}`,
    );
    this.name = "FixOperationApplyError";
    this.failedOperationIndex = input.failedOperationIndex;
    this.totalOperations = input.totalOperations;
    this.appliedOperationCount = input.appliedOperationCount;
    this.failedOperation = input.failedOperation;
  }
}

export class StoryblokManagementApiClient implements BloktorApiClient {
  private readonly token: string;
  private readonly region: keyof typeof REGION_BASE_URL;
  private readonly baseUrl: string;
  private readonly fetchTimeoutMs: number;
  private readonly minIntervalMs: number;
  private readonly fetchImpl: typeof fetch;
  private readonly retryMaxAttempts: number;
  private readonly retryBaseMs: number;
  private readonly retryMaxMs: number;
  private readonly retryJitterMs: number;
  private readonly sleepImpl: (ms: number) => Promise<void>;
  private readonly randomImpl: () => number;

  private lastRequestAt = 0;
  private queue: Promise<void> = Promise.resolve();
  private cache = new Map<string, Promise<unknown>>();

  constructor(options: StoryblokManagementApiClientOptions) {
    this.token = options.token;
    this.region = normalizeRegion(options.region ?? "eu");
    this.baseUrl = resolveBaseUrl(
      options.baseUrl ?? process.env.STORYBLOK_MAPI_BASE_URL,
      this.region,
    );
    this.fetchTimeoutMs = normalizeNonNegative(options.fetchTimeoutMs, 15_000);
    this.minIntervalMs = options.rateLimitMs ?? 120;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.retryMaxAttempts = normalizeRetryAttempts(options.retryMaxAttempts);
    this.retryBaseMs = normalizeNonNegative(options.retryBaseMs, 200);
    this.retryMaxMs = Math.max(this.retryBaseMs, normalizeNonNegative(options.retryMaxMs, 2000));
    this.retryJitterMs = normalizeNonNegative(options.retryJitterMs, 100);
    this.sleepImpl = options.sleepImpl ?? sleep;
    this.randomImpl = options.randomImpl ?? Math.random;

    if (!this.token) {
      throw new Error("A Storyblok management token is required.");
    }
  }

  async getSpace(spaceId: number): Promise<SpaceData> {
    return this.cached(`space:${spaceId}`, async () => {
      const response = await this.get<Record<string, unknown>>(`/spaces/${spaceId}`);
      const rawSpace = (response.space as Record<string, unknown> | undefined) ?? response;

      return normalizeSpace(rawSpace, this.region);
    });
  }

  async getComponents(spaceId: number): Promise<Component[]> {
    return this.cached(`components:${spaceId}`, async () => {
      const response = await this.get<{ components?: unknown[] }>(`/spaces/${spaceId}/components`);
      const components = response.components ?? [];

      return components.map((component) => normalizeComponent(component));
    });
  }

  async getComponentGroups(spaceId: number): Promise<ComponentGroup[]> {
    return this.cached(`componentGroups:${spaceId}`, async () => {
      const response = await this.get<{ component_groups?: unknown[] }>(
        `/spaces/${spaceId}/component_groups`,
      );

      return (response.component_groups ?? []).map((group) => normalizeComponentGroup(group));
    });
  }

  async getDatasources(spaceId: number): Promise<Datasource[]> {
    return this.cached(`datasources:${spaceId}`, async () => {
      const response = await this.get<{ datasources?: unknown[] }>(
        `/spaces/${spaceId}/datasources`,
      );
      const datasources = (response.datasources ?? []).map((datasource) =>
        normalizeDatasource(datasource),
      );

      const withEntries = await Promise.all(
        datasources.map(async (datasource) => {
          const entries = await this.getDatasourceEntries(spaceId, datasource.id);

          return {
            ...datasource,
            entries,
          };
        }),
      );

      return withEntries;
    });
  }

  async getSpaceRoles(spaceId: number): Promise<SpaceRole[]> {
    return this.cached(`spaceRoles:${spaceId}`, async () => {
      const response = await this.get<{ space_roles?: unknown[] }>(
        `/spaces/${spaceId}/space_roles`,
      );

      return (response.space_roles ?? []).map((role) => normalizeSpaceRole(role));
    });
  }

  async getWorkflows(spaceId: number): Promise<Workflow[]> {
    return this.cached(`workflows:${spaceId}`, async () => {
      const response = await this.get<{ workflows?: unknown[] }>(`/spaces/${spaceId}/workflows`);

      return (response.workflows ?? []).map((workflow) => normalizeWorkflow(workflow));
    });
  }

  async getPresets(spaceId: number): Promise<Preset[]> {
    return this.cached(`presets:${spaceId}`, async () => {
      const response = await this.get<{ presets?: unknown[] }>(`/spaces/${spaceId}/presets`);

      return (response.presets ?? []).map((preset) => normalizePreset(preset));
    });
  }

  async getStories(spaceId: number): Promise<StorySummary[]> {
    return this.cached(`stories:${spaceId}`, async () => {
      const stories: StorySummary[] = [];
      const perPage = 100;
      let page = 1;

      while (true) {
        const response = await this.get<{ stories?: unknown[]; total?: unknown }>(
          `/spaces/${spaceId}/stories`,
          {
            page,
            per_page: perPage,
          },
        );

        const batch = (response.stories ?? []).map((story) => normalizeStory(story));
        stories.push(...batch);
        const total = toOptionalNumber(response.total);

        if (batch.length === 0 || batch.length < perPage) {
          break;
        }

        if (typeof total === "number" && page * perPage >= total) {
          break;
        }

        page += 1;
      }

      return stories;
    });
  }

  async applyFixOperations(spaceId: number, operations: FixOperation[]): Promise<void> {
    if (operations.length === 0) {
      return;
    }

    const components = await this.getComponents(spaceId);
    const componentByName = new Map(components.map((component) => [component.name, component]));

    const componentGroups = await this.getComponentGroups(spaceId);
    const componentGroupByName = new Map(componentGroups.map((group) => [group.name, group]));

    const datasources = await this.getDatasources(spaceId);
    const datasourceByKey = new Map<string, Datasource>();
    for (const datasource of datasources) {
      datasourceByKey.set(datasource.name, datasource);
      datasourceByKey.set(datasource.slug, datasource);
      datasourceByKey.set(datasource.name.toLowerCase(), datasource);
      datasourceByKey.set(datasource.slug.toLowerCase(), datasource);
    }

    const appliedOperations: FixOperation[] = [];

    for (const [index, operation] of operations.entries()) {
      try {
        switch (operation.type) {
          case "add-field": {
            const component = expectComponent(operation.component, componentByName);
            if (component.schema[operation.field]) {
              throw new Error(
                `Cannot add field "${operation.component}.${operation.field}": field already exists.`,
              );
            }

            const nextPos = maxFieldPos(component.schema) + 1;
            const fieldConfig = {
              ...operation.fieldConfig,
              type: operation.fieldConfig.type ?? "text",
              pos: operation.fieldConfig.pos ?? nextPos,
            };

            const nextSchema = {
              ...component.schema,
              [operation.field]: fieldConfig,
            };

            await this.updateComponent(spaceId, component.id, {
              name: component.name,
              schema: nextSchema,
            });

            component.schema = nextSchema;
            break;
          }

          case "remove-field": {
            const component = expectComponent(operation.component, componentByName);
            if (!component.schema[operation.field]) {
              throw new Error(
                `Cannot remove field "${operation.component}.${operation.field}": field does not exist.`,
              );
            }

            const nextSchema = { ...component.schema };
            delete nextSchema[operation.field];

            await this.updateComponent(spaceId, component.id, {
              name: component.name,
              schema: nextSchema,
            });

            component.schema = nextSchema;
            break;
          }

          case "update-field": {
            const component = expectComponent(operation.component, componentByName);
            const currentField = component.schema[operation.field];
            if (!currentField) {
              throw new Error(
                `Cannot update field "${operation.component}.${operation.field}": field does not exist.`,
              );
            }

            const nextSchema = {
              ...component.schema,
              [operation.field]: {
                ...currentField,
                ...operation.changes,
              },
            };

            await this.updateComponent(spaceId, component.id, {
              name: component.name,
              schema: nextSchema,
            });

            component.schema = nextSchema;
            break;
          }

          case "update-component": {
            const component = expectComponent(operation.component, componentByName);

            const payload: Record<string, unknown> = {
              name: component.name,
            };

            if (operation.changes.display_name !== undefined) {
              payload.display_name = operation.changes.display_name;
              component.display_name = operation.changes.display_name;
            }

            if (operation.changes.is_root !== undefined) {
              payload.is_root = operation.changes.is_root;
              component.is_root = operation.changes.is_root;
            }

            if (operation.changes.is_nestable !== undefined) {
              payload.is_nestable = operation.changes.is_nestable;
              component.is_nestable = operation.changes.is_nestable;
            }

            if (operation.changes.schema !== undefined) {
              payload.schema = operation.changes.schema;
              component.schema = operation.changes.schema;
            }

            await this.updateComponent(spaceId, component.id, payload);
            break;
          }

          case "delete-component": {
            const component = expectComponent(operation.component, componentByName);
            await this.delete(`/spaces/${spaceId}/components/${component.id}`);
            componentByName.delete(operation.component);
            break;
          }

          case "create-group": {
            const existing = componentGroupByName.get(operation.name);
            if (existing) {
              break;
            }

            const createdGroup = await this.createComponentGroup(spaceId, operation.name);
            componentGroupByName.set(createdGroup.name, createdGroup);
            break;
          }

          case "delete-group": {
            const group = componentGroupByName.get(operation.group);
            if (!group) {
              throw new Error(
                `Cannot delete group "${operation.group}": component group not found.`,
              );
            }

            const groupId = group.id;
            if (groupId === undefined) {
              throw new Error(
                `Cannot delete group "${operation.group}": component group id missing from API response.`,
              );
            }

            await this.delete(`/spaces/${spaceId}/component_groups/${groupId}`);
            componentGroupByName.delete(operation.group);
            break;
          }

          case "assign-group": {
            const component = expectComponent(operation.component, componentByName);
            const group = componentGroupByName.get(operation.group);
            if (!group) {
              throw new Error(
                `Cannot assign group "${operation.group}": component group not found.`,
              );
            }

            const componentGroupId = group.id;
            if (componentGroupId === undefined) {
              throw new Error(
                `Cannot assign group "${operation.group}": component group id missing from API response.`,
              );
            }

            await this.updateComponent(spaceId, component.id, {
              name: component.name,
              component_group_id: componentGroupId,
            });

            component.component_group_name = group.name;
            component.component_group_uuid = group.uuid;
            break;
          }

          case "update-datasource": {
            const datasource =
              datasourceByKey.get(operation.datasource) ??
              datasourceByKey.get(operation.datasource.toLowerCase());
            if (!datasource) {
              throw new Error(
                `Cannot update datasource "${operation.datasource}": datasource not found.`,
              );
            }

            await this.put(`/spaces/${spaceId}/datasources/${datasource.id}`, {
              datasource: {
                ...operation.changes,
              },
            });
            break;
          }

          case "custom":
            throw new Error(
              `Cannot apply custom fix operation "${operation.handler}" directly with StoryblokManagementApiClient.`,
            );

          default:
            throw new Error(
              `Unsupported fix operation type: ${(operation as { type: string }).type}`,
            );
        }
      } catch (error) {
        this.invalidateSpaceCaches(spaceId);
        throw new FixOperationApplyError({
          failedOperationIndex: index,
          totalOperations: operations.length,
          appliedOperationCount: appliedOperations.length,
          failedOperation: operation,
          causeMessage: this.redact(error instanceof Error ? error.message : String(error)),
        });
      }

      appliedOperations.push(operation);
    }

    this.invalidateSpaceCaches(spaceId);
  }

  private async get<T>(path: string, query?: Record<string, string | number>): Promise<T> {
    return this.request<T>("GET", path, { query });
  }

  private async put<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>("PUT", path, { body });
  }

  private async post<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>("POST", path, { body });
  }

  private async delete<T>(path: string): Promise<T> {
    return this.request<T>("DELETE", path);
  }

  private async request<T>(
    method: "GET" | "PUT" | "POST" | "DELETE",
    path: string,
    options?: {
      query?: Record<string, string | number>;
      body?: unknown;
    },
  ): Promise<T> {
    const url = new URL(`${this.baseUrl}${path}`);

    for (const [key, value] of Object.entries(options?.query ?? {})) {
      url.searchParams.set(key, String(value));
    }

    const headers: Record<string, string> = {
      Authorization: this.token,
      Accept: "application/json",
    };

    let body: string | undefined;
    if (options?.body !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(options.body);
    }

    return this.enqueue(async () => {
      for (let attempt = 1; attempt <= this.retryMaxAttempts; attempt += 1) {
        let response: Response;
        try {
          response = await this.fetchWithTimeout(url, {
            method,
            headers,
            body,
          });
        } catch (error) {
          if (attempt < this.retryMaxAttempts) {
            await this.waitForRetryDelay(attempt);
            continue;
          }

          const message = this.redact(error instanceof Error ? error.message : String(error));
          throw new Error(
            `Storyblok API request failed after ${attempt} attempt${attempt === 1 ? "" : "s"} for ${url.pathname}: ${message}`,
          );
        }

        if (!response.ok) {
          if (isRetryableStatusCode(response.status) && attempt < this.retryMaxAttempts) {
            await this.waitForRetryDelay(attempt, response.headers.get("Retry-After"));
            continue;
          }

          const responseBody = this.redact(await response.text());
          throw new Error(
            `Storyblok API request failed (${response.status} ${response.statusText}) for ${url.pathname} after ${attempt} attempt${attempt === 1 ? "" : "s"}: ${responseBody}`,
          );
        }

        if (response.status === 204) {
          return undefined as T;
        }

        const text = await response.text();
        if (!text.trim()) {
          return undefined as T;
        }

        try {
          return JSON.parse(text) as T;
        } catch {
          throw new Error(
            `Storyblok API response was not valid JSON (${response.status} ${response.statusText}) for ${url.pathname} after ${attempt} attempt${attempt === 1 ? "" : "s"}: ${this.describeInvalidJsonResponse(text, response)}`,
          );
        }
      }

      throw new Error(
        `Storyblok API request failed for ${url.pathname} after ${this.retryMaxAttempts} attempts.`,
      );
    });
  }

  private async getDatasourceEntries(
    spaceId: number,
    datasourceId: number,
  ): Promise<DatasourceEntry[]> {
    const entries: DatasourceEntry[] = [];
    const perPage = 100;
    let page = 1;

    while (true) {
      const response = await this.get<{ datasource_entries?: unknown[]; total?: unknown }>(
        `/spaces/${spaceId}/datasource_entries`,
        {
          datasource_id: datasourceId,
          page,
          per_page: perPage,
        },
      );

      const batch = (response.datasource_entries ?? []).map((entry) =>
        normalizeDatasourceEntry(entry),
      );
      entries.push(...batch);
      const total = toOptionalNumber(response.total);

      if (batch.length === 0 || batch.length < perPage) {
        break;
      }

      if (typeof total === "number" && page * perPage >= total) {
        break;
      }

      page += 1;
    }

    return entries;
  }

  private async enqueue<T>(task: () => Promise<T>): Promise<T> {
    const scheduled = this.queue.then(async () => {
      const wait = this.minIntervalMs - (Date.now() - this.lastRequestAt);
      if (wait > 0) {
        await sleep(wait);
      }

      this.lastRequestAt = Date.now();
    });

    const result = scheduled.then(task);
    this.queue = result.then(
      () => undefined,
      () => undefined,
    );

    return result;
  }

  private async waitForRetryDelay(
    attempt: number,
    retryAfterHeader?: string | null,
  ): Promise<void> {
    const retryAfterDelayMs = parseRetryAfterMs(retryAfterHeader);
    const delayMs = retryAfterDelayMs ?? this.computeExponentialBackoffMs(attempt);
    if (delayMs > 0) {
      await this.sleepImpl(delayMs);
    }
  }

  private computeExponentialBackoffMs(attempt: number): number {
    if (this.retryBaseMs <= 0) {
      return 0;
    }

    const exponent = Math.max(0, attempt - 1);
    const baseDelay = Math.min(this.retryMaxMs, this.retryBaseMs * 2 ** exponent);
    const jitter = this.retryJitterMs > 0 ? this.randomImpl() * this.retryJitterMs : 0;

    return Math.min(this.retryMaxMs, baseDelay + jitter);
  }

  private async cached<T>(key: string, resolver: () => Promise<T>): Promise<T> {
    if (!this.cache.has(key)) {
      this.cache.set(key, resolver());
    }

    return (await this.cache.get(key)) as T;
  }

  private async updateComponent(
    spaceId: number,
    componentId: number,
    component: Record<string, unknown>,
  ): Promise<void> {
    await this.put(`/spaces/${spaceId}/components/${componentId}`, {
      component,
    });
  }

  private async createComponentGroup(spaceId: number, name: string): Promise<ComponentGroup> {
    const response = await this.post<{ component_group?: unknown }>(
      `/spaces/${spaceId}/component_groups/`,
      {
        component_group: {
          name,
        },
      },
    );

    return normalizeComponentGroup(response.component_group ?? { name });
  }

  private invalidateSpaceCaches(spaceId: number): void {
    const prefixes = [
      `space:${spaceId}`,
      `components:${spaceId}`,
      `componentGroups:${spaceId}`,
      `datasources:${spaceId}`,
      `spaceRoles:${spaceId}`,
      `workflows:${spaceId}`,
      `presets:${spaceId}`,
      `stories:${spaceId}`,
    ];

    for (const key of [...this.cache.keys()]) {
      if (prefixes.some((prefix) => key.startsWith(prefix))) {
        this.cache.delete(key);
      }
    }
  }

  private redact(value: string): string {
    return redactSecrets(value, [this.token]);
  }

  private async fetchWithTimeout(url: URL, init: RequestInit): Promise<Response> {
    if (this.fetchTimeoutMs === 0) {
      return this.fetchImpl(url, init);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => {
      controller.abort();
    }, this.fetchTimeoutMs);

    try {
      return await this.fetchImpl(url, {
        ...init,
        signal: controller.signal,
      });
    } catch (error) {
      if (isAbortError(error)) {
        throw new Error(`request timed out after ${this.fetchTimeoutMs}ms`);
      }

      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  private describeInvalidJsonResponse(body: string, response: Response): string {
    const contentType = response.headers.get("Content-Type") ?? "unknown";
    const preview = body.replace(/\s+/g, " ").trim().slice(0, 180);
    const suffix = body.length > preview.length ? "..." : "";
    const sanitizedPreview = this.redact(preview);

    return `Content-Type=${contentType}; body preview="${sanitizedPreview}${suffix}"`;
  }
}

function normalizeSpace(value: unknown, region: string): SpaceData {
  const raw = asObject(value);

  const languageCodes = toArray(raw.language_codes)
    .map((code) => toString(code))
    .filter((code): code is string => Boolean(code));

  const languages = languageCodes.map((code) => ({ code }));
  const environments = normalizeEnvironments(raw.environments);

  return {
    id: toNumber(raw.id, 0),
    name: toString(raw.name) ?? "Unknown Space",
    region: toString(raw.region) ?? region,
    domain: toString(raw.domain),
    environments,
    languages,
    defaultLanguage: toString(raw.default_lang) ?? languageCodes[0] ?? "default",
    hasMultiLanguage: languageCodes.length > 1,
    plan: toString(raw.plan) ?? "unknown",
  };
}

function normalizeComponent(value: unknown): Component {
  const raw = asObject(value);

  return {
    id: toNumber(raw.id, 0),
    name: toString(raw.name) ?? "unknown_component",
    display_name: toString(raw.display_name) ?? "",
    schema: asObject(raw.schema) as Component["schema"],
    is_root: toBoolean(raw.is_root),
    is_nestable: toBoolean(raw.is_nestable),
    component_group_uuid: toNullableString(raw.component_group_uuid),
    component_group_name: toNullableString(raw.component_group_name),
    preset_ids: toArray(raw.preset_ids)
      .map((id) => toNumber(id))
      .filter((id): id is number => typeof id === "number"),
    created_at: toString(raw.created_at) ?? "",
    updated_at: toString(raw.updated_at) ?? "",
  };
}

function normalizeComponentGroup(value: unknown): ComponentGroup {
  const raw = asObject(value);

  return {
    id: toOptionalNumber(raw.id),
    uuid: toString(raw.uuid) ?? toString(raw.id) ?? "",
    name: toString(raw.name) ?? "",
    parent_id: toOptionalNumber(raw.parent_id) ?? null,
    parent_uuid: toNullableString(raw.parent_uuid),
  };
}

function normalizeDatasource(value: unknown): Datasource {
  const raw = asObject(value);

  const entries = toArray(raw.entries).map((entry) => normalizeDatasourceEntry(entry));

  return {
    id: toNumber(raw.id, 0),
    name: toString(raw.name) ?? "",
    slug: toString(raw.slug) ?? "",
    dimensions: toArray(raw.dimensions)
      .map((item) => toString(item))
      .filter((item): item is string => Boolean(item)),
    entries,
  };
}

function normalizeDatasourceEntry(value: unknown): DatasourceEntry {
  const raw = asObject(value);

  return {
    id: toNumber(raw.id, 0),
    name: toString(raw.name) ?? "",
    value: toString(raw.value) ?? "",
    dimension_value: toString(raw.dimension_value),
  };
}

function normalizeWorkflow(value: unknown): Workflow {
  const raw = asObject(value);

  return {
    id: toNumber(raw.id, 0),
    name: toString(raw.name) ?? "",
    content_types: toArray(raw.content_types)
      .map((item) => toString(item))
      .filter((item): item is string => Boolean(item)),
  };
}

function normalizeSpaceRole(value: unknown): SpaceRole {
  const raw = asObject(value);

  return {
    id: toNumber(raw.id, 0),
    name: toString(raw.name) ?? "",
    permissions: asObject(raw.permissions),
  };
}

function normalizePreset(value: unknown): Preset {
  const raw = asObject(value);

  return {
    id: toNumber(raw.id, 0),
    name: toString(raw.name) ?? "",
    component_id: toNumber(raw.component_id, 0),
  };
}

function normalizeStory(value: unknown): StorySummary {
  const raw = asObject(value);

  return {
    id: toNumber(raw.id, 0),
    name: toString(raw.name) ?? "",
    slug: toString(raw.slug) ?? "",
    content_type: toString(raw.content_type),
  };
}

function normalizeEnvironments(value: unknown): SpaceEnvironment[] | undefined {
  const items = toArray(value)
    .map((item) => asObject(item))
    .map((item) => {
      const name = toString(item.name) ?? "";
      const location = toString(item.location) ?? "";

      if (!name && !location) {
        return null;
      }

      return {
        name,
        location,
      };
    })
    .filter((item): item is SpaceEnvironment => item !== null);

  return items.length > 0 ? items : undefined;
}

function asObject(value: unknown): Record<string, unknown> {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }

  return {};
}

function toArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function toString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function toNullableString(value: unknown): string | null {
  if (value === null) {
    return null;
  }

  return toString(value) ?? null;
}

function toNumber(value: unknown, fallback?: number): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  return fallback ?? 0;
}

function toOptionalNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  return undefined;
}

function toBoolean(value: unknown): boolean {
  return value === true || value === "true" || value === 1;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeRetryAttempts(value: number | undefined): number {
  if (value === undefined) {
    return 4;
  }

  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`retryMaxAttempts must be an integer >= 1. Received: ${value}`);
  }

  return value;
}

function normalizeNonNegative(value: number | undefined, fallback: number): number {
  if (value === undefined) {
    return fallback;
  }

  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`Retry delay values must be >= 0. Received: ${value}`);
  }

  return value;
}

function parseRetryAfterMs(value: string | null | undefined): number | null {
  if (!value) {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  const asSeconds = Number(trimmed);
  if (Number.isFinite(asSeconds)) {
    return Math.max(0, Math.round(asSeconds * 1000));
  }

  const asDate = Date.parse(trimmed);
  if (Number.isNaN(asDate)) {
    return null;
  }

  return Math.max(0, asDate - Date.now());
}

function isRetryableStatusCode(status: number): boolean {
  return status === 429 || (status >= 500 && status < 600);
}

function expectComponent(
  componentName: string,
  componentByName: Map<string, Component>,
): Component {
  const component = componentByName.get(componentName);
  if (!component) {
    throw new Error(`Component "${componentName}" not found.`);
  }

  return component;
}

function maxFieldPos(schema: Component["schema"]): number {
  const positions = Object.values(schema)
    .map((field) => (typeof field.pos === "number" ? field.pos : 0))
    .filter((value) => Number.isFinite(value));

  return positions.length === 0 ? 0 : Math.max(...positions);
}

function resolveBaseUrl(
  override: string | undefined,
  region: keyof typeof REGION_BASE_URL,
): string {
  const normalizedOverride = normalizeOptionalUrl(override);
  if (normalizedOverride) {
    return normalizedOverride;
  }

  return REGION_BASE_URL[region];
}

function normalizeRegion(value: string): keyof typeof REGION_BASE_URL {
  const normalized = value.trim().toLowerCase();
  if (normalized in REGION_BASE_URL) {
    return normalized as keyof typeof REGION_BASE_URL;
  }

  const supported = Object.keys(REGION_BASE_URL).join("|");
  throw new Error(`Unsupported Storyblok region "${value}". Use one of: ${supported}.`);
}

function normalizeOptionalUrl(value: string | undefined): string | null {
  if (!value) {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  if (!/^https?:\/\//i.test(trimmed)) {
    throw new Error(
      `Storyblok base URL override must include protocol (http/https). Received: ${value}`,
    );
  }

  return trimmed.replace(/\/+$/, "");
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" && error !== null && "name" in error && error.name === "AbortError"
  );
}
