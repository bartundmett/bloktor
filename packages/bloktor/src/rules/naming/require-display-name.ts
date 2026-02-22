import type { BloktorRuleDefinition, Finding } from "../../core/types.js";

const RULE_ID = "naming/require-display-name";

const requireDisplayNameRule: BloktorRuleDefinition = {
  meta: {
    description: "Require display names on components",
    category: "naming",
    defaultSeverity: "warn",
    fixable: "safe",
    docs: {
      description:
        "Ensures components are clearly named for editors by requiring a display_name value."
    }
  },
  requires: ["components"],
  async check({ components }) {
    const findings: Finding[] = [];

    for (const component of components) {
      if (component.display_name.trim().length > 0) {
        continue;
      }

      findings.push({
        ruleId: RULE_ID,
        severity: "warn",
        message: `Component \"${component.name}\" is missing a display name.`,
        target: { type: "component", component: component.name },
        suggestion: `Set a readable display name for \"${component.name}\".`
      });
    }

    return findings;
  }
};

export default requireDisplayNameRule;
