import { minimatch } from "minimatch";

import type { BloktorRuleDefinition, Finding } from "../../core/types.js";
import { toStringArray } from "../utils/storyblok.js";

const RULE_ID = "config/require-richtext-toolbar";

const requireRichtextToolbarRule: BloktorRuleDefinition = {
  meta: {
    description: "Warn when richtext fields have no curated toolbar configuration",
    category: "config",
    defaultSeverity: "warn",
    fixable: "confirm",
    docs: {
      description:
        "Richtext fields should use curated toolbar options instead of unrestricted defaults."
    },
    schema: [
      {
        type: "object",
        properties: {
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
    const ignoreFields = toStringArray(options.ignoreFields);
    const findings: Finding[] = [];

    for (const component of components) {
      for (const [fieldName, field] of Object.entries(component.schema)) {
        if (field.type !== "richtext") {
          continue;
        }

        const fieldPath = `${component.name}.${fieldName}`;
        if (matchesAny(fieldPath, ignoreFields)) {
          continue;
        }

        if (field.custom_toolbar === true && (field.toolbar ?? []).length > 0) {
          continue;
        }

        findings.push({
          ruleId: RULE_ID,
          severity: "warn",
          message: `Richtext field \"${fieldPath}\" has no curated toolbar configured.`,
          target: { type: "field", component: component.name, field: fieldName },
          suggestion: "Enable custom_toolbar and define a toolbar option list."
        });
      }
    }

    return findings;
  }
};

export default requireRichtextToolbarRule;

function matchesAny(value: string, patterns: string[]): boolean {
  return patterns.some((pattern) =>
    minimatch(value, pattern, {
      dot: true,
      nocase: false
    })
  );
}
