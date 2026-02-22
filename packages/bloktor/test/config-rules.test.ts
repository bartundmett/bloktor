import { describe, expect, it } from "vitest";

import type {
  Component,
  Datasource,
  RuleContext,
  SpaceData,
  SpaceRole,
  Workflow,
} from "../src/core/types.js";
import noEmptyDatasourcesRule from "../src/rules/config/no-empty-datasources.js";
import noOpenPermissionsRule from "../src/rules/config/no-open-permissions.js";
import noUnconstrainedAssetsRule from "../src/rules/config/no-unconstrained-assets.js";
import noUnrestrictedRichtextRule from "../src/rules/config/no-unrestricted-richtext.js";
import requireDatasourceDimensionRule from "../src/rules/config/require-datasource-dimension.js";
import requireLanguagesRule from "../src/rules/config/require-languages.js";
import requirePreviewUrlRule from "../src/rules/config/require-preview-url.js";
import requireRichtextToolbarRule from "../src/rules/config/require-richtext-toolbar.js";
import requireWorkflowRule from "../src/rules/config/require-workflow.js";

describe("config rules", () => {
  it("requires preview url", async () => {
    const findings = await requirePreviewUrlRule.check(context({ space: baseSpace() }));

    expect(findings).toHaveLength(1);
  });

  it("requires workflow", async () => {
    const findings = await requireWorkflowRule.check(context({ workflows: [] }));

    expect(findings).toHaveLength(1);
  });

  it("detects open permissions", async () => {
    const findings = await noOpenPermissionsRule.check(
      context({
        spaceRoles: [
          {
            id: 1,
            name: "Editor",
            permissions: {
              manage_users: true,
              publish: true,
            },
          },
        ],
      }),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.message).toMatch(/open permissions/i);
  });

  it("requires translatable fields in multi-language spaces", async () => {
    const findings = await requireLanguagesRule.check(
      context({
        space: {
          ...baseSpace(),
          hasMultiLanguage: true,
          languages: [{ code: "en" }, { code: "de" }],
        },
        components: [
          component("page", { schema: { title: { type: "text", pos: 0, translatable: false } } }),
        ],
      }),
    );

    expect(findings).toHaveLength(1);
  });

  it("detects empty datasources", async () => {
    const findings = await noEmptyDatasourcesRule.check(
      context({
        datasources: [
          {
            id: 1,
            name: "Categories",
            slug: "categories",
            entries: [],
          },
        ],
      }),
    );

    expect(findings).toHaveLength(1);
  });

  it("requires datasource dimensions in multi-language spaces", async () => {
    const findings = await requireDatasourceDimensionRule.check(
      context({
        space: {
          ...baseSpace(),
          hasMultiLanguage: true,
          languages: [{ code: "en" }, { code: "de" }],
        },
        datasources: [
          {
            id: 1,
            name: "Categories",
            slug: "categories",
            dimensions: [],
          },
        ],
      }),
    );

    expect(findings).toHaveLength(1);
  });

  it("detects unconstrained asset fields", async () => {
    const findings = await noUnconstrainedAssetsRule.check(
      context({
        components: [component("page", { schema: { image: { type: "asset", pos: 0 } } })],
      }),
    );

    expect(findings).toHaveLength(1);
  });

  it("requires richtext toolbar curation", async () => {
    const findings = await requireRichtextToolbarRule.check(
      context({
        components: [component("article", { schema: { body: { type: "richtext", pos: 0 } } })],
      }),
    );

    expect(findings).toHaveLength(1);
  });

  it("detects unrestricted richtext fields", async () => {
    const findings = await noUnrestrictedRichtextRule.check(
      context({
        components: [
          component("article", {
            schema: {
              body: {
                type: "richtext",
                pos: 0,
                restrict_components: false,
              },
            },
          }),
        ],
      }),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe("error");
  });
});

function context(input: {
  space?: SpaceData;
  components?: Component[];
  datasources?: Datasource[];
  workflows?: Workflow[];
  spaceRoles?: SpaceRole[];
  options?: Record<string, unknown>;
}): RuleContext {
  return {
    space: input.space ?? baseSpace(),
    components: input.components ?? [],
    componentGroups: [],
    datasources: input.datasources,
    workflows: input.workflows,
    spaceRoles: input.spaceRoles,
    options: input.options ?? {},
    api: {
      async getSpace() {
        return baseSpace();
      },
      async getComponents() {
        return [];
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
    },
    settings: {},
    compareWith: {},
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
