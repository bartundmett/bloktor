import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  OUTPUT_SCHEMA_VERSION,
  SNAPSHOT_INSPECT_OUTPUT_SCHEMA,
  SNAPSHOT_LIST_OUTPUT_SCHEMA,
  SNAPSHOT_WRITE_OUTPUT_SCHEMA,
} from "../src/core/contracts.js";
import { runSnapshot, runSnapshotInspect, runSnapshotList } from "../src/core/runner.js";
import type { BloktorApiClient, Component } from "../src/core/types.js";

describe("runSnapshot", () => {
  it("writes snapshot to default cache path", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-snapshot-default-"));
    const components = [component("page", { is_root: true })];

    const result = await runSnapshot({
      cwd,
      spaceId: 123,
      apiClient: apiClient(components),
    });

    const expectedPath = resolve(cwd, ".bloktor", "snapshots", "space-123.json");
    const snapshot = JSON.parse(await readFile(expectedPath, "utf8")) as {
      generatedAt: string;
      space: { id: number; name: string; region: string };
      components: Component[];
    };

    expect(result.outputSchema).toBe(SNAPSHOT_WRITE_OUTPUT_SCHEMA);
    expect(result.outputSchemaVersion).toBe(OUTPUT_SCHEMA_VERSION);
    expect(result.snapshotPath).toBe(expectedPath);
    expect(result.componentCount).toBe(1);
    expect(snapshot.space).toEqual({
      id: 123,
      name: "Target",
      region: "eu",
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
      apiClient: apiClient([component("article")]),
    });

    const expectedPath = resolve(cwd, "custom", "my-snapshot.json");
    const raw = await readFile(expectedPath, "utf8");

    expect(result.outputSchema).toBe(SNAPSHOT_WRITE_OUTPUT_SCHEMA);
    expect(result.snapshotPath).toBe(expectedPath);
    expect(JSON.parse(raw).space.id).toBe(5);
  });

  it("lists snapshots from default directory", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-snapshot-list-"));

    await runSnapshot({
      cwd,
      spaceId: 9,
      apiClient: apiClient([component("page")]),
    });

    await runSnapshot({
      cwd,
      spaceId: 2,
      apiClient: apiClient([component("article")]),
    });

    const listed = await runSnapshotList({ cwd });

    expect(listed.outputSchema).toBe(SNAPSHOT_LIST_OUTPUT_SCHEMA);
    expect(listed.outputSchemaVersion).toBe(OUTPUT_SCHEMA_VERSION);
    expect(listed.directory).toBe(resolve(cwd, ".bloktor", "snapshots"));
    expect(listed.snapshots).toHaveLength(2);
    expect(listed.snapshots[0]?.name).toBe("space-2.json");
    expect(listed.snapshots[0]?.space?.id).toBe(2);
    expect(listed.snapshots[1]?.name).toBe("space-9.json");
    expect(listed.snapshots[1]?.space?.id).toBe(9);
  });

  it("returns empty list when snapshot directory does not exist", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-snapshot-empty-"));

    const listed = await runSnapshotList({ cwd });

    expect(listed.outputSchema).toBe(SNAPSHOT_LIST_OUTPUT_SCHEMA);
    expect(listed.snapshots).toEqual([]);
    expect(listed.warnings).toEqual([]);
  });

  it("skips corrupted snapshot files and reports warnings", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-snapshot-corrupt-"));
    const snapshotsDir = resolve(cwd, ".bloktor", "snapshots");
    await mkdir(snapshotsDir, { recursive: true });

    await runSnapshot({
      cwd,
      spaceId: 3,
      apiClient: apiClient([component("page")]),
    });

    await writeFile(resolve(snapshotsDir, "broken.json"), "{ invalid json", "utf8");

    const listed = await runSnapshotList({ cwd });

    expect(listed.snapshots).toHaveLength(1);
    expect(listed.warnings).toHaveLength(1);
    expect(listed.warnings[0]?.name).toBe("broken.json");
    expect(listed.warnings[0]?.error).toMatch(/Unexpected token|JSON/);
  });

  it("inspects snapshot file and returns component overview", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-snapshot-inspect-"));
    const snapshotPath = resolve(cwd, ".bloktor", "snapshots", "space-11.json");
    await mkdir(resolve(cwd, ".bloktor", "snapshots"), { recursive: true });

    await writeFile(
      snapshotPath,
      JSON.stringify(
        {
          generatedAt: "2026-02-22T10:00:00.000Z",
          space: {
            id: 11,
            name: "Target",
            region: "eu",
          },
          components: [
            component("teaser", {
              schema: {
                title: { type: "text", pos: 0 },
              },
            }),
            component("page", {
              is_root: true,
              schema: {
                body: { type: "bloks", pos: 0 },
                title: { type: "text", pos: 1 },
              },
            }),
          ],
        },
        null,
        2,
      ),
      "utf8",
    );

    const inspected = await runSnapshotInspect({
      cwd,
      filePath: ".bloktor/snapshots/space-11.json",
    });

    expect(inspected.outputSchema).toBe(SNAPSHOT_INSPECT_OUTPUT_SCHEMA);
    expect(inspected.outputSchemaVersion).toBe(OUTPUT_SCHEMA_VERSION);
    expect(inspected.path).toBe(snapshotPath);
    expect(inspected.space?.id).toBe(11);
    expect(inspected.componentCount).toBe(2);
    expect(inspected.components).toEqual([
      {
        name: "page",
        fieldCount: 2,
        isRoot: true,
        isNestable: true,
      },
      {
        name: "teaser",
        fieldCount: 1,
        isRoot: false,
        isNestable: true,
      },
    ]);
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
