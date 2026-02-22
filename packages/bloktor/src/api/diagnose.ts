import { existsSync } from "node:fs";
import { resolve } from "node:path";

import { DIAGNOSE_REPORT_OUTPUT_SCHEMA, OUTPUT_SCHEMA_VERSION } from "../core/contracts.js";
import { runCheck } from "../core/runner.js";
import type { DiagnoseResult, FindingSeverity, HealthScore, RunCheckOptions } from "../core/types.js";

const SCORE_PENALTY = {
  error: 20,
  warn: 8,
  info: 2
} as const;

export async function diagnose(options: RunCheckOptions = {}): Promise<DiagnoseResult> {
  const result = await runCheck({
    ...options,
    includeDataSnapshot: true
  });
  const data = result.data;
  const total = result.counts.error + result.counts.warn + result.counts.info;
  const cwd = resolve(options.cwd ?? process.cwd());
  const baselineCachePath = resolve(cwd, ".bloktor", "snapshots", `space-${result.space.id}.json`);

  return {
    outputSchema: DIAGNOSE_REPORT_OUTPUT_SCHEMA,
    outputSchemaVersion: OUTPUT_SCHEMA_VERSION,
    score: calculateHealthScore(result.counts),
    summary: {
      errors: result.counts.error,
      warnings: result.counts.warn,
      info: result.counts.info,
      total,
      activeRules: result.activeRules.length
    },
    findings: result.findings,
    counts: result.counts,
    activeRuleIds: result.activeRules.map((rule) => rule.id),
    space: result.space,
    components: data?.components ?? [],
    componentGroups: data?.componentGroups ?? [],
    datasources: data?.datasources,
    spaceRoles: data?.spaceRoles,
    workflows: data?.workflows,
    presets: data?.presets,
    stories: data?.stories,
    baselineCache: {
      path: baselineCachePath,
      exists: existsSync(baselineCachePath)
    },
    configPath: result.configPath
  };
}

export function calculateHealthScore(counts: Record<FindingSeverity, number>): HealthScore {
  const raw =
    100 -
    counts.error * SCORE_PENALTY.error -
    counts.warn * SCORE_PENALTY.warn -
    counts.info * SCORE_PENALTY.info;

  const score = Math.max(0, Math.min(100, raw));

  if (score >= 90) {
    return { score, label: "Excellent" };
  }

  if (score >= 75) {
    return { score, label: "Good" };
  }

  if (score >= 50) {
    return { score, label: "Needs work" };
  }

  return { score, label: "Critical" };
}
