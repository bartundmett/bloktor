import type { BloktorRuleDefinition, Finding } from "../../core/types.js";
import { toStringArray } from "../utils/storyblok.js";

const RULE_ID = "best-practice/no-empty-groups";

const noEmptyGroupsRule: BloktorRuleDefinition = {
  meta: {
    description: "Warn when component groups have no assigned components",
    category: "best-practice",
    defaultSeverity: "warn",
    fixable: "confirm",
    docs: {
      description:
        "Empty groups create noise in the editor sidebar and usually indicate stale setup.",
    },
    schema: [
      {
        type: "object",
        properties: {
          ignoreGroups: {
            type: "array",
            items: { type: "string" },
            default: [],
          },
        },
        additionalProperties: false,
      },
    ],
  },
  requires: ["componentGroups", "components"],
  async check({ componentGroups, components, options }) {
    const ignored = new Set(toStringArray(options.ignoreGroups));
    const usedGroupNames = new Set(
      components
        .map((component) => component.component_group_name)
        .filter((name): name is string => typeof name === "string" && name.length > 0),
    );
    const usedGroupUuids = new Set(
      components
        .map((component) => component.component_group_uuid)
        .filter((uuid): uuid is string => typeof uuid === "string" && uuid.length > 0),
    );

    const findings: Finding[] = [];

    for (const group of componentGroups) {
      if (ignored.has(group.name) || ignored.has(group.uuid)) {
        continue;
      }

      if (usedGroupNames.has(group.name) || usedGroupUuids.has(group.uuid)) {
        continue;
      }

      findings.push({
        ruleId: RULE_ID,
        severity: "warn",
        message: `Component group "${group.name}" has no assigned components.`,
        target: { type: "group", group: group.name },
        suggestion: "Assign components to this group or remove it if no longer needed.",
      });
    }

    return findings;
  },
  async fix(finding) {
    if (finding.target.type !== "group") {
      return {
        applied: false,
        description: "Finding target is not a component group.",
        operations: [],
      };
    }

    return {
      applied: false,
      description: `Delete empty component group "${finding.target.group}".`,
      operations: [
        {
          type: "delete-group",
          group: finding.target.group,
        },
      ],
    };
  },
};

export default noEmptyGroupsRule;
