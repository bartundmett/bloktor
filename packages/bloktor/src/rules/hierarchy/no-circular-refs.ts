import type { BloktorRuleDefinition, Finding } from "../../core/types.js";
import { buildComponentGraph, findCycles } from "../utils/storyblok.js";

const RULE_ID = "hierarchy/no-circular-refs";

const noCircularRefsRule: BloktorRuleDefinition = {
  meta: {
    description: "Detect circular component references through bloks fields",
    category: "hierarchy",
    defaultSeverity: "error",
    docs: {
      description:
        "Finds component reference cycles that can break editor UX and frontend assumptions.",
    },
  },
  requires: ["components"],
  async check({ components }) {
    const graph = buildComponentGraph(components);
    const cycles = findCycles(graph);

    const findings: Finding[] = cycles.map((cycle) => ({
      ruleId: RULE_ID,
      severity: "error",
      message: `Circular component reference detected: ${cycle.join(" -> ")}.`,
      target: { type: "component", component: cycle[0] ?? "unknown" },
      suggestion: "Remove at least one reference in the cycle to restore an acyclic hierarchy.",
    }));

    return findings;
  },
};

export default noCircularRefsRule;
