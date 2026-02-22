import { describe, expect, it } from "vitest";

import { compareComponentSchemas } from "../src/diff/comparator.js";
import type { Component } from "../src/core/types.js";

describe("compareComponentSchemas", () => {
  it("classifies added and removed components", () => {
    const result = compareComponentSchemas([component("page")], [component("article")]);

    expect(result.counts.breaking).toBe(1);
    expect(result.counts.safe).toBe(1);
    expect(result.changes.some((change) => change.kind === "component-removed")).toBe(true);
    expect(result.changes.some((change) => change.kind === "component-added")).toBe(true);
  });

  it("classifies field type changes as breaking", () => {
    const result = compareComponentSchemas(
      [component("page", { schema: { body: field("text") } })],
      [component("page", { schema: { body: field("richtext") } })],
    );

    expect(result.changes.some((change) => change.kind === "field-type-changed")).toBe(true);
    expect(result.counts.breaking).toBe(1);
  });

  it("detects probable field renames", () => {
    const result = compareComponentSchemas(
      [component("page", { schema: { headline: { type: "text", pos: 1 } } })],
      [component("page", { schema: { title: { type: "text", pos: 1 } } })],
    );

    expect(result.changes.some((change) => change.kind === "field-renamed")).toBe(true);
    expect(result.counts["probably-breaking"]).toBe(1);
  });

  it("classifies required flag additions as warning", () => {
    const result = compareComponentSchemas(
      [component("page", { schema: { title: { type: "text", pos: 0, required: false } } })],
      [component("page", { schema: { title: { type: "text", pos: 0, required: true } } })],
    );

    expect(result.changes.some((change) => change.kind === "field-required-added")).toBe(true);
    expect(result.counts.warning).toBe(1);
  });

  it("classifies restrictive whitelist changes as warning", () => {
    const result = compareComponentSchemas(
      [
        component("page", {
          schema: { body: { type: "bloks", pos: 0, component_whitelist: ["a", "b", "c"] } },
        }),
      ],
      [
        component("page", {
          schema: { body: { type: "bloks", pos: 0, component_whitelist: ["a"] } },
        }),
      ],
    );

    expect(result.changes.some((change) => change.kind === "field-whitelist-restricted")).toBe(
      true,
    );
    expect(result.counts.warning).toBe(1);
  });
});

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

function field(type: string) {
  return { type, pos: 0 };
}
