import type { RunCheckResult } from "../core/runner.js";

export function formatMarkdownReport(result: RunCheckResult): string {
  const lines = [
    `# Bloktor Report`,
    "",
    `- Space: ${result.space.name} (${result.space.id})`,
    `- Errors: ${result.counts.error}`,
    `- Warnings: ${result.counts.warn}`,
    `- Infos: ${result.counts.info}`,
    "",
    "## Findings",
    "",
    "| Severity | Rule | Target | Message |",
    "|---|---|---|---|",
  ];

  for (const finding of result.findings) {
    const target =
      finding.target.type === "field"
        ? `${finding.target.component}.${finding.target.field}`
        : finding.target.type === "component"
          ? finding.target.component
          : finding.target.type === "group"
            ? finding.target.group
            : finding.target.type === "datasource"
              ? finding.target.datasource
              : "space";

    lines.push(
      `| ${finding.severity} | ${finding.ruleId} | ${target} | ${escapePipe(finding.message)} |`,
    );
  }

  return lines.join("\n");
}

function escapePipe(value: string): string {
  return value.replace(/\|/g, "\\|");
}
