import type { RunCheckResult } from "../core/runner.js";
import { calculateHealthScore } from "../api/diagnose.js";

export function formatJsonReport(result: RunCheckResult): string {
  const total = result.counts.error + result.counts.warn + result.counts.info;

  return JSON.stringify(
    {
      score: calculateHealthScore(result.counts),
      summary: {
        errors: result.counts.error,
        warnings: result.counts.warn,
        info: result.counts.info,
        total,
        activeRules: result.activeRules.length
      },
      space: result.space,
      counts: result.counts,
      findings: result.findings,
      activeRules: result.activeRules.map((rule) => ({
        id: rule.id,
        level: rule.level,
        source: rule.source,
        pluginName: rule.pluginName,
        pluginNamespace: rule.pluginNamespace
      }))
    },
    null,
    2
  );
}
