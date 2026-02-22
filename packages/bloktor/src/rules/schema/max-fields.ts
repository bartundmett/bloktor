import type { BloktorRuleDefinition, Finding } from "../../core/types.js";
import { toStringArray } from "../utils/storyblok.js";

const RULE_ID = "schema/max-fields";

const maxFieldsRule: BloktorRuleDefinition = {
  meta: {
    description: "Warn when a component defines too many fields",
    category: "schema",
    defaultSeverity: "warn",
    docs: {
      description:
        "Encourages smaller, focused components by warning when the field count exceeds a threshold.",
    },
    schema: [
      {
        type: "object",
        properties: {
          max: {
            type: "number",
            minimum: 1,
            maximum: 500,
            default: 25,
          },
          ignoreComponents: {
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
    const max = typeof options.max === "number" ? options.max : 25;
    const ignored = new Set(toStringArray(options.ignoreComponents));
    const findings: Finding[] = [];

    for (const component of components) {
      if (ignored.has(component.name)) {
        continue;
      }

      const fieldCount = Object.keys(component.schema).length;

      if (fieldCount <= max) {
        continue;
      }

      findings.push({
        ruleId: RULE_ID,
        severity: "warn",
        message: `Component \"${component.name}\" has ${fieldCount} fields (max allowed: ${max}).`,
        target: { type: "component", component: component.name },
        suggestion: "Split this component into smaller reusable components or tabs.",
      });
    }

    return findings;
  },
};

export default maxFieldsRule;
