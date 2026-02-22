import { describe, expect, it } from "vitest";

import { formatMarkdownReport } from "../src/reporter/markdown.js";
import type { RunCheckResult } from "../src/core/runner.js";
import type { BloktorRuleDefinition } from "../src/core/types.js";

describe("formatMarkdownReport", () => {
  it("renders markdown using stable table format and escapes pipes", () => {
    const output = formatMarkdownReport(mockRunCheckResult());

    expect(output).toBe(
      [
        "# Bloktor Report",
        "",
        "- Space: Space (1)",
        "- Errors: 1",
        "- Warnings: 1",
        "- Infos: 0",
        "",
        "## Findings",
        "",
        "| Severity | Rule | Target | Message |",
        "|---|---|---|---|",
        "| warn | naming/field-convention | page.hero_title | Name contains \\| pipe |",
        "| error | hierarchy/require-root | space | No root component found. |",
      ].join("\n"),
    );
  });

  it("renders header and table even when findings are empty", () => {
    const result = mockRunCheckResult();
    result.findings = [];
    result.counts = {
      error: 0,
      warn: 0,
      info: 0,
    };

    const output = formatMarkdownReport(result);

    expect(output).toBe(
      [
        "# Bloktor Report",
        "",
        "- Space: Space (1)",
        "- Errors: 0",
        "- Warnings: 0",
        "- Infos: 0",
        "",
        "## Findings",
        "",
        "| Severity | Rule | Target | Message |",
        "|---|---|---|---|",
      ].join("\n"),
    );
  });
});

function mockRunCheckResult(): RunCheckResult {
  const definition: BloktorRuleDefinition = {
    meta: {
      description: "mock",
      category: "schema",
      defaultSeverity: "error",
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
        ruleId: "naming/field-convention",
        severity: "warn",
        message: "Name contains | pipe",
        target: { type: "field", component: "page", field: "hero_title" },
      },
      {
        ruleId: "hierarchy/require-root",
        severity: "error",
        message: "No root component found.",
        target: { type: "space" },
      },
    ],
    counts: {
      error: 1,
      warn: 1,
      info: 0,
    },
    activeRules: [
      {
        id: "hierarchy/require-root",
        definition,
        severity: "error",
        level: "error",
        options: [],
        source: "built-in",
      },
    ],
  };
}
