import type { BloktorRuleDefinition, Finding } from "../../core/types.js";
import { getBloksReferences, toStringArray } from "../utils/storyblok.js";

const RULE_ID = "best-practice/prefer-nestable-for-reuse";

const preferNestableForReuseRule: BloktorRuleDefinition = {
  meta: {
    description: "Suggest making frequently referenced components nestable",
    category: "best-practice",
    defaultSeverity: "warn",
    docs: {
      description:
        "Components referenced from multiple parents are often better modeled as explicit nestables.",
    },
    schema: [
      {
        type: "object",
        properties: {
          minReferences: {
            type: "number",
            minimum: 2,
            maximum: 50,
            default: 2,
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
    const minReferences = typeof options.minReferences === "number" ? options.minReferences : 2;
    const ignored = new Set(toStringArray(options.ignoreComponents));

    const refCount = new Map<string, number>();

    for (const component of components) {
      for (const field of Object.values(component.schema)) {
        for (const ref of getBloksReferences(field)) {
          refCount.set(ref, (refCount.get(ref) ?? 0) + 1);
        }
      }
    }

    const findings: Finding[] = [];

    for (const component of components) {
      if (ignored.has(component.name)) {
        continue;
      }

      if (component.is_nestable) {
        continue;
      }

      const references = refCount.get(component.name) ?? 0;
      if (references < minReferences) {
        continue;
      }

      findings.push({
        ruleId: RULE_ID,
        severity: "info",
        message: `Component "${component.name}" is reused ${references} times but is not marked nestable.`,
        target: { type: "component", component: component.name },
        suggestion: "Consider enabling is_nestable for reusable components.",
      });
    }

    return findings;
  },
};

export default preferNestableForReuseRule;
