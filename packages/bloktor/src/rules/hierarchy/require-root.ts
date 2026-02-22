import type { BloktorRuleDefinition } from "../../core/types.js";

const RULE_ID = "hierarchy/require-root";

const requireRootRule: BloktorRuleDefinition = {
  meta: {
    description: "Require at least one root component",
    category: "hierarchy",
    defaultSeverity: "error",
    docs: {
      description:
        "Ensures a space has at least one root component so stories can start from a valid entry schema.",
    },
  },
  requires: ["components"],
  async check({ components }) {
    const hasRoot = components.some((component) => component.is_root);

    if (hasRoot) {
      return [];
    }

    return [
      {
        ruleId: RULE_ID,
        severity: "error",
        message: "No root component found in this space.",
        target: { type: "space" },
        suggestion: "Mark at least one component as root (is_root=true).",
      },
    ];
  },
};

export default requireRootRule;
