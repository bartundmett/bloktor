import { describe, expect, it } from "vitest";

import type { Component, RuleContext, SpaceData } from "../src/core/types.js";
import requireRootRule from "../src/rules/hierarchy/require-root.js";
import requireDisplayNameRule from "../src/rules/naming/require-display-name.js";

describe("rule gap coverage", () => {
  it("require-root reports missing root components", async () => {
    const findings = await requireRootRule.check(
      context([component("page", { is_root: false }), component("teaser", { is_root: false })]),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.ruleId).toBe("hierarchy/require-root");
    expect(findings[0]?.severity).toBe("error");
  });

  it("require-root passes when at least one root exists", async () => {
    const findings = await requireRootRule.check(
      context([component("page", { is_root: true }), component("teaser", { is_root: false })]),
    );

    expect(findings).toHaveLength(0);
  });

  it("require-display-name flags empty display_name and returns safe fix", async () => {
    const findings = await requireDisplayNameRule.check(
      context([
        component("hero_banner", { display_name: "" }),
        component("teaser", { display_name: "Teaser" }),
      ]),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.ruleId).toBe("naming/require-display-name");
    expect(findings[0]?.target).toEqual({ type: "component", component: "hero_banner" });

    const fix = await requireDisplayNameRule.fix?.(findings[0]!, {
      api: context([]).api,
      space: baseSpace(),
      dryRun: true,
      confirm: async () => true,
    });

    expect(fix?.operations).toEqual([
      {
        type: "update-component",
        component: "hero_banner",
        changes: {
          display_name: "Hero Banner",
        },
      },
    ]);
  });
});

function context(components: Component[]): RuleContext {
  return {
    space: baseSpace(),
    components,
    componentGroups: [],
    options: {},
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
