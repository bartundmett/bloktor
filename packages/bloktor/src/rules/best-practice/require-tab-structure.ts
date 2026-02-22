import type { BloktorRuleDefinition, Finding } from "../../core/types.js";
import { toStringArray } from "../utils/storyblok.js";

const RULE_ID = "best-practice/require-tab-structure";

const requireTabStructureRule: BloktorRuleDefinition = {
  meta: {
    description: "Warn when large components do not use tab structure",
    category: "best-practice",
    defaultSeverity: "warn",
    docs: {
      description: "Large components should use tabs to keep the editor interface manageable.",
    },
    schema: [
      {
        type: "object",
        properties: {
          minFields: {
            type: "number",
            minimum: 1,
            maximum: 200,
            default: 12,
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
    const minFields = typeof options.minFields === "number" ? options.minFields : 12;
    const ignored = new Set(toStringArray(options.ignoreComponents));

    const findings: Finding[] = [];

    for (const component of components) {
      if (ignored.has(component.name)) {
        continue;
      }

      const fields = Object.values(component.schema);
      if (fields.length < minFields) {
        continue;
      }

      const hasTabs = fields.some((field) => field.type === "tab");
      if (hasTabs) {
        continue;
      }

      findings.push({
        ruleId: RULE_ID,
        severity: "warn",
        message: `Component "${component.name}" has ${fields.length} fields without tab structure.`,
        target: { type: "component", component: component.name },
        suggestion: "Use tabs to group large forms into manageable sections.",
      });
    }

    return findings;
  },
};

export default requireTabStructureRule;
