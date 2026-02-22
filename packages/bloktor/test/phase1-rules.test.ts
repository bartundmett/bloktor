import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { runCheck } from "../src/core/runner.js";
import type { BloktorApiClient, Component, RuleContext } from "../src/core/types.js";
import noCircularRefsRule from "../src/rules/hierarchy/no-circular-refs.js";
import maxNestingDepthRule from "../src/rules/hierarchy/max-nesting-depth.js";
import noIsolatedNestablesRule from "../src/rules/hierarchy/no-isolated-nestables.js";
import componentConventionRule from "../src/rules/naming/component-convention.js";
import fieldConventionRule from "../src/rules/naming/field-convention.js";
import noGenericNamesRule from "../src/rules/naming/no-generic-names.js";
import maxFieldsRule from "../src/rules/schema/max-fields.js";
import noDeprecatedFieldsRule from "../src/rules/schema/no-deprecated-fields.js";
import noOrphanBloksRule from "../src/rules/schema/no-orphan-bloks.js";
import noRedundantFieldsRule from "../src/rules/schema/no-redundant-fields.js";
import noUntypedBloksRule from "../src/rules/schema/no-untyped-bloks.js";

describe("phase 1 built-in rules", () => {
  it("detects orphan components", async () => {
    const findings = await noOrphanBloksRule.check(
      context({
        components: [
          component("page", { is_root: true, schema: { body: bloks(["teaser"]) } }),
          component("teaser"),
          component("orphan"),
        ],
      }),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.target).toEqual({ type: "component", component: "orphan" });
  });

  it("detects unconstrained bloks fields", async () => {
    const findings = await noUntypedBloksRule.check(
      context({
        components: [
          component("page", { is_root: true, schema: { body: { type: "bloks", pos: 0 } } }),
        ],
      }),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.target).toEqual({ type: "field", component: "page", field: "body" });
  });

  it("detects deprecated field types", async () => {
    const findings = await noDeprecatedFieldsRule.check(
      context({
        components: [
          component("page", {
            is_root: true,
            schema: { legacy_body: { type: "markdown", pos: 0 } },
          }),
        ],
      }),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.message).toMatch(/deprecated type/i);
  });

  it("warns when component has too many fields", async () => {
    const findings = await maxFieldsRule.check(
      context({
        components: [
          component("page", {
            is_root: true,
            schema: {
              a: text(),
              b: text(),
              c: text(),
            },
          }),
        ],
        options: { max: 2 },
      }),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.message).toMatch(/max allowed: 2/);
  });

  it("reports redundant fields as info", async () => {
    const findings = await noRedundantFieldsRule.check(
      context({
        components: [
          component("a", { schema: { title: text() } }),
          component("b", { schema: { title: text() } }),
          component("c", { schema: { title: text() } }),
        ],
        options: { minOccurrences: 3 },
      }),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe("info");
  });

  it("detects circular references", async () => {
    const findings = await noCircularRefsRule.check(
      context({
        components: [
          component("a", { is_root: true, schema: { body: bloks(["b"]) } }),
          component("b", { schema: { body: bloks(["a"]) } }),
        ],
      }),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.message).toMatch(/circular/i);
  });

  it("warns when nesting depth exceeds limit", async () => {
    const findings = await maxNestingDepthRule.check(
      context({
        components: [
          component("a", { is_root: true, schema: { body: bloks(["b"]) } }),
          component("b", { schema: { body: bloks(["c"]) } }),
          component("c"),
        ],
        options: { max: 1 },
      }),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.message).toMatch(/exceeding configured limit 1/i);
  });

  it("detects isolated nestable components", async () => {
    const findings = await noIsolatedNestablesRule.check(
      context({
        components: [
          component("page", { is_root: true }),
          component("teaser", { is_nestable: true }),
        ],
      }),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.target).toEqual({ type: "component", component: "teaser" });
  });

  it("enforces component naming convention", async () => {
    const findings = await componentConventionRule.check(
      context({
        components: [component("hero-banner", { is_root: true })],
        options: { convention: "snake_case" },
      }),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.message).toMatch(/does not match snake_case/i);
  });

  it("enforces field naming convention", async () => {
    const findings = await fieldConventionRule.check(
      context({
        components: [
          component("page", {
            is_root: true,
            schema: { heroTitle: text() },
          }),
        ],
        options: { convention: "snake_case" },
      }),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.target).toEqual({ type: "field", component: "page", field: "heroTitle" });
  });

  it("warns on generic component names", async () => {
    const findings = await noGenericNamesRule.check(
      context({
        components: [component("content", { is_root: true })],
      }),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.message).toMatch(/generic name/i);
  });

  it("uses recommended built-in rules when no config file exists", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-no-config-"));

    const result = await runCheck({
      cwd,
      spaceId: 1,
      apiClient: apiClient([
        component("page", {
          is_root: true,
          is_nestable: false,
          display_name: "Page",
          schema: {
            body: {
              ...bloks(["teaser"]),
              description: "Main body",
            },
          },
        }),
        component("teaser", {
          display_name: "Teaser",
          schema: {
            title: { ...text(), description: "Title" },
          },
        }),
      ]),
    });

    expect(result.activeRules.length).toBeGreaterThanOrEqual(39);
    expect(result.activeRules.some((rule) => rule.id === "schema/no-untyped-bloks")).toBe(true);
    expect(result.activeRules.some((rule) => rule.id === "config/require-workflow")).toBe(true);
  });
});

function context(input: {
  components: Component[];
  options?: Record<string, unknown>;
}): RuleContext {
  return {
    space: {
      id: 1,
      name: "Space",
      region: "eu",
      languages: [{ code: "en" }],
      defaultLanguage: "en",
      hasMultiLanguage: false,
      plan: "enterprise",
    },
    components: input.components,
    componentGroups: [],
    options: input.options ?? {},
    api: apiClient(input.components),
    settings: {},
    compareWith: {},
  };
}

function apiClient(components: Component[]): BloktorApiClient {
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
