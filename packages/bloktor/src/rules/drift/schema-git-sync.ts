import { compareComponentSchemas } from "../../diff/comparator.js";
import type { BloktorRuleDefinition, Finding, SchemaDiffChange } from "../../core/types.js";

import { resolveComponentBaseline } from "./component-baseline.js";
import { severityFromClassification } from "./utils.js";

const RULE_ID = "drift/schema-git-sync";

const schemaGitSyncRule: BloktorRuleDefinition = {
  meta: {
    description: "Detect drift between current space schema and a git-tracked schema snapshot",
    category: "drift",
    defaultSeverity: "error",
    docs: {
      description:
        "Compares current components against a baseline from local snapshot or compareWith target.",
    },
    schema: [
      {
        type: "object",
        properties: {
          source: { type: "string" },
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
  async check({ space, components, api, options, settings, compareWith }) {
    const includeSafe = options.includeSafe === true;
    const maxFindings = typeof options.maxFindings === "number" ? options.maxFindings : 200;
    const baseline = await resolveComponentBaseline({
      api,
      options,
      settings,
      compareWith,
      currentSpaceId: space.id,
      settingsKey: "schemaSource",
    });

    if (baseline.kind === "skip") {
      return [];
    }

    if (baseline.kind === "error") {
      return [
        {
          ruleId: RULE_ID,
          severity: "error",
          message: baseline.message,
          target: { type: "space" },
          suggestion: "Set rule option source (file path or space:<id>) or configure compareWith.",
        },
      ];
    }

    const diff = compareComponentSchemas(baseline.components, components);
    const findings: Finding[] = [];

    for (const change of diff.changes) {
      if (!includeSafe && change.classification === "safe") {
        continue;
      }

      findings.push({
        ruleId: RULE_ID,
        severity: severityFromClassification(change.classification),
        message: `Schema drift vs "${baseline.label}": ${change.message}`,
        target: targetForDiffChange(change),
        suggestion: suggestionForClassification(change.classification),
      });

      if (findings.length >= maxFindings) {
        findings.push({
          ruleId: RULE_ID,
          severity: "warn",
          message: `Schema drift output capped at ${maxFindings} findings.`,
          target: { type: "space" },
          suggestion: "Increase maxFindings in rule options to inspect full drift output.",
        });
        break;
      }
    }

    return findings;
  },
};

export default schemaGitSyncRule;

function targetForDiffChange(change: SchemaDiffChange): Finding["target"] {
  if (change.component && change.field) {
    return { type: "field", component: change.component, field: change.field };
  }

  if (change.component) {
    return { type: "component", component: change.component };
  }

  return { type: "space" };
}

function suggestionForClassification(classification: SchemaDiffChange["classification"]): string {
  if (classification === "breaking") {
    return "Sync schema changes with git baseline before deployment.";
  }

  if (classification === "probably-breaking" || classification === "warning") {
    return "Review this drift and decide whether baseline or space should be updated.";
  }

  return "This safe drift can be ignored if intentional.";
}
