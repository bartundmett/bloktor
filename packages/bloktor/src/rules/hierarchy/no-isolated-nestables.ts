import type { BloktorRuleDefinition, Finding } from "../../core/types.js";
import { collectReferencedComponents, toStringArray } from "../utils/storyblok.js";

const RULE_ID = "hierarchy/no-isolated-nestables";

const noIsolatedNestablesRule: BloktorRuleDefinition = {
  meta: {
    description: "Detect nestable components that are not referenced anywhere",
    category: "hierarchy",
    defaultSeverity: "error",
    fixable: "confirm",
    docs: {
      description:
        "Flags nestable components that cannot be inserted because no parent references them.",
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
    const referenced = collectReferencedComponents(components);

    const findings: Finding[] = [];

    for (const component of components) {
      if (ignored.has(component.name)) {
        continue;
      }

      if (!component.is_nestable || component.is_root) {
        continue;
      }

      if (referenced.has(component.name)) {
        continue;
      }

      findings.push({
        ruleId: RULE_ID,
        severity: "error",
        message: `Nestable component \"${component.name}\" is not referenced by any parent component.`,
        target: { type: "component", component: component.name },
        suggestion: "Reference it from a bloks whitelist or remove its nestable status.",
      });
    }

    return findings;
  },
};

export default noIsolatedNestablesRule;
