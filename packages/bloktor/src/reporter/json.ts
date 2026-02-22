import type { RunCheckResult } from "../core/runner.js";

export function formatJsonReport(result: RunCheckResult): string {
  return JSON.stringify(
    {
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
