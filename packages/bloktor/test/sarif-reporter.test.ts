import { describe, expect, it } from "vitest";

import { formatSarifReport } from "../src/reporter/sarif.js";
import type { RunCheckResult } from "../src/core/runner.js";
import type { BloktorRuleDefinition } from "../src/core/types.js";

describe("formatSarifReport", () => {
  it("emits SARIF 2.1.0 with rules and mapped severity levels", () => {
    const payload = JSON.parse(formatSarifReport(mockRunCheckResult())) as {
      version: string;
      runs: Array<{
        tool: { driver: { name: string; rules: Array<{ id: string }> } };
        results: Array<{ ruleId: string; level: string; message: { text: string } }>;
      }>;
    };

    expect(payload.version).toBe("2.1.0");
    expect(payload.runs).toHaveLength(1);
    expect(payload.runs[0]?.tool.driver.name).toBe("bloktor");
    expect(payload.runs[0]?.tool.driver.rules.map((rule) => rule.id)).toEqual([
      "schema/max-fields",
      "naming/require-display-name",
    ]);

    expect(payload.runs[0]?.results).toEqual([
      {
        ruleId: "schema/max-fields",
        level: "error",
        message: { text: "Too many fields." },
      },
      {
        ruleId: "naming/require-display-name",
        level: "warning",
        message: { text: "Missing display name." },
      },
      {
        ruleId: "config/no-empty-datasources",
        level: "note",
        message: { text: "Datasource empty." },
      },
    ]);
  });
});

function mockRunCheckResult(): RunCheckResult {
  const schemaRule: BloktorRuleDefinition = {
    meta: {
      description: "schema rule",
      category: "schema",
      defaultSeverity: "error",
    },
    requires: ["components"],
    async check() {
      return [];
    },
  };

  const namingRule: BloktorRuleDefinition = {
    meta: {
      description: "naming rule",
      category: "naming",
      defaultSeverity: "warn",
    },
    requires: ["components"],
    async check() {
      return [];
    },
  };

  return {
    configPath: null,
    config: {
      region: "eu",
      plugins: {},
      rules: {},
      settings: {},
      ignore: [],
      compareWith: {},
    },
    space: {
      id: 1,
      name: "Space",
      region: "eu",
      languages: [{ code: "en" }],
      defaultLanguage: "en",
      hasMultiLanguage: false,
      plan: "enterprise",
    },
    findings: [
      {
        ruleId: "schema/max-fields",
        severity: "error",
        message: "Too many fields.",
        target: { type: "space" },
      },
      {
        ruleId: "naming/require-display-name",
        severity: "warn",
        message: "Missing display name.",
        target: { type: "component", component: "hero" },
      },
      {
        ruleId: "config/no-empty-datasources",
        severity: "info",
        message: "Datasource empty.",
        target: { type: "datasource", datasource: "labels" },
      },
    ],
    counts: {
      error: 1,
      warn: 1,
      info: 1,
    },
    activeRules: [
      {
        id: "schema/max-fields",
        definition: schemaRule,
        severity: "error",
        level: "error",
        options: [],
        source: "built-in",
      },
      {
        id: "naming/require-display-name",
        definition: namingRule,
        severity: "warn",
        level: "warn",
        options: [],
        source: "built-in",
      },
    ],
  };
}
