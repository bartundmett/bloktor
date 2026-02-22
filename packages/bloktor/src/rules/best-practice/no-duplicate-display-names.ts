import type { BloktorRuleDefinition, Finding } from "../../core/types.js";

const RULE_ID = "best-practice/no-duplicate-display-names";

const noDuplicateDisplayNamesRule: BloktorRuleDefinition = {
  meta: {
    description: "Warn when multiple components share the same display name",
    category: "best-practice",
    defaultSeverity: "warn",
    fixable: "safe",
    docs: {
      description:
        "Duplicate display names confuse editors because different components look identical in UI pickers.",
    },
  },
  requires: ["components"],
  async check({ components }) {
    const byDisplayName = new Map<string, string[]>();

    for (const component of components) {
      const displayName = component.display_name.trim();
      if (!displayName) {
        continue;
      }

      const key = displayName.toLowerCase();
      if (!byDisplayName.has(key)) {
        byDisplayName.set(key, []);
      }
      byDisplayName.get(key)?.push(component.name);
    }

    const findings: Finding[] = [];

    for (const [displayNameKey, componentNames] of byDisplayName) {
      if (componentNames.length < 2) {
        continue;
      }

      for (const componentName of componentNames) {
        findings.push({
          ruleId: RULE_ID,
          severity: "warn",
          message: `Display name "${displayNameKey}" is duplicated by: ${componentNames.join(", ")}.`,
          target: { type: "component", component: componentName },
          suggestion: "Adjust display names so each component has a unique editor label.",
        });
      }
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

    const newDisplayName = `${humanize(finding.target.component)} (${finding.target.component})`;

    return {
      applied: false,
      description: `Set a unique display name for "${finding.target.component}".`,
      operations: [
        {
          type: "update-component",
          component: finding.target.component,
          changes: {
            display_name: newDisplayName,
          },
        },
      ],
    };
  },
};

export default noDuplicateDisplayNamesRule;

function humanize(value: string): string {
  return value
    .replace(/[_-]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (match) => match.toUpperCase());
}
