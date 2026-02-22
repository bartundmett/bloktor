import { describe, expect, it } from "vitest";

import { StoryblokManagementApiClient } from "../src/api/client.js";

describe("StoryblokManagementApiClient pagination", () => {
  it("stops story pagination after a partial first page", async () => {
    let storyRequests = 0;

    const fetchImpl: typeof fetch = async (input) => {
      const url = toUrl(input);

      if (url.pathname === "/v1/spaces/1/stories") {
        storyRequests += 1;

        const page = Number(url.searchParams.get("page"));
        if (page !== 1) {
          throw new Error(`Unexpected extra stories page request: page=${page}`);
        }

        return jsonResponse({
          stories: Array.from({ length: 17 }, (_, index) => ({
            id: index + 1,
            name: `Story ${index + 1}`,
            slug: `story-${index + 1}`,
          })),
        });
      }

      throw new Error(`Unhandled request: ${url.pathname}${url.search}`);
    };

    const client = new StoryblokManagementApiClient({
      token: "token",
      fetchImpl,
      rateLimitMs: 0,
    });

    const stories = await client.getStories(1);

    expect(stories).toHaveLength(17);
    expect(storyRequests).toBe(1);
  });

  it("iterates story pagination across multiple pages until a partial page is reached", async () => {
    let storyRequests = 0;

    const fetchImpl: typeof fetch = async (input) => {
      const url = toUrl(input);

      if (url.pathname === "/v1/spaces/1/stories") {
        storyRequests += 1;
        const page = Number(url.searchParams.get("page"));

        if (page === 1) {
          return jsonResponse({
            stories: Array.from({ length: 100 }, (_, index) => ({
              id: index + 1,
              name: `Story ${index + 1}`,
              slug: `story-${index + 1}`,
            })),
          });
        }

        if (page === 2) {
          return jsonResponse({
            stories: Array.from({ length: 100 }, (_, index) => ({
              id: 100 + index + 1,
              name: `Story ${100 + index + 1}`,
              slug: `story-${100 + index + 1}`,
            })),
          });
        }

        if (page === 3) {
          return jsonResponse({
            stories: Array.from({ length: 8 }, (_, index) => ({
              id: 200 + index + 1,
              name: `Story ${200 + index + 1}`,
              slug: `story-${200 + index + 1}`,
            })),
          });
        }

        throw new Error(`Unexpected extra stories page request: page=${page}`);
      }

      throw new Error(`Unhandled request: ${url.pathname}${url.search}`);
    };

    const client = new StoryblokManagementApiClient({
      token: "token",
      fetchImpl,
      rateLimitMs: 0,
    });

    const stories = await client.getStories(1);

    expect(stories).toHaveLength(208);
    expect(storyRequests).toBe(3);
    expect(stories[0]?.id).toBe(1);
    expect(stories[207]?.id).toBe(208);
  });

  it("returns empty stories when first page is empty", async () => {
    let storyRequests = 0;

    const fetchImpl: typeof fetch = async (input) => {
      const url = toUrl(input);

      if (url.pathname === "/v1/spaces/1/stories") {
        storyRequests += 1;
        const page = Number(url.searchParams.get("page"));

        if (page !== 1) {
          throw new Error(`Unexpected extra stories page request: page=${page}`);
        }

        return jsonResponse({ stories: [] });
      }

      throw new Error(`Unhandled request: ${url.pathname}${url.search}`);
    };

    const client = new StoryblokManagementApiClient({
      token: "token",
      fetchImpl,
      rateLimitMs: 0,
    });

    const stories = await client.getStories(1);

    expect(stories).toEqual([]);
    expect(storyRequests).toBe(1);
  });

  it("stops story pagination when response total indicates a full final page", async () => {
    let storyRequests = 0;

    const fetchImpl: typeof fetch = async (input) => {
      const url = toUrl(input);
      const method = "GET";

      if (method === "GET" && url.pathname === "/v1/spaces/1/stories") {
        storyRequests += 1;

        const page = Number(url.searchParams.get("page"));
        if (page !== 1) {
          throw new Error(`Unexpected extra stories page request: page=${page}`);
        }

        return jsonResponse({
          total: 100,
          stories: Array.from({ length: 100 }, (_, index) => ({
            id: index + 1,
            name: `Story ${index + 1}`,
            slug: `story-${index + 1}`,
          })),
        });
      }

      throw new Error(`Unhandled request: ${url.pathname}${url.search}`);
    };

    const client = new StoryblokManagementApiClient({
      token: "token",
      fetchImpl,
      rateLimitMs: 0,
    });

    const stories = await client.getStories(1);

    expect(stories).toHaveLength(100);
    expect(storyRequests).toBe(1);
  });

  it("stops datasource entry pagination when response total indicates a full final page", async () => {
    let entryRequests = 0;

    const fetchImpl: typeof fetch = async (input, init) => {
      const url = toUrl(input);
      const method = (init?.method ?? "GET").toUpperCase();

      if (method === "GET" && url.pathname === "/v1/spaces/1/datasources") {
        return jsonResponse({
          datasources: [{ id: 7, name: "Labels", slug: "labels" }],
        });
      }

      if (method === "GET" && url.pathname === "/v1/spaces/1/datasource_entries") {
        entryRequests += 1;

        const page = Number(url.searchParams.get("page"));
        if (page !== 1) {
          throw new Error(`Unexpected extra datasource_entries page request: page=${page}`);
        }

        return jsonResponse({
          total: 100,
          datasource_entries: Array.from({ length: 100 }, (_, index) => ({
            id: index + 1,
            name: `Entry ${index + 1}`,
            value: `entry-${index + 1}`,
          })),
        });
      }

      throw new Error(`Unhandled request: ${method} ${url.pathname}${url.search}`);
    };

    const client = new StoryblokManagementApiClient({
      token: "token",
      fetchImpl,
      rateLimitMs: 0,
    });

    const datasources = await client.getDatasources(1);

    expect(datasources).toHaveLength(1);
    expect(datasources[0]?.entries).toHaveLength(100);
    expect(entryRequests).toBe(1);
  });

  it("stops datasource entry pagination after a partial first page", async () => {
    let entryRequests = 0;

    const fetchImpl: typeof fetch = async (input, init) => {
      const url = toUrl(input);
      const method = (init?.method ?? "GET").toUpperCase();

      if (method === "GET" && url.pathname === "/v1/spaces/1/datasources") {
        return jsonResponse({
          datasources: [{ id: 7, name: "Labels", slug: "labels" }],
        });
      }

      if (method === "GET" && url.pathname === "/v1/spaces/1/datasource_entries") {
        entryRequests += 1;
        const page = Number(url.searchParams.get("page"));

        if (page !== 1) {
          throw new Error(`Unexpected extra datasource_entries page request: page=${page}`);
        }

        return jsonResponse({
          datasource_entries: Array.from({ length: 9 }, (_, index) => ({
            id: index + 1,
            name: `Entry ${index + 1}`,
            value: `entry-${index + 1}`,
          })),
        });
      }

      throw new Error(`Unhandled request: ${method} ${url.pathname}${url.search}`);
    };

    const client = new StoryblokManagementApiClient({
      token: "token",
      fetchImpl,
      rateLimitMs: 0,
    });

    const datasources = await client.getDatasources(1);

    expect(datasources).toHaveLength(1);
    expect(datasources[0]?.entries).toHaveLength(9);
    expect(entryRequests).toBe(1);
  });

  it("iterates datasource entry pagination across multiple pages", async () => {
    let entryRequests = 0;

    const fetchImpl: typeof fetch = async (input, init) => {
      const url = toUrl(input);
      const method = (init?.method ?? "GET").toUpperCase();

      if (method === "GET" && url.pathname === "/v1/spaces/1/datasources") {
        return jsonResponse({
          datasources: [{ id: 7, name: "Labels", slug: "labels" }],
        });
      }

      if (method === "GET" && url.pathname === "/v1/spaces/1/datasource_entries") {
        entryRequests += 1;
        const page = Number(url.searchParams.get("page"));

        if (page === 1) {
          return jsonResponse({
            datasource_entries: Array.from({ length: 100 }, (_, index) => ({
              id: index + 1,
              name: `Entry ${index + 1}`,
              value: `entry-${index + 1}`,
            })),
          });
        }

        if (page === 2) {
          return jsonResponse({
            datasource_entries: Array.from({ length: 6 }, (_, index) => ({
              id: 100 + index + 1,
              name: `Entry ${100 + index + 1}`,
              value: `entry-${100 + index + 1}`,
            })),
          });
        }

        throw new Error(`Unexpected extra datasource_entries page request: page=${page}`);
      }

      throw new Error(`Unhandled request: ${method} ${url.pathname}${url.search}`);
    };

    const client = new StoryblokManagementApiClient({
      token: "token",
      fetchImpl,
      rateLimitMs: 0,
    });

    const datasources = await client.getDatasources(1);
    const entries = datasources[0]?.entries ?? [];

    expect(entries).toHaveLength(106);
    expect(entryRequests).toBe(2);
    expect(entries[0]?.id).toBe(1);
    expect(entries[105]?.id).toBe(106);
  });

  it("returns empty datasource entries when first page is empty", async () => {
    let entryRequests = 0;

    const fetchImpl: typeof fetch = async (input, init) => {
      const url = toUrl(input);
      const method = (init?.method ?? "GET").toUpperCase();

      if (method === "GET" && url.pathname === "/v1/spaces/1/datasources") {
        return jsonResponse({
          datasources: [{ id: 7, name: "Labels", slug: "labels" }],
        });
      }

      if (method === "GET" && url.pathname === "/v1/spaces/1/datasource_entries") {
        entryRequests += 1;
        const page = Number(url.searchParams.get("page"));

        if (page !== 1) {
          throw new Error(`Unexpected extra datasource_entries page request: page=${page}`);
        }

        return jsonResponse({
          datasource_entries: [],
        });
      }

      throw new Error(`Unhandled request: ${method} ${url.pathname}${url.search}`);
    };

    const client = new StoryblokManagementApiClient({
      token: "token",
      fetchImpl,
      rateLimitMs: 0,
    });

    const datasources = await client.getDatasources(1);

    expect(datasources).toHaveLength(1);
    expect(datasources[0]?.entries).toEqual([]);
    expect(entryRequests).toBe(1);
  });
});

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json",
    },
  });
}

function toUrl(input: RequestInfo | URL): URL {
  if (typeof input === "string") {
    return new URL(input);
  }

  if (input instanceof URL) {
    return input;
  }

  return new URL(input.url);
}
