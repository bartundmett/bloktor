import { minimatch } from "minimatch";

import type { BloktorRuleDefinition, Finding } from "../../core/types.js";
import { isIgnored, matchesNamingConvention, normalizeConvention } from "../utils/naming.js";
import { toStringArray } from "../utils/storyblok.js";

const RULE_ID = "naming/field-convention";

const fieldConventionRule: BloktorRuleDefinition = {
  meta: {
    description: "Enforce a naming convention for field keys",
    category: "naming",
    defaultSeverity: "warn",
    fixable: "migration",
    docs: {
      description:
        "Keeps field keys consistent across components to simplify downstream use in frontend and integrations."
    },
    schema: [
      {
        type: "object",
        properties: {
          convention: {
            type: "string",
            enum: ["snake_case", "kebab-case", "camelCase", "PascalCase"],
            default: "snake_case"
          },
          ignoreComponents: {
            type: "array",
            items: { type: "string" },
            default: []
          },
          ignoreFields: {
            type: "array",
            items: { type: "string" },
            default: []
          }
        },
        additionalProperties: false
      }
    ]
  },
  requires: ["components"],
  async check({ components, options }) {
    const convention = normalizeConvention(options.convention, "snake_case");
    const ignoreComponents = toStringArray(options.ignoreComponents);
    const ignoreFields = toStringArray(options.ignoreFields);

    const findings: Finding[] = [];

    for (const component of components) {
      if (isIgnored(component.name, ignoreComponents)) {
        continue;
      }

      for (const fieldName of Object.keys(component.schema)) {
        const fieldPath = `${component.name}.${fieldName}`;

        if (matchesAny(fieldPath, ignoreFields)) {
          continue;
        }

        if (matchesNamingConvention(fieldName, convention)) {
          continue;
        }

        findings.push({
          ruleId: RULE_ID,
          severity: "warn",
          message: `Field \"${fieldPath}\" does not match ${convention}.`,
          target: { type: "field", component: component.name, field: fieldName },
          suggestion: `Rename \"${fieldName}\" to match ${convention}.`
        });
      }
    }

    return findings;
  }
};

export default fieldConventionRule;

function matchesAny(value: string, patterns: string[]): boolean {
  return patterns.some((pattern) =>
    minimatch(value, pattern, {
      dot: true,
      nocase: false
    })
  );
}
