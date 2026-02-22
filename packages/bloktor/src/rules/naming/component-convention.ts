import type { BloktorRuleDefinition, Finding } from "../../core/types.js";
import { isIgnored, matchesNamingConvention, normalizeConvention } from "../utils/naming.js";
import { toStringArray } from "../utils/storyblok.js";

const RULE_ID = "naming/component-convention";

const componentConventionRule: BloktorRuleDefinition = {
  meta: {
    description: "Enforce a naming convention for component keys",
    category: "naming",
    defaultSeverity: "warn",
    fixable: "migration",
    docs: {
      description:
        "Keeps component naming consistent to improve readability and reduce integration mistakes."
    },
    schema: [
      {
        type: "object",
        properties: {
          convention: {
            type: "string",
            enum: ["snake_case", "kebab-case", "camelCase", "PascalCase"],
            default: "snake_case"
          },
          ignoreComponents: {
            type: "array",
            items: { type: "string" },
            default: []
          }
        },
        additionalProperties: false
      }
    ]
  },
  requires: ["components"],
  async check({ components, options }) {
    const convention = normalizeConvention(options.convention, "snake_case");
    const ignoreComponents = toStringArray(options.ignoreComponents);

    const findings: Finding[] = [];

    for (const component of components) {
      if (isIgnored(component.name, ignoreComponents)) {
        continue;
      }

      if (matchesNamingConvention(component.name, convention)) {
        continue;
      }

      findings.push({
        ruleId: RULE_ID,
        severity: "warn",
        message: `Component \"${component.name}\" does not match ${convention}.`,
        target: { type: "component", component: component.name },
        suggestion: `Rename \"${component.name}\" to match ${convention}.`
      });
    }

    return findings;
  }
};

export default componentConventionRule;
