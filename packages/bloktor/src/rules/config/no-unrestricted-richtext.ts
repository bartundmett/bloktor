import { minimatch } from "minimatch";

import type { BloktorRuleDefinition, Finding } from "../../core/types.js";
import { toStringArray } from "../utils/storyblok.js";

const RULE_ID = "config/no-unrestricted-richtext";

const noUnrestrictedRichtextRule: BloktorRuleDefinition = {
  meta: {
    description: "Disallow richtext fields with unrestricted embedded component access",
    category: "config",
    defaultSeverity: "error",
    fixable: "confirm",
    docs: {
      description: "Richtext fields should explicitly restrict allowed embedded components.",
    },
    schema: [
      {
        type: "object",
        properties: {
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
        if (field.type !== "richtext") {
          continue;
        }

        const fieldPath = `${component.name}.${fieldName}`;
        if (matchesAny(fieldPath, ignoreFields)) {
          continue;
        }

        const hasWhitelist =
          (field.component_whitelist ?? []).length > 0 ||
          (field.component_group_whitelist ?? []).length > 0;
        const isRestricted = field.restrict_components === true || hasWhitelist;

        if (isRestricted) {
          continue;
        }

        findings.push({
          ruleId: RULE_ID,
          severity: "error",
          message: `Richtext field \"${fieldPath}\" allows unrestricted embedded components.`,
          target: { type: "field", component: component.name, field: fieldName },
          suggestion: "Set restrict_components=true and define a component whitelist.",
        });
      }
    }

    return findings;
  },
};

export default noUnrestrictedRichtextRule;

function matchesAny(value: string, patterns: string[]): boolean {
  return patterns.some((pattern) =>
    minimatch(value, pattern, {
      dot: true,
      nocase: false,
    }),
  );
}
