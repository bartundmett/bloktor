import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import Ajv from "ajv";
import { describe, expect, it } from "vitest";

import { formatSarifReport } from "../src/reporter/sarif.js";
import type { RunCheckResult } from "../src/core/runner.js";
import type { BloktorRuleDefinition } from "../src/core/types.js";

const schemaPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "fixtures",
  "sarif-2.1.0.schema.json",
);
const sarifSchema = JSON.parse(readFileSync(schemaPath, "utf8")) as object;

describe("formatSarifReport schema compliance", () => {
  it("matches the official SARIF 2.1.0 schema", () => {
    const payload = JSON.parse(formatSarifReport(mockRunCheckResult())) as unknown;
    const ajv = new Ajv({
      allErrors: true,
      strict: false,
      validateFormats: false,
    });
    const validate = ajv.compile(sarifSchema);

    const isValid = validate(payload);
    if (!isValid) {
      throw new Error(ajv.errorsText(validate.errors, { separator: "\n" }));
    }

    expect(isValid).toBe(true);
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
