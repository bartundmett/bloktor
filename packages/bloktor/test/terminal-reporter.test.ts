import { describe, expect, it } from "vitest";

import { formatTerminalReport } from "../src/reporter/terminal.js";
import type { RunCheckResult } from "../src/core/runner.js";
import type { BloktorRuleDefinition } from "../src/core/types.js";

describe("formatTerminalReport", () => {
  it("renders findings, suggestions, config path, and summary using stable output format", () => {
    const output = formatTerminalReport(mockRunCheckResult());

    expect(output).toBe(
      [
        "Bloktor check for space Demo Space (42)",
        "Config: /tmp/bloktor.config.js",
        "",
        "[ERROR] schema/max-fields @ field:page.body: Too many fields.",
        "  suggestion: Reduce fields.",
        "",
        "[WARN] naming/require-display-name @ component:hero_banner: Missing display name.",
        "",
        "[INFO] config/no-empty-datasources @ datasource:labels: Datasource empty.",
        "",
        "Summary: 1 error(s), 1 warning(s), 1 info.",
      ].join("\n"),
    );
  });

  it("renders no findings message when report is empty", () => {
    const result = mockRunCheckResult();
    result.findings = [];
    result.counts = {
      error: 0,
      warn: 0,
      info: 0,
    };

    const output = formatTerminalReport(result);

    expect(output).toBe(
      [
        "Bloktor check for space Demo Space (42)",
        "Config: /tmp/bloktor.config.js",
        "",
        "No findings.",
        "Summary: 0 error(s), 0 warning(s), 0 info.",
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
    configPath: "/tmp/bloktor.config.js",
    config: {
      region: "eu",
      plugins: {},
      rules: {},
      settings: {},
      ignore: [],
      compareWith: {},
    },
    space: {
      id: 42,
      name: "Demo Space",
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
        target: { type: "field", component: "page", field: "body" },
        suggestion: "Reduce fields.",
      },
      {
        ruleId: "naming/require-display-name",
        severity: "warn",
        message: "Missing display name.",
        target: { type: "component", component: "hero_banner" },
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
        definition,
        severity: "error",
        level: "error",
        options: [],
        source: "built-in",
      },
    ],
  };
}
