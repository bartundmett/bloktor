import { describe, expect, it } from "vitest";

import { CHECK_REPORT_OUTPUT_SCHEMA, OUTPUT_SCHEMA_VERSION } from "../src/core/contracts.js";
import { formatJsonReport } from "../src/reporter/json.js";
import type { RunCheckResult } from "../src/core/runner.js";
import type { BloktorRuleDefinition } from "../src/core/types.js";

describe("formatJsonReport", () => {
  it("includes score and summary while keeping existing report fields", () => {
    const payload = JSON.parse(formatJsonReport(mockRunCheckResult())) as Record<string, unknown>;

    expect(payload.outputSchema).toBe(CHECK_REPORT_OUTPUT_SCHEMA);
    expect(payload.outputSchemaVersion).toBe(OUTPUT_SCHEMA_VERSION);

    expect(payload.score).toEqual({
      score: 58,
      label: "Needs work",
    });

    expect(payload.summary).toEqual({
      errors: 1,
      warnings: 2,
      info: 3,
      total: 6,
      activeRules: 1,
    });

    expect(payload.counts).toEqual({
      error: 1,
      warn: 2,
      info: 3,
    });

    expect(Array.isArray(payload.findings)).toBe(true);
    expect(Array.isArray(payload.activeRules)).toBe(true);
    expect(payload.space).toBeTruthy();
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
        ruleId: "schema/no-orphan-bloks",
        severity: "error",
        message: "Mock finding",
        target: { type: "space" },
      },
    ],
    counts: {
      error: 1,
      warn: 2,
      info: 3,
    },
    activeRules: [
      {
        id: "schema/no-orphan-bloks",
        definition,
        severity: "error",
        level: "error",
        options: [],
        source: "built-in",
      },
    ],
  };
}
