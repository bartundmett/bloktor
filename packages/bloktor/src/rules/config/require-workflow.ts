import type { BloktorRuleDefinition } from "../../core/types.js";

const RULE_ID = "config/require-workflow";

const requireWorkflowRule: BloktorRuleDefinition = {
  meta: {
    description: "Warn when no custom workflow is configured",
    category: "config",
    defaultSeverity: "warn",
    docs: {
      description:
        "Encourages teams to use explicit workflows for review and publishing quality control.",
    },
  },
  requires: ["workflows"],
  async check({ workflows }) {
    if ((workflows ?? []).length > 0) {
      return [];
    }

    return [
      {
        ruleId: RULE_ID,
        severity: "warn",
        message: "No custom workflow configured for this space.",
        target: { type: "space" },
        suggestion: "Define at least one workflow to support editorial review stages.",
      },
    ];
  },
};

export default requireWorkflowRule;
