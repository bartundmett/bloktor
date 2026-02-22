import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  loadConfig,
  mergeConfigs,
  normalizeConfig,
  parseInlineRuleOverride,
} from "../src/core/config.js";

describe("config merge", () => {
  it("replaces rule options instead of deep-merging them", () => {
    const merged = mergeConfigs(
      {
        rules: {
          "naming/component-convention": ["warn", { convention: "snake_case", allow: ["x"] }],
        },
      },
      {
        rules: {
          "naming/component-convention": ["error", { convention: "kebab-case" }],
        },
      },
    );

    expect(merged.rules?.["naming/component-convention"]).toEqual([
      "error",
      { convention: "kebab-case" },
    ]);
  });

  it("deep-merges settings", () => {
    const merged = mergeConfigs(
      {
        settings: {
          shopware: {
            productComponent: "product",
          },
        },
      },
      {
        settings: {
          shopware: {
            categoryComponent: "category",
          },
        },
      },
    );

    expect(merged.settings).toEqual({
      shopware: {
        productComponent: "product",
        categoryComponent: "category",
      },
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
      "schema/no-untyped-bloks": "error",
    });
    expect(parseInlineRuleOverride("schema/no-untyped-bloks=2")).toEqual({
      "schema/no-untyped-bloks": 2,
    });
  });

  it("resolves built-in preset extends in .bloktorrc.json", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-json-extends-"));

    await writeBloktorRc(cwd, {
      space: 1,
      extends: ["recommended"],
      rules: {
        "schema/max-fields": "off",
      },
    });

    const loaded = await loadConfig({ cwd });

    expect(loaded.config.rules["schema/no-orphan-bloks"]).toBe("error");
    expect(loaded.config.rules["schema/max-fields"]).toBe("off");
  });

  it("resolves package extends in .bloktorrc.json", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-json-package-"));

    await writeBloktorRc(cwd, {
      space: 1,
      extends: ["bloktor-config-recommended"],
    });

    const loaded = await loadConfig({ cwd });

    expect(loaded.config.rules["schema/no-untyped-bloks"]).toBe("error");
    expect(loaded.config.rules["naming/field-convention"]).toEqual([
      "warn",
      { convention: "snake_case" },
    ]);
  });

  it("rejects plugin usage in json extends chains", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-json-plugin-"));
    const pluginConfigPath = join(cwd, "plugin-config.mjs");

    await writeFile(
      pluginConfigPath,
      `export default {
  plugins: {
    custom: {
      meta: { name: "custom", version: "1.0.0" },
      rules: {}
    }
  }
};\n`,
      "utf8",
    );

    await writeBloktorRc(cwd, {
      space: 1,
      extends: ["./plugin-config.mjs"],
    });

    await expect(loadConfig({ cwd })).rejects.toThrow(
      /Plugin imports are not supported in \.bloktorrc\.json/,
    );
  });
});

async function writeBloktorRc(cwd: string, config: Record<string, unknown>) {
  const path = join(cwd, ".bloktorrc.json");
  await writeFile(path, JSON.stringify(config, null, 2), "utf8");
}
