import { describe, expect, it } from "vitest";

import { FixOperationApplyError, StoryblokManagementApiClient } from "../src/api/client.js";
import type { FixOperation } from "../src/core/types.js";

interface RecordedCall {
  method: string;
  pathname: string;
  query: string;
  body?: unknown;
}

describe("StoryblokManagementApiClient.applyFixOperations", () => {
  it("updates component field schema via PUT component", async () => {
    const { fetchImpl, calls } = createFetchHarness();
    const client = new StoryblokManagementApiClient({
      token: "token",
      fetchImpl,
      rateLimitMs: 0,
    });

    const operations: FixOperation[] = [
      {
        type: "update-field",
        component: "article",
        field: "title",
        changes: {
          description: "Updated description",
        },
      },
    ];

    await client.applyFixOperations(1, operations);

    const putCall = calls.find(
      (call) => call.method === "PUT" && call.pathname === "/v1/spaces/1/components/10",
    );

    expect(putCall).toBeDefined();
    const payload = putCall?.body as {
      component: {
        schema: {
          title: { description?: string };
        };
      };
    };

    expect(payload.component.schema.title.description).toBe("Updated description");
  });

  it("creates and assigns a component group", async () => {
    const { fetchImpl, calls } = createFetchHarness();
    const client = new StoryblokManagementApiClient({
      token: "token",
      fetchImpl,
      rateLimitMs: 0,
    });

    const operations: FixOperation[] = [
      {
        type: "create-group",
        name: "Teasers",
      },
      {
        type: "assign-group",
        component: "article",
        group: "Teasers",
      },
    ];

    await client.applyFixOperations(1, operations);

    const postCall = calls.find(
      (call) => call.method === "POST" && call.pathname === "/v1/spaces/1/component_groups/",
    );
    expect(postCall).toBeDefined();

    const assignCall = calls.find(
      (call) => call.method === "PUT" && call.pathname === "/v1/spaces/1/components/10",
    );
    expect(assignCall).toBeDefined();

    const payload = assignCall?.body as {
      component: { component_group_id?: number };
    };

    expect(payload.component.component_group_id).toBe(99);
  });

  it("updates datasource settings via PUT datasource", async () => {
    const { fetchImpl, calls } = createFetchHarness();
    const client = new StoryblokManagementApiClient({
      token: "token",
      fetchImpl,
      rateLimitMs: 0,
    });

    const operations: FixOperation[] = [
      {
        type: "update-datasource",
        datasource: "labels",
        changes: {
          name: "Localized Labels",
          slug: "localized-labels",
        },
      },
    ];

    await client.applyFixOperations(1, operations);

    const putDatasource = calls.find(
      (call) => call.method === "PUT" && call.pathname === "/v1/spaces/1/datasources/5",
    );

    expect(putDatasource).toBeDefined();
    const payload = putDatasource?.body as {
      datasource: { name?: string; slug?: string };
    };

    expect(payload.datasource.name).toBe("Localized Labels");
    expect(payload.datasource.slug).toBe("localized-labels");
  });

  it("deletes components by id", async () => {
    const { fetchImpl, calls } = createFetchHarness();
    const client = new StoryblokManagementApiClient({
      token: "token",
      fetchImpl,
      rateLimitMs: 0,
    });

    const operations: FixOperation[] = [
      {
        type: "delete-component",
        component: "article",
      },
    ];

    await client.applyFixOperations(1, operations);

    const deleteCall = calls.find(
      (call) => call.method === "DELETE" && call.pathname === "/v1/spaces/1/components/10",
    );

    expect(deleteCall).toBeDefined();
  });

  it("deletes component groups by id", async () => {
    const { fetchImpl, calls } = createFetchHarness({
      componentGroups: [
        {
          id: 77,
          name: "Unused",
          uuid: "group-77",
        },
      ],
    });
    const client = new StoryblokManagementApiClient({
      token: "token",
      fetchImpl,
      rateLimitMs: 0,
    });

    const operations: FixOperation[] = [
      {
        type: "delete-group",
        group: "Unused",
      },
    ];

    await client.applyFixOperations(1, operations);

    const deleteCall = calls.find(
      (call) => call.method === "DELETE" && call.pathname === "/v1/spaces/1/component_groups/77",
    );

    expect(deleteCall).toBeDefined();
  });

  it("throws structured partial-apply details when a later operation fails", async () => {
    const { fetchImpl } = createFetchHarness();
    const client = new StoryblokManagementApiClient({
      token: "token",
      fetchImpl,
      rateLimitMs: 0,
    });

    await expect(
      client.applyFixOperations(1, [
        {
          type: "create-group",
          name: "Teasers",
        },
        {
          type: "delete-group",
          group: "Missing",
        },
      ]),
    ).rejects.toMatchObject({
      name: "FixOperationApplyError",
      failedOperationIndex: 1,
      totalOperations: 2,
      appliedOperationCount: 1,
    } satisfies Partial<FixOperationApplyError>);
  });
});

function createFetchHarness(): {
  fetchImpl: typeof fetch;
  calls: RecordedCall[];
};
function createFetchHarness(options?: { componentGroups?: Array<Record<string, unknown>> }): {
  fetchImpl: typeof fetch;
  calls: RecordedCall[];
} {
  const calls: RecordedCall[] = [];

  const fetchImpl: typeof fetch = async (input, init) => {
    const url =
      typeof input === "string"
        ? new URL(input)
        : input instanceof URL
          ? input
          : new URL(input.url);

    const method = (init?.method ?? "GET").toUpperCase();
    const body = parseBody(init?.body);

    calls.push({
      method,
      pathname: url.pathname,
      query: url.search,
      body,
    });

    const key = `${method} ${url.pathname}`;

    if (key === "GET /v1/spaces/1/components") {
      return jsonResponse({
        components: [
          {
            id: 10,
            name: "article",
            display_name: "Article",
            schema: {
              title: {
                type: "text",
                pos: 0,
              },
            },
            is_root: true,
            is_nestable: false,
            component_group_uuid: null,
            component_group_name: null,
            preset_ids: [],
            created_at: "",
            updated_at: "",
          },
        ],
      });
    }

    if (key === "GET /v1/spaces/1/component_groups") {
      return jsonResponse({
        component_groups: options?.componentGroups ?? [],
      });
    }

    if (key === "GET /v1/spaces/1/datasources") {
      return jsonResponse({
        datasources: [
          {
            id: 5,
            name: "Labels",
            slug: "labels",
          },
        ],
      });
    }

    if (key === "GET /v1/spaces/1/datasource_entries") {
      return jsonResponse({
        datasource_entries: [],
      });
    }

    if (key === "POST /v1/spaces/1/component_groups/") {
      return jsonResponse({
        component_group: {
          id: 99,
          name: "Teasers",
          uuid: "group-99",
        },
      });
    }

    if (key === "PUT /v1/spaces/1/components/10") {
      return jsonResponse({ component: body?.component ?? {} });
    }

    if (key === "PUT /v1/spaces/1/datasources/5") {
      return jsonResponse({ datasource: body?.datasource ?? {} });
    }

    if (key === "DELETE /v1/spaces/1/components/10") {
      return jsonResponse({});
    }

    if (key === "DELETE /v1/spaces/1/component_groups/77") {
      return jsonResponse({});
    }

    throw new Error(`Unhandled fetch request: ${key}${url.search}`);
  };

  return {
    fetchImpl,
    calls,
  };
}

function parseBody(body: BodyInit | null | undefined): Record<string, unknown> | undefined {
  if (typeof body !== "string") {
    return undefined;
  }

  return JSON.parse(body) as Record<string, unknown>;
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json",
    },
  });
}
