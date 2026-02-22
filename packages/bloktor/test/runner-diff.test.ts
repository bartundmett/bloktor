import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { DIFF_REPORT_OUTPUT_SCHEMA, OUTPUT_SCHEMA_VERSION } from "../src/core/contracts.js";
import { runDiff } from "../src/core/runner.js";
import type { BloktorApiClient, Component } from "../src/core/types.js";

describe("runDiff", () => {
  it("compares file snapshot to target space", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-diff-"));
    const sourceFile = join(cwd, "source.json");

    const sourceComponents: Component[] = [
      component("page", {
        is_root: true,
        schema: {
          title: { type: "text", pos: 0 },
        },
      }),
    ];

    await writeFile(sourceFile, JSON.stringify({ components: sourceComponents }, null, 2), "utf8");

    const result = await runDiff({
      cwd,
      source: "source.json",
      spaceId: 123,
      apiClient: apiClient([
        component("page", {
          is_root: true,
          schema: {
            title: { type: "richtext", pos: 0 },
          },
        }),
      ]),
    });

    expect(result.source.kind).toBe("file");
    expect(result.outputSchema).toBe(DIFF_REPORT_OUTPUT_SCHEMA);
    expect(result.outputSchemaVersion).toBe(OUTPUT_SCHEMA_VERSION);
    expect(result.target.spaceId).toBe(123);
    expect(result.counts.breaking).toBe(1);
    expect(result.changes.some((change) => change.kind === "field-type-changed")).toBe(true);
  });

  it("uses cached snapshot as source when no --source is provided", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-diff-cache-source-"));
    const cachePath = resolve(cwd, ".bloktor", "snapshots", "space-123.json");
    await mkdir(resolve(cwd, ".bloktor", "snapshots"), { recursive: true });

    const sourceComponents: Component[] = [
      component("page", {
        is_root: true,
        schema: {
          title: { type: "text", pos: 0 },
        },
      }),
    ];

    await writeFile(cachePath, JSON.stringify({ components: sourceComponents }, null, 2), "utf8");

    const result = await runDiff({
      cwd,
      spaceId: 123,
      apiClient: apiClient([
        component("page", {
          is_root: true,
          schema: {
            title: { type: "richtext", pos: 0 },
          },
        }),
      ]),
    });

    expect(result.source.kind).toBe("file");
    expect(result.outputSchema).toBe(DIFF_REPORT_OUTPUT_SCHEMA);
    expect(result.source.label).toBe(cachePath);
    expect(result.cache?.usedAsSource).toBe(true);
    expect(result.counts.breaking).toBe(1);
  });

  it("writes current target schema to cache when requested", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-diff-cache-write-"));

    const targetComponents: Component[] = [
      component("page", {
        is_root: true,
        schema: {
          body: { type: "richtext", pos: 0 },
        },
      }),
    ];

    const result = await runDiff({
      cwd,
      source: "space:777",
      spaceId: 123,
      writeCache: true,
      apiClient: apiClient(targetComponents),
    });

    const cachePath = resolve(cwd, ".bloktor", "snapshots", "space-123.json");
    const cached = JSON.parse(await readFile(cachePath, "utf8")) as {
      generatedAt: string;
      space: { id: number };
      components: Component[];
    };

    expect(result.cache?.written).toBe(true);
    expect(result.outputSchema).toBe(DIFF_REPORT_OUTPUT_SCHEMA);
    expect(result.cache?.path).toBe(cachePath);
    expect(typeof cached.generatedAt).toBe("string");
    expect(cached.space.id).toBe(123);
    expect(cached.components).toEqual(targetComponents);
  });

  it("throws a clear error when cache source is missing", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-diff-cache-missing-"));

    await expect(
      runDiff({
        cwd,
        spaceId: 123,
        apiClient: apiClient([]),
      }),
    ).rejects.toThrow(/No cached snapshot found/i);
  });
});

function apiClient(targetComponents: Component[]): BloktorApiClient {
  return {
    async getSpace(spaceId: number) {
      return {
        id: spaceId,
        name: "Target",
        region: "eu",
        languages: [{ code: "en" }],
        defaultLanguage: "en",
        hasMultiLanguage: false,
        plan: "enterprise",
      };
    },
    async getComponents() {
      return targetComponents;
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
