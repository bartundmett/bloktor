import type { BloktorRuleDefinition, Finding } from "../../core/types.js";
import { toStringArray } from "../utils/storyblok.js";

const RULE_ID = "best-practice/no-single-field-bloks";

const noSingleFieldBloksRule: BloktorRuleDefinition = {
  meta: {
    description: "Detect wrapper components that contain only one meaningful field",
    category: "best-practice",
    defaultSeverity: "warn",
    docs: {
      description: "Single-field wrapper bloks often add complexity without clear editorial value.",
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
        },
        additionalProperties: false,
      },
    ],
  },
  requires: ["components"],
  async check({ components, options }) {
    const ignored = new Set(toStringArray(options.ignoreComponents));
    const findings: Finding[] = [];

    for (const component of components) {
      if (ignored.has(component.name)) {
        continue;
      }

      if (!component.is_nestable) {
        continue;
      }

      const meaningfulFields = Object.values(component.schema).filter(
        (field) => field.type !== "tab",
      );
      if (meaningfulFields.length !== 1) {
        continue;
      }

      findings.push({
        ruleId: RULE_ID,
        severity: "info",
        message: `Component "${component.name}" wraps only a single field.`,
        target: { type: "component", component: component.name },
        suggestion: "Review whether this wrapper component is necessary.",
      });
    }

    return findings;
  },
};

export default noSingleFieldBloksRule;
