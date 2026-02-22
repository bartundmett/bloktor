import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import type { BloktorApiClient, Component, SpaceData } from "../src/core/types.js";
import { resolveComponentBaseline } from "../src/rules/drift/component-baseline.js";

describe("resolveComponentBaseline", () => {
  it("loads baseline from explicit space source", async () => {
    const result = await resolveComponentBaseline({
      api: apiClient({
        2: [component("page", { is_root: true })],
      }),
      options: { source: "space:2" },
      settings: {},
      compareWith: {},
      currentSpaceId: 1,
    });

    expect(result.kind).toBe("baseline");
    if (result.kind !== "baseline") {
      return;
    }

    expect(result.label).toBe("space:2");
    expect(result.components).toHaveLength(1);
  });

  it("loads baseline from compareWith target when no explicit source is set", async () => {
    const result = await resolveComponentBaseline({
      api: apiClient({
        10: [component("article", { is_root: true })],
      }),
      options: { target: "production" },
      settings: {},
      compareWith: {
        production: { space: 10 },
      },
      currentSpaceId: 1,
    });

    expect(result.kind).toBe("baseline");
    if (result.kind !== "baseline") {
      return;
    }

    expect(result.label).toBe("production (10)");
    expect(result.components[0]?.name).toBe("article");
  });

  it("loads baseline from default cached snapshot file", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-baseline-cache-"));
    const snapshotPath = join(cwd, ".bloktor", "snapshots", "space-99.json");
    await mkdir(join(cwd, ".bloktor", "snapshots"), { recursive: true });
    await writeFile(
      snapshotPath,
      JSON.stringify(
        {
          components: [component("page", { is_root: true })],
        },
        null,
        2,
      ),
      "utf8",
    );

    const previousCwd = process.cwd();
    process.chdir(cwd);

    try {
      const result = await resolveComponentBaseline({
        api: apiClient({}),
        options: {},
        settings: {},
        compareWith: {},
        currentSpaceId: 99,
      });

      expect(result.kind).toBe("baseline");
      if (result.kind !== "baseline") {
        return;
      }

      expect(result.label).toContain(".bloktor/snapshots/space-99.json");
      expect(result.components).toHaveLength(1);
    } finally {
      process.chdir(previousCwd);
    }
  });

  it("returns error when explicit snapshot source is invalid", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-baseline-invalid-"));
    const snapshotPath = join(cwd, "broken.json");
    await writeFile(snapshotPath, JSON.stringify({ invalid: true }), "utf8");

    const previousCwd = process.cwd();
    process.chdir(cwd);

    try {
      const result = await resolveComponentBaseline({
        api: apiClient({}),
        options: { source: "broken.json" },
        settings: {},
        compareWith: {},
        currentSpaceId: 1,
      });

      expect(result.kind).toBe("error");
      if (result.kind !== "error") {
        return;
      }

      expect(result.message).toMatch(/snapshot must be a component array/i);
    } finally {
      process.chdir(previousCwd);
    }
  });

  it("skips baseline resolution when no source, no compare target, and no snapshot exists", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-baseline-skip-"));
    const previousCwd = process.cwd();
    process.chdir(cwd);

    try {
      const result = await resolveComponentBaseline({
        api: apiClient({}),
        options: {},
        settings: {},
        compareWith: {},
        currentSpaceId: 1,
      });

      expect(result.kind).toBe("skip");
    } finally {
      process.chdir(previousCwd);
    }
  });
});

function apiClient(componentsBySpace: Record<number, Component[]>): BloktorApiClient {
  return {
    async getSpace() {
      return baseSpace();
    },
    async getComponents(spaceId: number) {
      return componentsBySpace[spaceId] ?? [];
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

function baseSpace(): SpaceData {
  return {
    id: 1,
    name: "Space",
    region: "eu",
    languages: [{ code: "en" }],
    defaultLanguage: "en",
    hasMultiLanguage: false,
    plan: "enterprise",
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
