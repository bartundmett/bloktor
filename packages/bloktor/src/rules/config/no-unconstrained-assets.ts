import { minimatch } from "minimatch";

import type { BloktorRuleDefinition, Finding } from "../../core/types.js";
import { toStringArray } from "../utils/storyblok.js";

const RULE_ID = "config/no-unconstrained-assets";

const noUnconstrainedAssetsRule: BloktorRuleDefinition = {
  meta: {
    description: "Warn when asset fields have no file type or source restrictions",
    category: "config",
    defaultSeverity: "warn",
    fixable: "confirm",
    docs: {
      description: "Asset fields should define restrictions to avoid incompatible media uploads.",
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
        if (field.type !== "asset") {
          continue;
        }

        const fieldPath = `${component.name}.${fieldName}`;

        if (matchesAny(fieldPath, ignoreFields)) {
          continue;
        }

        const hasFileTypeRestrictions = (field.filetypes ?? []).length > 0;
        const hasSourceRestrictions =
          typeof field.restrict_type === "string" && field.restrict_type.length > 0;

        if (hasFileTypeRestrictions || hasSourceRestrictions) {
          continue;
        }

        findings.push({
          ruleId: RULE_ID,
          severity: "warn",
          message: `Asset field \"${fieldPath}\" has no upload restrictions.`,
          target: { type: "field", component: component.name, field: fieldName },
          suggestion: "Set filetypes and/or restrict_type to constrain accepted assets.",
        });
      }
    }

    return findings;
  },
};

export default noUnconstrainedAssetsRule;

function matchesAny(value: string, patterns: string[]): boolean {
  return patterns.some((pattern) =>
    minimatch(value, pattern, {
      dot: true,
      nocase: false,
    }),
  );
}
