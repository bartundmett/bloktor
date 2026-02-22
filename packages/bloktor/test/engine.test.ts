import { describe, expect, it } from "vitest";

import { runEngine } from "../src/core/engine.js";
import type { BloktorApiClient, BloktorPlugin, ResolvedBloktorConfig } from "../src/core/types.js";

describe("engine", () => {
  it("runs active rules and returns findings with counts", async () => {
    const config: ResolvedBloktorConfig = {
      region: "eu",
      rules: {
        "hierarchy/require-root": "error",
        "schema/require-field-description": "warn",
        "naming/require-display-name": "warn",
      },
      plugins: {},
      settings: {},
      ignore: [],
      compareWith: {},
    };

    const apiClient = createApiClient();

    const result = await runEngine({
      config,
      spaceId: 1,
      region: "eu",
      apiClient,
    });

    expect(result.findings).toHaveLength(3);
    expect(result.counts.error).toBe(1);
    expect(result.counts.warn).toBe(2);
    expect(result.activeRules).toHaveLength(3);
  });

  it("respects ignore patterns", async () => {
    const config: ResolvedBloktorConfig = {
      region: "eu",
      rules: {
        "schema/require-field-description": "warn",
      },
      plugins: {},
      settings: {},
      ignore: ["article.internal_notes"],
      compareWith: {},
    };

    const apiClient = createApiClient();

    const result = await runEngine({
      config,
      spaceId: 1,
      region: "eu",
      apiClient,
    });

    expect(result.findings).toHaveLength(0);
    expect(result.counts.warn).toBe(0);
  });

  it("passes compareWith config to drift rules", async () => {
    const config: ResolvedBloktorConfig = {
      region: "eu",
      rules: {
        "drift/cross-space-components": "error",
      },
      plugins: {},
      settings: {},
      ignore: [],
      compareWith: {
        production: {
          space: 2,
        },
      },
    };

    const apiClient = createApiClient({
      bySpace: {
        1: [
          {
            id: 1,
            name: "article",
            display_name: "Article",
            schema: {
              body: { type: "richtext", pos: 0 },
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
        2: [
          {
            id: 1,
            name: "article",
            display_name: "Article",
            schema: {
              body: { type: "text", pos: 0 },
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
      },
    });

    const result = await runEngine({
      config,
      spaceId: 1,
      region: "eu",
      apiClient,
    });

    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]?.ruleId).toBe("drift/cross-space-components");
  });

  it("applies schema defaults when rule options are omitted", async () => {
    const config: ResolvedBloktorConfig = {
      region: "eu",
      rules: {
        "demo/defaulted-options": "warn",
      },
      plugins: {
        demo: createDefaultsPlugin(),
      },
      settings: {},
      ignore: [],
      compareWith: {},
    };

    const result = await runEngine({
      config,
      spaceId: 1,
      region: "eu",
      apiClient: createApiClient(),
    });

    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]?.message).toContain("max=5");
    expect(result.findings[0]?.message).toContain("mode=strict");
  });

  it("preserves explicit rule options while defaulting missing values", async () => {
    const config: ResolvedBloktorConfig = {
      region: "eu",
      rules: {
        "demo/defaulted-options": ["warn", { max: 9 }],
      },
      plugins: {
        demo: createDefaultsPlugin(),
      },
      settings: {},
      ignore: [],
      compareWith: {},
    };

    const result = await runEngine({
      config,
      spaceId: 1,
      region: "eu",
      apiClient: createApiClient(),
    });

    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]?.message).toContain("max=9");
    expect(result.findings[0]?.message).toContain("mode=strict");
  });

  it("isolates per-rule check failures and keeps other rule findings", async () => {
    const secret = "super-secret-token";
    const config: ResolvedBloktorConfig = {
      region: "eu",
      token: secret,
      rules: {
        "demo/throws": "warn",
        "naming/require-display-name": "warn",
      },
      plugins: {
        demo: {
          meta: {
            name: "bloktor-plugin-demo-throws",
            version: "1.0.0",
          },
          rules: {
            throws: {
              meta: {
                description: "Always throws",
                category: "schema",
                defaultSeverity: "warn",
              },
              requires: ["components"],
              async check() {
                throw new Error(`intentional failure with secret ${secret}`);
              },
            },
          },
        },
      },
      settings: {},
      ignore: [],
      compareWith: {},
    };

    const result = await runEngine({
      config,
      spaceId: 1,
      region: "eu",
      apiClient: createApiClient(),
    });

    expect(result.findings.some((finding) => finding.ruleId === "demo/throws")).toBe(true);
    expect(
      result.findings.some((finding) => finding.ruleId === "naming/require-display-name"),
    ).toBe(true);

    const ruleFailure = result.findings.find((finding) => finding.ruleId === "demo/throws");
    expect(ruleFailure?.severity).toBe("error");
    expect(ruleFailure?.message).toContain("failed during check()");
    expect(ruleFailure?.message).toContain("[REDACTED]");
    expect(ruleFailure?.message).not.toContain(secret);

    expect(result.counts.error).toBeGreaterThanOrEqual(1);
    expect(result.counts.warn).toBeGreaterThanOrEqual(1);
  });
});

function createDefaultsPlugin(): BloktorPlugin {
  return {
    meta: {
      name: "bloktor-plugin-demo-defaults",
      version: "1.0.0",
    },
    rules: {
      "defaulted-options": {
        meta: {
          description: "Checks whether defaults are injected for options",
          category: "schema",
          defaultSeverity: "warn",
          schema: [
            {
              type: "object",
              properties: {
                max: { type: "number", default: 5 },
                mode: { type: "string", default: "strict" },
              },
              additionalProperties: false,
            },
          ],
        },
        requires: ["components"],
        async check({ options }) {
          return [
            {
              ruleId: "demo/defaulted-options",
              severity: "warn",
              message: `resolved options: max=${String(options.max)}, mode=${String(options.mode)}`,
              target: { type: "space" },
            },
          ];
        },
      },
    },
  };
}

function createApiClient(input?: {
  bySpace?: Record<number, Awaited<ReturnType<BloktorApiClient["getComponents"]>>>;
}): BloktorApiClient {
  return {
    async getSpace() {
      return {
        id: 1,
        name: "My Space",
        region: "eu",
        languages: [{ code: "en" }],
        defaultLanguage: "en",
        hasMultiLanguage: false,
        plan: "enterprise",
      };
    },
    async getComponents(spaceId: number) {
      if (input?.bySpace?.[spaceId]) {
        return input.bySpace[spaceId];
      }

      return [
        {
          id: 1,
          name: "article",
          display_name: "",
          schema: {
            internal_notes: { type: "text", pos: 0 },
          },
          is_root: false,
          is_nestable: true,
          component_group_uuid: null,
          component_group_name: null,
          preset_ids: [],
          created_at: "",
          updated_at: "",
        },
      ];
    },
    async getComponentGroups() {
      return [];
    },
    async getDatasources() {
      return [];
    },
    async getSpaceRoles() {
      return [];
    },
    async getWorkflows() {
      return [];
    },
    async getPresets() {
      return [];
    },
    async getStories() {
      return [];
    },
  };
}
