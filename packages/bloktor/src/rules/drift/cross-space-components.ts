import { compareComponentSchemas } from "../../diff/comparator.js";
import type { BloktorRuleDefinition, Finding, SchemaDiffChange } from "../../core/types.js";

import { resolveDriftTarget, severityFromClassification } from "./utils.js";

const RULE_ID = "drift/cross-space-components";

const crossSpaceComponentsRule: BloktorRuleDefinition = {
  meta: {
    description: "Detect component schema drift between the current space and a reference space",
    category: "drift",
    defaultSeverity: "error",
    docs: {
      description:
        "Compares component definitions against a configured reference space to detect setup divergence.",
    },
    schema: [
      {
        type: "object",
        properties: {
          target: { type: "string" },
          space: { type: "integer", minimum: 1 },
          includeSafe: { type: "boolean", default: false },
          maxFindings: { type: "integer", minimum: 1, maximum: 2000, default: 200 },
        },
        additionalProperties: false,
      },
    ],
  },
  requires: ["components"],
  async check({ components, api, options, compareWith }) {
    const includeSafe = options.includeSafe === true;
    const maxFindings = typeof options.maxFindings === "number" ? options.maxFindings : 200;
    const targetResult = resolveDriftTarget(compareWith, options);

    if (targetResult.kind === "skip") {
      return [];
    }

    if (targetResult.kind === "error") {
      return [
        {
          ruleId: RULE_ID,
          severity: "error",
          message: targetResult.message,
          target: { type: "space" },
          suggestion: "Define config.compareWith or pass rule options with a space id.",
        },
      ];
    }

    const target = targetResult.target;

    try {
      const sourceComponents = await api.getComponents(target.reference.space);
      const diff = compareComponentSchemas(sourceComponents, components);
      const findings: Finding[] = [];

      for (const change of diff.changes) {
        if (!includeSafe && change.classification === "safe") {
          continue;
        }

        findings.push({
          ruleId: RULE_ID,
          severity: severityFromClassification(change.classification),
          message: `Component drift vs "${target.label}" (${target.reference.space}): ${change.message}`,
          target: findingTargetForChange(change),
          suggestion: suggestionForChange(change.classification),
        });

        if (findings.length >= maxFindings) {
          findings.push({
            ruleId: RULE_ID,
            severity: "warn",
            message: `Component drift output capped at ${maxFindings} findings.`,
            target: { type: "space" },
            suggestion: "Increase maxFindings in rule options to inspect full drift output.",
          });
          break;
        }
      }

      return findings;
    } catch (error) {
      return [
        {
          ruleId: RULE_ID,
          severity: "error",
          message: `Unable to compare against "${target.label}" (${target.reference.space}): ${toErrorMessage(error)}`,
          target: { type: "space" },
        },
      ];
    }
  },
};

export default crossSpaceComponentsRule;

function findingTargetForChange(change: SchemaDiffChange): Finding["target"] {
  if (change.component && change.field) {
    return {
      type: "field",
      component: change.component,
      field: change.field,
    };
  }

  if (change.component) {
    return {
      type: "component",
      component: change.component,
    };
  }

  return {
    type: "space",
  };
}

function suggestionForChange(classification: SchemaDiffChange["classification"]): string {
  if (classification === "breaking") {
    return "Align component schemas with the reference space before deployment.";
  }

  if (classification === "probably-breaking" || classification === "warning") {
    return "Review the drift and decide whether to sync this change across spaces.";
  }

  return "This is a non-breaking drift signal for visibility.";
}

function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
