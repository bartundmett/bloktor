import { describe, expect, it } from "vitest";

import { StoryblokManagementApiClient } from "../src/api/client.js";

describe("StoryblokManagementApiClient retry behavior", () => {
  it("retries 429 responses and honors Retry-After", async () => {
    let attempts = 0;
    const sleepCalls: number[] = [];

    const fetchImpl: typeof fetch = async () => {
      attempts += 1;

      if (attempts === 1) {
        return jsonResponse(
          {
            error: "rate limited",
          },
          429,
          {
            "Retry-After": "1",
          },
        );
      }

      return jsonResponse({
        space: {
          id: 1,
          name: "Demo",
          region: "eu",
          language_codes: ["default"],
        },
      });
    };

    const client = new StoryblokManagementApiClient({
      token: "token",
      fetchImpl,
      rateLimitMs: 0,
      retryMaxAttempts: 3,
      retryBaseMs: 0,
      retryMaxMs: 0,
      retryJitterMs: 0,
      sleepImpl: async (ms) => {
        sleepCalls.push(ms);
      },
    });

    const space = await client.getSpace(1);

    expect(space.id).toBe(1);
    expect(attempts).toBe(2);
    expect(sleepCalls).toEqual([1000]);
  });

  it("retries transient 5xx responses with exponential backoff", async () => {
    let attempts = 0;
    const sleepCalls: number[] = [];

    const fetchImpl: typeof fetch = async () => {
      attempts += 1;

      if (attempts <= 2) {
        return jsonResponse(
          {
            error: "service unavailable",
          },
          503,
        );
      }

      return jsonResponse({
        space: {
          id: 2,
          name: "Demo",
          region: "eu",
          language_codes: ["default"],
        },
      });
    };

    const client = new StoryblokManagementApiClient({
      token: "token",
      fetchImpl,
      rateLimitMs: 0,
      retryMaxAttempts: 4,
      retryBaseMs: 10,
      retryMaxMs: 100,
      retryJitterMs: 0,
      sleepImpl: async (ms) => {
        sleepCalls.push(ms);
      },
    });

    const space = await client.getSpace(2);

    expect(space.id).toBe(2);
    expect(attempts).toBe(3);
    expect(sleepCalls).toEqual([10, 20]);
  });

  it("does not retry non-retryable status codes", async () => {
    let attempts = 0;

    const fetchImpl: typeof fetch = async () => {
      attempts += 1;
      return jsonResponse(
        {
          error: "bad request",
        },
        400,
      );
    };

    const client = new StoryblokManagementApiClient({
      token: "token",
      fetchImpl,
      rateLimitMs: 0,
      retryMaxAttempts: 5,
      retryBaseMs: 0,
      retryMaxMs: 0,
      retryJitterMs: 0,
    });

    await expect(client.getSpace(3)).rejects.toThrow("Storyblok API request failed (400");
    expect(attempts).toBe(1);
  });

  it("retries fetch network failures", async () => {
    let attempts = 0;

    const fetchImpl: typeof fetch = async () => {
      attempts += 1;

      if (attempts === 1) {
        throw new Error("socket hang up");
      }

      return jsonResponse({
        space: {
          id: 4,
          name: "Demo",
          region: "eu",
          language_codes: ["default"],
        },
      });
    };

    const client = new StoryblokManagementApiClient({
      token: "token",
      fetchImpl,
      rateLimitMs: 0,
      retryMaxAttempts: 3,
      retryBaseMs: 0,
      retryMaxMs: 0,
      retryJitterMs: 0,
    });

    const space = await client.getSpace(4);

    expect(space.id).toBe(4);
    expect(attempts).toBe(2);
  });

  it("fails after exhausting retry attempts", async () => {
    let attempts = 0;

    const fetchImpl: typeof fetch = async () => {
      attempts += 1;
      return jsonResponse(
        {
          error: "gateway timeout",
        },
        504,
      );
    };

    const client = new StoryblokManagementApiClient({
      token: "token",
      fetchImpl,
      rateLimitMs: 0,
      retryMaxAttempts: 3,
      retryBaseMs: 0,
      retryMaxMs: 0,
      retryJitterMs: 0,
    });

    await expect(client.getSpace(5)).rejects.toThrow("after 3 attempts");
    expect(attempts).toBe(3);
  });

  it("redacts auth token from response-body errors", async () => {
    const token = "super-secret-token";

    const fetchImpl: typeof fetch = async () =>
      jsonResponse(
        {
          error: `invalid token ${token}`,
        },
        401,
      );

    const client = new StoryblokManagementApiClient({
      token,
      fetchImpl,
      rateLimitMs: 0,
      retryMaxAttempts: 1,
    });

    await expect(client.getSpace(6)).rejects.toThrow("[REDACTED]");
    await expect(client.getSpace(6)).rejects.not.toThrow(token);
  });

  it("redacts auth token from transport errors", async () => {
    const token = "super-secret-token";

    const fetchImpl: typeof fetch = async () => {
      throw new Error(`socket error for ${token}`);
    };

    const client = new StoryblokManagementApiClient({
      token,
      fetchImpl,
      rateLimitMs: 0,
      retryMaxAttempts: 1,
    });

    await expect(client.getSpace(7)).rejects.toThrow("[REDACTED]");
    await expect(client.getSpace(7)).rejects.not.toThrow(token);
  });

  it("throws structured context when a 200 response body is not valid JSON", async () => {
    const token = "super-secret-token";
    const fetchImpl: typeof fetch = async () =>
      new Response(`<html>upstream error for ${token}</html>`, {
        status: 200,
        headers: {
          "Content-Type": "text/html",
        },
      });

    const client = new StoryblokManagementApiClient({
      token,
      fetchImpl,
      rateLimitMs: 0,
      retryMaxAttempts: 1,
    });

    const request = client.getSpace(8);

    await expect(request).rejects.toThrow("Storyblok API response was not valid JSON (200");
    await expect(request).rejects.toThrow("/spaces/8");
    await expect(request).rejects.toThrow("Content-Type=text/html");
    await expect(request).rejects.toThrow("[REDACTED]");
    await expect(request).rejects.not.toThrow(token);
  });
});

function jsonResponse(payload: unknown, status = 200, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...(headers ?? {}),
    },
  });
}
