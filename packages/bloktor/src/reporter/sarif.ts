import type { RunCheckResult } from "../core/runner.js";

export function formatSarifReport(result: RunCheckResult): string {
  const sarif = {
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "bloktor",
            informationUri: "https://bloktor.dev",
            rules: result.activeRules.map((rule) => ({
              id: rule.id,
              name: rule.id,
              shortDescription: {
                text: rule.definition.meta.description,
              },
            })),
          },
        },
        results: result.findings.map((finding) => ({
          ruleId: finding.ruleId,
          level:
            finding.severity === "error"
              ? "error"
              : finding.severity === "warn"
                ? "warning"
                : "note",
          message: {
            text: finding.message,
          },
        })),
      },
    ],
  };

  return JSON.stringify(sarif, null, 2);
}
