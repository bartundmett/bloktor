import { minimatch } from "minimatch";

import type { BloktorRuleDefinition, Finding } from "../../core/types.js";
import { hasBloksWhitelist, toStringArray } from "../utils/storyblok.js";

const RULE_ID = "schema/no-untyped-bloks";

const noUntypedBloksRule: BloktorRuleDefinition = {
  meta: {
    description: "Require explicit whitelists on bloks fields",
    category: "schema",
    defaultSeverity: "error",
    fixable: "confirm",
    docs: {
      description:
        "Prevents unconstrained bloks fields by requiring component or component-group whitelists.",
    },
    schema: [
      {
        type: "object",
        properties: {
          ignoreComponents: {
            type: "array",
            items: { type: "string" },
            default: [],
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
    const ignoredComponents = new Set(toStringArray(options.ignoreComponents));
    const ignoredFields = toStringArray(options.ignoreFields);
    const findings: Finding[] = [];

    for (const component of components) {
      if (ignoredComponents.has(component.name)) {
        continue;
      }

      for (const [fieldName, field] of Object.entries(component.schema)) {
        if (field.type !== "bloks") {
          continue;
        }

        const fieldPath = `${component.name}.${fieldName}`;
        if (matchesAny(fieldPath, ignoredFields)) {
          continue;
        }

        if (hasBloksWhitelist(field)) {
          continue;
        }

        findings.push({
          ruleId: RULE_ID,
          severity: "error",
          message: `Bloks field \"${fieldPath}\" has no component whitelist.`,
          target: { type: "field", component: component.name, field: fieldName },
          suggestion:
            "Set component_whitelist or component_group_whitelist to constrain insertable components.",
        });
      }
    }

    return findings;
  },
};

export default noUntypedBloksRule;

function matchesAny(value: string, patterns: string[]): boolean {
  return patterns.some((pattern) =>
    minimatch(value, pattern, {
      dot: true,
      nocase: false,
    }),
  );
}
