import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import type {
  BloktorApiClient,
  Component,
  Datasource,
  RuleContext,
  SpaceRole,
  Workflow,
} from "../src/core/types.js";
import crossSpaceComponentsRule from "../src/rules/drift/cross-space-components.js";
import crossSpaceDatasourcesRule from "../src/rules/drift/cross-space-datasources.js";
import crossSpaceRolesRule from "../src/rules/drift/cross-space-roles.js";
import crossSpaceWorkflowsRule from "../src/rules/drift/cross-space-workflows.js";
import requireMigrationForBreakingRule from "../src/rules/drift/require-migration-for-breaking.js";
import schemaGitSyncRule from "../src/rules/drift/schema-git-sync.js";
import typesSchemaSyncRule from "../src/rules/drift/types-schema-sync.js";

describe("drift rules", () => {
  it("detects component schema drift against compareWith target", async () => {
    const findings = await crossSpaceComponentsRule.check(
      context({
        components: [
          component("page", {
            is_root: true,
            schema: {
              title: { type: "richtext", pos: 0 },
            },
          }),
        ],
        compareWith: {
          production: {
            space: 2,
          },
        },
        apiOverrides: {
          async getComponents(spaceId: number) {
            if (spaceId === 2) {
              return [
                component("page", {
                  is_root: true,
                  schema: {
                    title: { type: "text", pos: 0 },
                  },
                }),
              ];
            }

            return [];
          },
        },
      }),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.message).toMatch(/changed type/i);
    expect(findings[0]?.severity).toBe("error");
    expect(findings[0]?.target).toEqual({ type: "field", component: "page", field: "title" });
  });

  it("skips cross-space drift checks when no target is configured", async () => {
    const findings = await crossSpaceComponentsRule.check(
      context({
        components: [component("page", { is_root: true })],
      }),
    );

    expect(findings).toHaveLength(0);
  });

  it("reports unknown compare target aliases", async () => {
    const findings = await crossSpaceComponentsRule.check(
      context({
        components: [component("page", { is_root: true })],
        options: {
          target: "staging",
        },
      }),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.message).toMatch(/unknown compareWith target/i);
  });

  it("detects datasource drift", async () => {
    const findings = await crossSpaceDatasourcesRule.check(
      context({
        datasources: [
          datasource("labels", {
            dimensions: ["en"],
            entries: [{ id: 2, name: "Buy", value: "buy" }],
          }),
        ],
        compareWith: {
          production: {
            space: 2,
          },
        },
        apiOverrides: {
          async getDatasources(spaceId: number) {
            if (spaceId === 2) {
              return [
                datasource("labels", {
                  dimensions: ["en", "de"],
                  entries: [
                    { id: 1, name: "Buy", value: "buy" },
                    { id: 3, name: "Sale", value: "sale" },
                  ],
                }),
              ];
            }

            return [];
          },
        },
      }),
    );

    expect(findings.length).toBeGreaterThanOrEqual(2);
    expect(findings.some((finding) => /dimensions differ/i.test(finding.message))).toBe(true);
    expect(findings.some((finding) => /missing 1 reference entries/i.test(finding.message))).toBe(
      true,
    );
  });

  it("detects role permission drift", async () => {
    const findings = await crossSpaceRolesRule.check(
      context({
        spaceRoles: [
          {
            id: 1,
            name: "Editor",
            permissions: {
              publish: false,
            },
          },
        ],
        compareWith: {
          production: {
            space: 2,
          },
        },
        apiOverrides: {
          async getSpaceRoles(spaceId: number) {
            if (spaceId === 2) {
              return [
                {
                  id: 1,
                  name: "Editor",
                  permissions: {
                    publish: true,
                  },
                },
              ];
            }

            return [];
          },
        },
      }),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.message).toMatch(/permissions differ/i);
  });

  it("detects workflow drift", async () => {
    const findings = await crossSpaceWorkflowsRule.check(
      context({
        workflows: [
          {
            id: 1,
            name: "Editorial",
            content_types: ["page"],
          },
        ],
        compareWith: {
          production: {
            space: 2,
          },
        },
        apiOverrides: {
          async getWorkflows(spaceId: number) {
            if (spaceId === 2) {
              return [
                {
                  id: 1,
                  name: "Editorial",
                  content_types: ["page", "article"],
                },
              ];
            }

            return [];
          },
        },
      }),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.message).toMatch(/content type assignments differ/i);
  });

  it("detects schema drift against local snapshot file", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-schema-git-sync-"));
    const snapshotPath = join(cwd, "schema.json");

    await writeFile(
      snapshotPath,
      JSON.stringify(
        {
          components: [
            component("page", {
              is_root: true,
              schema: {
                title: { type: "text", pos: 0 },
              },
            }),
          ],
        },
        null,
        2,
      ),
      "utf8",
    );

    const previousCwd = process.cwd();
    process.chdir(cwd);

    try {
      const findings = await schemaGitSyncRule.check(
        context({
          components: [
            component("page", {
              is_root: true,
              schema: {
                title: { type: "richtext", pos: 0 },
              },
            }),
          ],
          options: {
            source: "schema.json",
          },
        }),
      );

      expect(findings).toHaveLength(1);
      expect(findings[0]?.ruleId).toBe("drift/schema-git-sync");
      expect(findings[0]?.message).toMatch(/changed type/i);
    } finally {
      process.chdir(previousCwd);
    }
  });

  it("detects schema drift against default cached snapshot when no source is configured", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-schema-git-sync-cache-"));
    const snapshotPath = join(cwd, ".bloktor", "snapshots", "space-1.json");
    await mkdir(join(cwd, ".bloktor", "snapshots"), { recursive: true });

    await writeFile(
      snapshotPath,
      JSON.stringify(
        {
          components: [
            component("page", {
              is_root: true,
              schema: {
                title: { type: "text", pos: 0 },
              },
            }),
          ],
        },
        null,
        2,
      ),
      "utf8",
    );

    const previousCwd = process.cwd();
    process.chdir(cwd);

    try {
      const findings = await schemaGitSyncRule.check(
        context({
          components: [
            component("page", {
              is_root: true,
              schema: {
                title: { type: "richtext", pos: 0 },
              },
            }),
          ],
        }),
      );

      expect(findings).toHaveLength(1);
      expect(findings[0]?.message).toContain(snapshotPath);
      expect(findings[0]?.message).toMatch(/changed type/i);
    } finally {
      process.chdir(previousCwd);
    }
  });

  it("detects missing components in generated types", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-types-sync-"));
    const typesPath = join(cwd, "types.d.ts");

    await writeFile(
      typesPath,
      `
      export interface Page {
        component: "page";
      }
      `,
      "utf8",
    );

    const previousCwd = process.cwd();
    process.chdir(cwd);

    try {
      const findings = await typesSchemaSyncRule.check(
        context({
          components: [component("page", { is_root: true }), component("teaser")],
          options: {
            path: "types.d.ts",
          },
        }),
      );

      expect(findings).toHaveLength(1);
      expect(findings[0]?.target).toEqual({ type: "component", component: "teaser" });
    } finally {
      process.chdir(previousCwd);
    }
  });

  it("requires migration files for breaking drift", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-require-migration-"));
    const snapshotPath = join(cwd, "schema.json");

    await writeFile(
      snapshotPath,
      JSON.stringify(
        {
          components: [
            component("page", {
              is_root: true,
              schema: {
                title: { type: "text", pos: 0 },
              },
            }),
          ],
        },
        null,
        2,
      ),
      "utf8",
    );

    const previousCwd = process.cwd();
    process.chdir(cwd);

    try {
      const findingsWithoutMigration = await requireMigrationForBreakingRule.check(
        context({
          components: [
            component("page", {
              is_root: true,
              schema: {
                title: { type: "richtext", pos: 0 },
              },
            }),
          ],
          options: {
            source: "schema.json",
            migrationsDir: "migrations",
          },
        }),
      );

      expect(findingsWithoutMigration).toHaveLength(1);
      expect(findingsWithoutMigration[0]?.message).toMatch(/no migration files/i);

      await mkdir(join(cwd, "migrations"), { recursive: true });
      await writeFile(join(cwd, "migrations", "001-update-types.ts"), "// migration", "utf8");

      const findingsWithMigration = await requireMigrationForBreakingRule.check(
        context({
          components: [
            component("page", {
              is_root: true,
              schema: {
                title: { type: "richtext", pos: 0 },
              },
            }),
          ],
          options: {
            source: "schema.json",
            migrationsDir: "migrations",
          },
        }),
      );

      expect(findingsWithMigration).toHaveLength(0);
    } finally {
      process.chdir(previousCwd);
    }
  });

  it("uses default cached snapshot for migration checks when no source is configured", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-migration-cache-"));
    const snapshotPath = join(cwd, ".bloktor", "snapshots", "space-1.json");
    await mkdir(join(cwd, ".bloktor", "snapshots"), { recursive: true });

    await writeFile(
      snapshotPath,
      JSON.stringify(
        {
          components: [
            component("page", {
              is_root: true,
              schema: {
                title: { type: "text", pos: 0 },
              },
            }),
          ],
        },
        null,
        2,
      ),
      "utf8",
    );

    const previousCwd = process.cwd();
    process.chdir(cwd);

    try {
      const findings = await requireMigrationForBreakingRule.check(
        context({
          components: [
            component("page", {
              is_root: true,
              schema: {
                title: { type: "richtext", pos: 0 },
              },
            }),
          ],
        }),
      );

      expect(findings).toHaveLength(1);
      expect(findings[0]?.message).toContain(snapshotPath);
      expect(findings[0]?.message).toMatch(/no migration files/i);
    } finally {
      process.chdir(previousCwd);
    }
  });
});

function context(input: {
  components?: Component[];
  datasources?: Datasource[];
  spaceRoles?: SpaceRole[];
  workflows?: Workflow[];
  compareWith?: RuleContext["compareWith"];
  options?: RuleContext["options"];
  apiOverrides?: Partial<BloktorApiClient>;
}): RuleContext {
  return {
    space: {
      id: 1,
      name: "Current",
      region: "eu",
      languages: [{ code: "en" }],
      defaultLanguage: "en",
      hasMultiLanguage: false,
      plan: "enterprise",
    },
    components: input.components ?? [],
    componentGroups: [],
    datasources: input.datasources ?? [],
    spaceRoles: input.spaceRoles ?? [],
    workflows: input.workflows ?? [],
    options: input.options ?? {},
    api: apiClient(input.apiOverrides),
    settings: {},
    compareWith: input.compareWith ?? {},
  };
}

function apiClient(overrides: Partial<BloktorApiClient> | undefined): BloktorApiClient {
  return {
    async getSpace() {
      return {
        id: 1,
        name: "Current",
        region: "eu",
        languages: [{ code: "en" }],
        defaultLanguage: "en",
        hasMultiLanguage: false,
        plan: "enterprise",
      };
    },
    async getComponents(spaceId: number) {
      if (overrides?.getComponents) {
        return overrides.getComponents(spaceId);
      }

      return [];
    },
    async getComponentGroups(spaceId: number) {
      if (overrides?.getComponentGroups) {
        return overrides.getComponentGroups(spaceId);
      }

      return [];
    },
    async getDatasources(spaceId: number) {
      if (overrides?.getDatasources) {
        return overrides.getDatasources(spaceId);
      }

      return [];
    },
    async getSpaceRoles(spaceId: number) {
      if (overrides?.getSpaceRoles) {
        return overrides.getSpaceRoles(spaceId);
      }

      return [];
    },
    async getWorkflows(spaceId: number) {
      if (overrides?.getWorkflows) {
        return overrides.getWorkflows(spaceId);
      }

      return [];
    },
    async getPresets(spaceId: number) {
      if (overrides?.getPresets) {
        return overrides.getPresets(spaceId);
      }

      return [];
    },
    async getStories(spaceId: number) {
      if (overrides?.getStories) {
        return overrides.getStories(spaceId);
      }

      return [];
    },
  };
}

function component(name: string, overrides: Partial<Component> = {}): Component {
  return {
    id: overrides.id ?? Math.floor(Math.random() * 100000),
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

function datasource(slug: string, overrides: Partial<Datasource> = {}): Datasource {
  return {
    id: overrides.id ?? Math.floor(Math.random() * 100000),
    name: overrides.name ?? slug,
    slug,
    dimensions: overrides.dimensions ?? [],
    entries: overrides.entries ?? [],
  };
}
