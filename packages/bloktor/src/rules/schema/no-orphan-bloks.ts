import type { BloktorRuleDefinition, Finding } from "../../core/types.js";
import { collectReferencedComponents, toStringArray } from "../utils/storyblok.js";

const RULE_ID = "schema/no-orphan-bloks";

const noOrphanBloksRule: BloktorRuleDefinition = {
  meta: {
    description: "Detect components that are neither root nor referenced by bloks fields",
    category: "schema",
    defaultSeverity: "error",
    fixable: "confirm",
    docs: {
      description:
        "Flags components that cannot be reached through root schemas or bloks references.",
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

      if (component.is_root) {
        continue;
      }

      if (referenced.has(component.name)) {
        continue;
      }

      findings.push({
        ruleId: RULE_ID,
        severity: "error",
        message: `Component \"${component.name}\" is not root and is not referenced by any bloks field.`,
        target: { type: "component", component: component.name },
        suggestion:
          "Either reference this component from a bloks whitelist, mark it as root, or remove it.",
      });
    }

    return findings;
  },
};

export default noOrphanBloksRule;
