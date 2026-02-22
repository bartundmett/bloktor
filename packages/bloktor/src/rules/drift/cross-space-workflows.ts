import type { BloktorRuleDefinition, Finding, Workflow } from "../../core/types.js";

import { resolveDriftTarget } from "./utils.js";

const RULE_ID = "drift/cross-space-workflows";

const crossSpaceWorkflowsRule: BloktorRuleDefinition = {
  meta: {
    description: "Detect workflow drift between the current space and a reference space",
    category: "drift",
    defaultSeverity: "warn",
    docs: {
      description:
        "Compares workflow setup (names and assigned content types) against a reference space.",
    },
    schema: [
      {
        type: "object",
        properties: {
          target: { type: "string" },
          space: { type: "integer", minimum: 1 },
          maxFindings: { type: "integer", minimum: 1, maximum: 2000, default: 200 },
        },
        additionalProperties: false,
      },
    ],
  },
  requires: ["workflows"],
  async check({ workflows, api, options, compareWith }) {
    const maxFindings = typeof options.maxFindings === "number" ? options.maxFindings : 200;
    const targetResult = resolveDriftTarget(compareWith, options);

    if (targetResult.kind === "skip") {
      return [];
    }

    if (targetResult.kind === "error") {
      return [
        {
          ruleId: RULE_ID,
          severity: "warn",
          message: targetResult.message,
          target: { type: "space" },
          suggestion: "Define config.compareWith or pass rule options with a space id.",
        },
      ];
    }

    const target = targetResult.target;

    try {
      const sourceWorkflows = await api.getWorkflows(target.reference.space);
      const findings = compareWorkflows(
        sourceWorkflows,
        workflows ?? [],
        target.label,
        target.reference.space,
      );

      if (findings.length <= maxFindings) {
        return findings;
      }

      return [
        ...findings.slice(0, maxFindings),
        {
          ruleId: RULE_ID,
          severity: "warn",
          message: `Workflow drift output capped at ${maxFindings} findings.`,
          target: { type: "space" },
          suggestion: "Increase maxFindings in rule options to inspect full drift output.",
        },
      ];
    } catch (error) {
      return [
        {
          ruleId: RULE_ID,
          severity: "warn",
          message: `Unable to compare workflows against "${target.label}" (${target.reference.space}): ${toErrorMessage(error)}`,
          target: { type: "space" },
        },
      ];
    }
  },
};

export default crossSpaceWorkflowsRule;

function compareWorkflows(
  sourceWorkflows: Workflow[],
  targetWorkflows: Workflow[],
  targetLabel: string,
  targetSpace: number,
): Finding[] {
  const findings: Finding[] = [];
  const sourceByName = new Map(sourceWorkflows.map((workflow) => [workflow.name, workflow]));
  const targetByName = new Map(targetWorkflows.map((workflow) => [workflow.name, workflow]));
  const targetDescription = `"${targetLabel}" (${targetSpace})`;

  for (const [name, sourceWorkflow] of sourceByName) {
    const targetWorkflow = targetByName.get(name);

    if (!targetWorkflow) {
      findings.push({
        ruleId: RULE_ID,
        severity: "warn",
        message: `Workflow "${name}" exists in reference ${targetDescription} but is missing in the current space.`,
        target: { type: "space" },
        suggestion: "Add this workflow or intentionally remove it from the reference space.",
      });
      continue;
    }

    const sourceTypes = normalizeStringSet(sourceWorkflow.content_types ?? []);
    const targetTypes = normalizeStringSet(targetWorkflow.content_types ?? []);
    if (!setEquals(sourceTypes, targetTypes)) {
      findings.push({
        ruleId: RULE_ID,
        severity: "warn",
        message: `Workflow "${name}" content type assignments differ from reference ${targetDescription}.`,
        target: { type: "space" },
        suggestion: "Align workflow content type assignments across spaces.",
      });
    }
  }

  for (const [name] of targetByName) {
    if (sourceByName.has(name)) {
      continue;
    }

    findings.push({
      ruleId: RULE_ID,
      severity: "info",
      message: `Workflow "${name}" exists only in the current space (not in reference ${targetDescription}).`,
      target: { type: "space" },
      suggestion: "Review whether this workflow should exist in both spaces.",
    });
  }

  return findings;
}

function normalizeStringSet(items: string[]): Set<string> {
  return new Set(items.map((item) => item.trim().toLowerCase()).filter((item) => item.length > 0));
}

function setEquals<T>(left: Set<T>, right: Set<T>): boolean {
  if (left.size !== right.size) {
    return false;
  }

  for (const value of left) {
    if (!right.has(value)) {
      return false;
    }
  }

  return true;
}

function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
