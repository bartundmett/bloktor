import Ajv from "ajv";
import { describe, expect, it } from "vitest";

import { CHECK_REPORT_OUTPUT_SCHEMA, OUTPUT_SCHEMA_VERSION } from "../src/core/contracts.js";
import { formatJsonReport } from "../src/reporter/json.js";
import type { RunCheckResult } from "../src/core/runner.js";
import type { BloktorRuleDefinition } from "../src/core/types.js";

const CHECK_REPORT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "outputSchema",
    "outputSchemaVersion",
    "score",
    "summary",
    "space",
    "counts",
    "findings",
    "activeRules",
  ],
  properties: {
    outputSchema: { const: CHECK_REPORT_OUTPUT_SCHEMA },
    outputSchemaVersion: { const: OUTPUT_SCHEMA_VERSION },
    score: {
      type: "object",
      additionalProperties: false,
      required: ["score", "label"],
      properties: {
        score: { type: "number", minimum: 0, maximum: 100 },
        label: { enum: ["Excellent", "Good", "Needs work", "Critical"] },
      },
    },
    summary: {
      type: "object",
      additionalProperties: false,
      required: ["errors", "warnings", "info", "total", "activeRules"],
      properties: {
        errors: { type: "integer", minimum: 0 },
        warnings: { type: "integer", minimum: 0 },
        info: { type: "integer", minimum: 0 },
        total: { type: "integer", minimum: 0 },
        activeRules: { type: "integer", minimum: 0 },
      },
    },
    space: {
      type: "object",
      required: [
        "id",
        "name",
        "region",
        "languages",
        "defaultLanguage",
        "hasMultiLanguage",
        "plan",
      ],
      properties: {
        id: { type: "integer", minimum: 1 },
        name: { type: "string", minLength: 1 },
        region: { type: "string", minLength: 1 },
        domain: { type: "string" },
        environments: { type: "array" },
        languages: {
          type: "array",
          items: {
            type: "object",
            required: ["code"],
            properties: {
              code: { type: "string", minLength: 1 },
            },
            additionalProperties: true,
          },
        },
        defaultLanguage: { type: "string", minLength: 1 },
        hasMultiLanguage: { type: "boolean" },
        plan: { type: "string", minLength: 1 },
      },
      additionalProperties: true,
    },
    counts: {
      type: "object",
      additionalProperties: false,
      required: ["error", "warn", "info"],
      properties: {
        error: { type: "integer", minimum: 0 },
        warn: { type: "integer", minimum: 0 },
        info: { type: "integer", minimum: 0 },
      },
    },
    findings: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["ruleId", "severity", "message", "target"],
        properties: {
          ruleId: { type: "string", minLength: 1 },
          severity: { enum: ["error", "warn", "info"] },
          message: { type: "string", minLength: 1 },
          suggestion: { type: "string" },
          docs: { type: "string" },
          impact: {
            type: "object",
            additionalProperties: false,
            required: ["storiesUsing"],
            properties: {
              storiesUsing: { type: "integer", minimum: 0 },
            },
          },
          target: {
            oneOf: [
              {
                type: "object",
                additionalProperties: false,
                required: ["type"],
                properties: {
                  type: { const: "space" },
                },
              },
              {
                type: "object",
                additionalProperties: false,
                required: ["type", "component"],
                properties: {
                  type: { const: "component" },
                  component: { type: "string", minLength: 1 },
                },
              },
              {
                type: "object",
                additionalProperties: false,
                required: ["type", "component", "field"],
                properties: {
                  type: { const: "field" },
                  component: { type: "string", minLength: 1 },
                  field: { type: "string", minLength: 1 },
                },
              },
              {
                type: "object",
                additionalProperties: false,
                required: ["type", "group"],
                properties: {
                  type: { const: "group" },
                  group: { type: "string", minLength: 1 },
                },
              },
              {
                type: "object",
                additionalProperties: false,
                required: ["type", "datasource"],
                properties: {
                  type: { const: "datasource" },
                  datasource: { type: "string", minLength: 1 },
                },
              },
            ],
          },
        },
      },
    },
    activeRules: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "level", "source"],
        properties: {
          id: { type: "string", minLength: 1 },
          level: {
            oneOf: [{ enum: ["off", "warn", "error"] }, { enum: [0, 1, 2] }],
          },
          source: { enum: ["built-in", "plugin"] },
          pluginName: { type: "string" },
          pluginNamespace: { type: "string" },
        },
      },
    },
  },
} as const;

describe("formatJsonReport schema compliance", () => {
  it("matches the check-report contract schema", () => {
    const payload = JSON.parse(formatJsonReport(mockRunCheckResult())) as unknown;
    const ajv = new Ajv({
      allErrors: true,
      strict: false,
    });
    const validate = ajv.compile(CHECK_REPORT_SCHEMA);

    const isValid = validate(payload);
    if (!isValid) {
      throw new Error(ajv.errorsText(validate.errors, { separator: "\n" }));
    }

    expect(isValid).toBe(true);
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
