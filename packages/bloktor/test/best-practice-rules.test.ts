import { describe, expect, it } from "vitest";

import type {
  BloktorApiClient,
  Component,
  ComponentGroup,
  RuleContext,
} from "../src/core/types.js";
import groupRelatedFieldsRule from "../src/rules/best-practice/group-related-fields.js";
import noDuplicateDisplayNamesRule from "../src/rules/best-practice/no-duplicate-display-names.js";
import noEmptyGroupsRule from "../src/rules/best-practice/no-empty-groups.js";
import noSingleFieldBloksRule from "../src/rules/best-practice/no-single-field-bloks.js";
import noTextForRichtextRule from "../src/rules/best-practice/no-text-for-richtext.js";
import preferNestableForReuseRule from "../src/rules/best-practice/prefer-nestable-for-reuse.js";
import requireBlokGroupRule from "../src/rules/best-practice/require-blok-group.js";
import requireBlokMinMaxRule from "../src/rules/best-practice/require-blok-min-max.js";
import requireTabStructureRule from "../src/rules/best-practice/require-tab-structure.js";

describe("best-practice rules", () => {
  it("requires component groups for ungrouped components", async () => {
    const findings = await requireBlokGroupRule.check(
      context({
        components: [
          component("page", { is_root: true }),
          component("hero", { component_group_name: "Marketing", component_group_uuid: "group-1" }),
        ],
      }),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.target).toEqual({ type: "component", component: "page" });
  });

  it("detects empty component groups", async () => {
    const findings = await noEmptyGroupsRule.check(
      context({
        components: [
          component("page", { component_group_name: "Pages", component_group_uuid: "group-1" }),
        ],
        componentGroups: [
          {
            id: 1,
            uuid: "group-1",
            name: "Pages",
            parent_id: null,
            parent_uuid: null,
          },
          {
            id: 2,
            uuid: "group-2",
            name: "Unused",
            parent_id: null,
            parent_uuid: null,
          },
        ],
      }),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.target).toEqual({ type: "group", group: "Unused" });

    const fix = await noEmptyGroupsRule.fix?.(findings[0]!, {
      api: apiClient([]),
      space: baseSpace(),
      dryRun: true,
      confirm: async () => true,
    });

    expect(fix?.operations[0]).toEqual({
      type: "delete-group",
      group: "Unused",
    });
  });

  it("detects duplicate display names and provides a fix operation", async () => {
    const findings = await noDuplicateDisplayNamesRule.check(
      context({
        components: [
          component("hero_banner", { display_name: "Hero Banner" }),
          component("hero_small", { display_name: "Hero Banner" }),
        ],
      }),
    );

    expect(findings).toHaveLength(2);

    const fix = await noDuplicateDisplayNamesRule.fix?.(findings[0]!, {
      api: apiClient([]),
      space: baseSpace(),
      dryRun: true,
      confirm: async () => true,
    });

    expect(fix?.operations[0]?.type).toBe("update-component");
  });

  it("requires tab structure for large components", async () => {
    const findings = await requireTabStructureRule.check(
      context({
        components: [
          component("landing_page", {
            schema: {
              title: text(),
              subtitle: text(),
              teaser: text(),
            },
          }),
        ],
        options: { minFields: 3 },
      }),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.message).toMatch(/without tab structure/i);
  });

  it("requires min/max for bloks fields and offers update fix", async () => {
    const findings = await requireBlokMinMaxRule.check(
      context({
        components: [
          component("page", {
            schema: {
              body: bloks(["teaser"]),
            },
          }),
        ],
      }),
    );

    expect(findings).toHaveLength(1);

    const fix = await requireBlokMinMaxRule.fix?.(findings[0]!, {
      api: apiClient([]),
      space: baseSpace(),
      dryRun: true,
      confirm: async () => true,
    });

    expect(fix?.operations[0]).toEqual({
      type: "update-field",
      component: "page",
      field: "body",
      changes: {
        minimum: 0,
        maximum: 10,
      },
    });
  });

  it("flags single-field wrapper components", async () => {
    const findings = await noSingleFieldBloksRule.check(
      context({
        components: [component("teaser", { is_nestable: true, schema: { title: text() } })],
      }),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe("info");
  });

  it("suggests nestable for frequently referenced components", async () => {
    const findings = await preferNestableForReuseRule.check(
      context({
        components: [
          component("page", { is_root: true, schema: { body: bloks(["cta"]) } }),
          component("article", { is_root: true, schema: { body: bloks(["cta"]) } }),
          component("cta", { is_nestable: false }),
        ],
        options: { minReferences: 2 },
      }),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.target).toEqual({ type: "component", component: "cta" });
    expect(findings[0]?.severity).toBe("info");
  });

  it("suggests richtext for long text body fields", async () => {
    const findings = await noTextForRichtextRule.check(
      context({
        components: [
          component("article", {
            schema: {
              body: { type: "textarea", pos: 0 },
            },
          }),
        ],
      }),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.target).toEqual({ type: "field", component: "article", field: "body" });
    expect(findings[0]?.severity).toBe("info");
  });

  it("detects related field clusters without grouping", async () => {
    const findings = await groupRelatedFieldsRule.check(
      context({
        components: [
          component("article", {
            schema: {
              seo_title: text(),
              seo_description: text(),
              body: text(),
            },
          }),
        ],
        options: { minPrefixFields: 2 },
      }),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe("info");
  });
});

function context(input: {
  components: Component[];
  componentGroups?: ComponentGroup[];
  options?: Record<string, unknown>;
}): RuleContext {
  return {
    space: baseSpace(),
    components: input.components,
    componentGroups: input.componentGroups ?? [],
    options: input.options ?? {},
    api: apiClient(input.components, input.componentGroups ?? []),
    settings: {},
    compareWith: {},
  };
}

function baseSpace() {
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

function apiClient(
  components: Component[],
  componentGroups: ComponentGroup[] = [],
): BloktorApiClient {
  return {
    async getSpace() {
      return baseSpace();
    },
    async getComponents() {
      return components;
    },
    async getComponentGroups() {
      return componentGroups;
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

function bloks(componentWhitelist: string[]) {
  return {
    type: "bloks",
    pos: 0,
    component_whitelist: componentWhitelist,
  };
}

function text() {
  return {
    type: "text",
    pos: 0,
  };
}
