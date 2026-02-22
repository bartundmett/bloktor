import type { BloktorRuleDefinition, Finding } from "../../core/types.js";
import { isIgnored } from "../utils/naming.js";
import { toStringArray } from "../utils/storyblok.js";

const RULE_ID = "naming/no-generic-names";

const DEFAULT_BLOCKED_NAMES = ["content", "item", "data", "module", "block", "test", "tmp"];

const noGenericNamesRule: BloktorRuleDefinition = {
  meta: {
    description: "Warn on generic component names that lack clear intent",
    category: "naming",
    defaultSeverity: "warn",
    docs: {
      description: "Discourages generic component keys so schemas communicate purpose directly.",
    },
    schema: [
      {
        type: "object",
        properties: {
          blocked: {
            type: "array",
            items: { type: "string" },
            default: DEFAULT_BLOCKED_NAMES,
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
    const blockedList = toStringArray(options.blocked);
    const blocked = new Set(
      (blockedList.length > 0 ? blockedList : DEFAULT_BLOCKED_NAMES).map((name) =>
        name.toLowerCase(),
      ),
    );
    const ignoreComponents = toStringArray(options.ignoreComponents);

    const findings: Finding[] = [];

    for (const component of components) {
      if (isIgnored(component.name, ignoreComponents)) {
        continue;
      }

      if (!blocked.has(component.name.toLowerCase())) {
        continue;
      }

      findings.push({
        ruleId: RULE_ID,
        severity: "warn",
        message: `Component \"${component.name}\" uses a generic name.`,
        target: { type: "component", component: component.name },
        suggestion: "Rename this component to a domain-specific, descriptive name.",
      });
    }

    return findings;
  },
};

export default noGenericNamesRule;
