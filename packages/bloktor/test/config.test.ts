import { describe, expect, it } from "vitest";

import { mergeConfigs, normalizeConfig, parseInlineRuleOverride } from "../src/core/config.js";

describe("config merge", () => {
  it("replaces rule options instead of deep-merging them", () => {
    const merged = mergeConfigs(
      {
        rules: {
          "naming/component-convention": ["warn", { convention: "snake_case", allow: ["x"] }]
        }
      },
      {
        rules: {
          "naming/component-convention": ["error", { convention: "kebab-case" }]
        }
      }
    );

    expect(merged.rules?.["naming/component-convention"]).toEqual([
      "error",
      { convention: "kebab-case" }
    ]);
  });

  it("deep-merges settings", () => {
    const merged = mergeConfigs(
      {
        settings: {
          shopware: {
            productComponent: "product"
          }
        }
      },
      {
        settings: {
          shopware: {
            categoryComponent: "category"
          }
        }
      }
    );

    expect(merged.settings).toEqual({
      shopware: {
        productComponent: "product",
        categoryComponent: "category"
      }
    });
  });

  it("normalizes defaults", () => {
    const normalized = normalizeConfig({});

    expect(normalized.region).toBe("eu");
    expect(normalized.rules).toEqual({});
    expect(normalized.plugins).toEqual({});
    expect(normalized.ignore).toEqual([]);
  });

  it("parses inline rule overrides", () => {
    expect(parseInlineRuleOverride("schema/no-untyped-bloks=error")).toEqual({
      "schema/no-untyped-bloks": "error"
    });
    expect(parseInlineRuleOverride("schema/no-untyped-bloks=2")).toEqual({
      "schema/no-untyped-bloks": 2
    });
  });
});
