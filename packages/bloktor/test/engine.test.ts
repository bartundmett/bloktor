import { describe, expect, it } from "vitest";

import { runEngine } from "../src/core/engine.js";
import type { BloktorApiClient, ResolvedBloktorConfig } from "../src/core/types.js";

describe("engine", () => {
  it("runs active rules and returns findings with counts", async () => {
    const config: ResolvedBloktorConfig = {
      region: "eu",
      rules: {
        "hierarchy/require-root": "error",
        "schema/require-field-description": "warn",
        "naming/require-display-name": "warn"
      },
      plugins: {},
      settings: {},
      ignore: [],
      compareWith: {}
    };

    const apiClient = createApiClient();

    const result = await runEngine({
      config,
      spaceId: 1,
      region: "eu",
      apiClient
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
        "schema/require-field-description": "warn"
      },
      plugins: {},
      settings: {},
      ignore: ["article.internal_notes"],
      compareWith: {}
    };

    const apiClient = createApiClient();

    const result = await runEngine({
      config,
      spaceId: 1,
      region: "eu",
      apiClient
    });

    expect(result.findings).toHaveLength(0);
    expect(result.counts.warn).toBe(0);
  });

  it("passes compareWith config to drift rules", async () => {
    const config: ResolvedBloktorConfig = {
      region: "eu",
      rules: {
        "drift/cross-space-components": "error"
      },
      plugins: {},
      settings: {},
      ignore: [],
      compareWith: {
        production: {
          space: 2
        }
      }
    };

    const apiClient = createApiClient({
      bySpace: {
        1: [
          {
            id: 1,
            name: "article",
            display_name: "Article",
            schema: {
              body: { type: "richtext", pos: 0 }
            },
            is_root: true,
            is_nestable: false,
            component_group_uuid: null,
            component_group_name: null,
            preset_ids: [],
            created_at: "",
            updated_at: ""
          }
        ],
        2: [
          {
            id: 1,
            name: "article",
            display_name: "Article",
            schema: {
              body: { type: "text", pos: 0 }
            },
            is_root: true,
            is_nestable: false,
            component_group_uuid: null,
            component_group_name: null,
            preset_ids: [],
            created_at: "",
            updated_at: ""
          }
        ]
      }
    });

    const result = await runEngine({
      config,
      spaceId: 1,
      region: "eu",
      apiClient
    });

    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]?.ruleId).toBe("drift/cross-space-components");
  });
});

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
        plan: "enterprise"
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
            internal_notes: { type: "text", pos: 0 }
          },
          is_root: false,
          is_nestable: true,
          component_group_uuid: null,
          component_group_name: null,
          preset_ids: [],
          created_at: "",
          updated_at: ""
        }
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
    }
  };
}
