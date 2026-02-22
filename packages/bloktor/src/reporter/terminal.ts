import type { Finding } from "../core/types.js";
import type { RunCheckResult } from "../core/runner.js";

export function formatTerminalReport(result: RunCheckResult): string {
  const lines: string[] = [];

  lines.push(`Bloktor check for space ${result.space.name} (${result.space.id})`);
  if (result.configPath) {
    lines.push(`Config: ${result.configPath}`);
  }

  lines.push("");

  if (result.findings.length === 0) {
    lines.push("No findings.");
  } else {
    for (const finding of result.findings) {
      lines.push(formatFinding(finding));
      if (finding.suggestion) {
        lines.push(`  suggestion: ${finding.suggestion}`);
      }
      lines.push("");
    }
  }

  lines.push(
    `Summary: ${result.counts.error} error(s), ${result.counts.warn} warning(s), ${result.counts.info} info.`,
  );

  return lines.join("\n").trimEnd();
}

function formatFinding(finding: Finding): string {
  return `[${finding.severity.toUpperCase()}] ${finding.ruleId} @ ${targetToString(finding)}: ${finding.message}`;
}

function targetToString(finding: Finding): string {
  switch (finding.target.type) {
    case "space":
      return "space";
    case "component":
      return `component:${finding.target.component}`;
    case "field":
      return `field:${finding.target.component}.${finding.target.field}`;
    case "group":
      return `group:${finding.target.group}`;
    case "datasource":
      return `datasource:${finding.target.datasource}`;
    default:
      return "unknown";
  }
}
