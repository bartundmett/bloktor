import type { BloktorRuleDefinition, Finding } from "../../core/types.js";
import { toStringArray } from "../utils/storyblok.js";

const RULE_ID = "best-practice/require-blok-group";
const DEFAULT_GROUP = "General";

const requireBlokGroupRule: BloktorRuleDefinition = {
  meta: {
    description: "Warn when components are not assigned to a component group",
    category: "best-practice",
    defaultSeverity: "warn",
    fixable: "safe",
    docs: {
      description:
        "Grouping components improves editor orientation and long-term schema maintainability.",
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
          defaultGroup: {
            type: "string",
            default: DEFAULT_GROUP,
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

      if (component.component_group_uuid || component.component_group_name) {
        continue;
      }

      findings.push({
        ruleId: RULE_ID,
        severity: "warn",
        message: `Component "${component.name}" is not assigned to a component group.`,
        target: { type: "component", component: component.name },
        suggestion: "Assign the component to a meaningful group for editor navigation.",
      });
    }

    return findings;
  },
  async fix(finding) {
    if (finding.target.type !== "component") {
      return {
        applied: false,
        description: "Finding target is not a component.",
        operations: [],
      };
    }

    return {
      applied: false,
      description: `Assign component "${finding.target.component}" to group "${DEFAULT_GROUP}".`,
      operations: [
        { type: "create-group", name: DEFAULT_GROUP },
        {
          type: "assign-group",
          component: finding.target.component,
          group: DEFAULT_GROUP,
        },
      ],
    };
  },
};

export default requireBlokGroupRule;
