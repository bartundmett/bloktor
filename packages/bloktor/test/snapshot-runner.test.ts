import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { runSnapshot } from "../src/core/runner.js";
import type { BloktorApiClient, Component } from "../src/core/types.js";

describe("runSnapshot", () => {
  it("writes snapshot to default cache path", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-snapshot-default-"));
    const components = [component("page", { is_root: true })];

    const result = await runSnapshot({
      cwd,
      spaceId: 123,
      apiClient: apiClient(components)
    });

    const expectedPath = resolve(cwd, ".bloktor", "snapshots", "space-123.json");
    const snapshot = JSON.parse(await readFile(expectedPath, "utf8")) as {
      generatedAt: string;
      space: { id: number; name: string; region: string };
      components: Component[];
    };

    expect(result.snapshotPath).toBe(expectedPath);
    expect(result.componentCount).toBe(1);
    expect(snapshot.space).toEqual({
      id: 123,
      name: "Target",
      region: "eu"
    });
    expect(snapshot.components).toEqual(components);
    expect(typeof snapshot.generatedAt).toBe("string");
  });

  it("writes snapshot to custom output path", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-snapshot-custom-"));

    const result = await runSnapshot({
      cwd,
      spaceId: 5,
      outPath: "custom/my-snapshot.json",
      apiClient: apiClient([component("article")])
    });

    const expectedPath = resolve(cwd, "custom", "my-snapshot.json");
    const raw = await readFile(expectedPath, "utf8");

    expect(result.snapshotPath).toBe(expectedPath);
    expect(JSON.parse(raw).space.id).toBe(5);
  });
});

function apiClient(components: Component[]): BloktorApiClient {
  return {
    async getSpace(spaceId: number) {
      return {
        id: spaceId,
        name: "Target",
        region: "eu",
        languages: [{ code: "en" }],
        defaultLanguage: "en",
        hasMultiLanguage: false,
        plan: "enterprise"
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
    }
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
    updated_at: overrides.updated_at ?? ""
  };
}
