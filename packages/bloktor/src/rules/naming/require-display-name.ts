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
        "Ensures components are clearly named for editors by requiring a display_name value.",
    },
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
        suggestion: `Set a readable display name for \"${component.name}\".`,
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

    const displayName = humanizeComponentName(finding.target.component);

    return {
      applied: false,
      description: `Set display name for component "${finding.target.component}" to "${displayName}".`,
      operations: [
        {
          type: "update-component",
          component: finding.target.component,
          changes: {
            display_name: displayName,
          },
        },
      ],
    };
  },
};

export default requireDisplayNameRule;

function humanizeComponentName(name: string): string {
  return name
    .replace(/[_-]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\b\w/g, (match) => match.toUpperCase());
}
