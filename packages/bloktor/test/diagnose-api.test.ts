import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { calculateHealthScore, diagnose, evaluateFailPolicy } from "../src/api/diagnose.js";
import { DIAGNOSE_REPORT_OUTPUT_SCHEMA, OUTPUT_SCHEMA_VERSION } from "../src/core/contracts.js";
import type { BloktorApiClient, Component } from "../src/core/types.js";

describe("diagnose API", () => {
  it("calculates deterministic health score labels", () => {
    expect(calculateHealthScore({ error: 0, warn: 0, info: 0 })).toEqual({
      score: 100,
      label: "Excellent",
    });

    expect(calculateHealthScore({ error: 0, warn: 2, info: 0 })).toEqual({
      score: 84,
      label: "Good",
    });

    expect(calculateHealthScore({ error: 1, warn: 2, info: 0 })).toEqual({
      score: 64,
      label: "Needs work",
    });

    expect(calculateHealthScore({ error: 3, warn: 2, info: 1 })).toEqual({
      score: 22,
      label: "Critical",
    });
  });

  it("returns findings, summary and component snapshot", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-diagnose-"));
    await writeBloktorRc(cwd, {
      space: 1,
      rules: {
        "naming/require-display-name": "warn",
      },
    });

    const components = [component("page", { is_root: true, display_name: "" })];

    const result = await diagnose({
      cwd,
      apiClient: createApiClient(components),
    });

    expect(result.outputSchema).toBe(DIAGNOSE_REPORT_OUTPUT_SCHEMA);
    expect(result.outputSchemaVersion).toBe(OUTPUT_SCHEMA_VERSION);
    expect(result.failOn).toBe("error");
    expect(result.exitCode).toBe(0);
    expect(result.summary).toEqual({
      errors: 0,
      warnings: 1,
      info: 0,
      total: 1,
      activeRules: 1,
    });
    expect(result.findings).toHaveLength(1);
    expect(result.activeRuleIds).toEqual(["naming/require-display-name"]);
    expect(result.components).toEqual(components);
    expect(result.componentGroups).toEqual([]);
    expect(result.space.id).toBe(1);
    expect(result.baselineCache.path).toMatch(/\.bloktor\/snapshots\/space-1\.json$/);
    expect(result.baselineCache.exists).toBe(false);
    expect(result.score.label).toBe("Excellent");
  });

  it("supports fail policy override in diagnose output", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-diagnose-fail-on-"));
    await writeBloktorRc(cwd, {
      space: 1,
      rules: {
        "naming/require-display-name": "warn",
      },
    });

    const result = await diagnose({
      cwd,
      failOn: "warning",
      apiClient: createApiClient([component("page", { is_root: true, display_name: "" })]),
    });

    expect(result.failOn).toBe("warning");
    expect(result.exitCode).toBe(1);
  });

  it("evaluates fail policy deterministically", () => {
    expect(evaluateFailPolicy({ error: 0, warn: 0, info: 2 }, "none")).toBe(0);
    expect(evaluateFailPolicy({ error: 1, warn: 0, info: 0 }, "error")).toBe(1);
    expect(evaluateFailPolicy({ error: 0, warn: 1, info: 0 }, "error")).toBe(0);
    expect(evaluateFailPolicy({ error: 0, warn: 1, info: 0 }, "warning")).toBe(1);
  });
});

function createApiClient(components: Component[]): BloktorApiClient {
  return {
    async getSpace() {
      return {
        id: 1,
        name: "Space",
        region: "eu",
        languages: [{ code: "en" }],
        defaultLanguage: "en",
        hasMultiLanguage: false,
        plan: "enterprise",
      };
    },
    async getComponents() {
      return components;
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

function component(name: string, overrides: Partial<Component> = {}): Component {
  return {
    id: overrides.id ?? 1,
    name,
    display_name: overrides.display_name ?? name,
    schema: overrides.schema ?? {},
    is_root: overrides.is_root ?? false,
    is_nestable: overrides.is_nestable ?? true,
    component_group_uuid: overrides.component_group_uuid ?? null,
    component_group_name: overrides.component_group_name ?? null,
    preset_ids: overrides.preset_ids ?? [],
    created_at: overrides.created_at ?? "",
    updated_at: overrides.updated_at ?? "",
  };
}

async function writeBloktorRc(cwd: string, config: Record<string, unknown>) {
  const path = join(cwd, ".bloktorrc.json");
  await writeFile(path, JSON.stringify(config, null, 2), "utf8");
}
