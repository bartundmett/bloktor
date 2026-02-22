import { minimatch } from "minimatch";

import type { BloktorRuleDefinition, Finding } from "../../core/types.js";
import { toStringArray } from "../utils/storyblok.js";

const RULE_ID = "best-practice/require-blok-min-max";

const requireBlokMinMaxRule: BloktorRuleDefinition = {
  meta: {
    description: "Warn when bloks fields do not define minimum and maximum",
    category: "best-practice",
    defaultSeverity: "warn",
    fixable: "confirm",
    docs: {
      description: "Bloks fields should define limits to avoid uncontrolled content structures.",
    },
    schema: [
      {
        type: "object",
        properties: {
          defaultMin: {
            type: "number",
            minimum: 0,
            maximum: 100,
            default: 0,
          },
          defaultMax: {
            type: "number",
            minimum: 1,
            maximum: 100,
            default: 10,
          },
          ignoreFields: {
            type: "array",
            items: { type: "string" },
            default: [],
          },
        },
        additionalProperties: false,
      },
    ],
  },
  requires: ["components"],
  async check({ components, options }) {
    const ignoreFields = toStringArray(options.ignoreFields);
    const findings: Finding[] = [];

    for (const component of components) {
      for (const [fieldName, field] of Object.entries(component.schema)) {
        if (field.type !== "bloks") {
          continue;
        }

        const fieldPath = `${component.name}.${fieldName}`;
        if (matchesAny(fieldPath, ignoreFields)) {
          continue;
        }

        const hasMin = typeof field.minimum === "number";
        const hasMax = typeof field.maximum === "number";

        if (hasMin && hasMax) {
          continue;
        }

        findings.push({
          ruleId: RULE_ID,
          severity: "warn",
          message: `Bloks field "${fieldPath}" is missing min/max constraints.`,
          target: { type: "field", component: component.name, field: fieldName },
          suggestion: "Set both minimum and maximum to guide editorial structure.",
        });
      }
    }

    return findings;
  },
  async fix(finding) {
    if (finding.target.type !== "field") {
      return {
        applied: false,
        description: "Finding target is not a field.",
        operations: [],
      };
    }

    return {
      applied: false,
      description: `Set min/max defaults on "${finding.target.component}.${finding.target.field}".`,
      operations: [
        {
          type: "update-field",
          component: finding.target.component,
          field: finding.target.field,
          changes: {
            minimum: 0,
            maximum: 10,
          },
        },
      ],
    };
  },
};

export default requireBlokMinMaxRule;

function matchesAny(value: string, patterns: string[]): boolean {
  return patterns.some((pattern) =>
    minimatch(value, pattern, {
      dot: true,
      nocase: false,
    }),
  );
}
