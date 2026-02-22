import { diagnose, parseInlineRuleOverride } from "bloktor";
import type { RuleSetting } from "bloktor";

export interface DiagnoseCommandOptions {
  space?: string;
  config?: string;
  region?: string;
  token?: string;
  rule?: string[];
  failOn?: string;
  format?: "terminal" | "json";
  limit?: string;
}

export async function handleDiagnoseCommand(options: DiagnoseCommandOptions): Promise<number> {
  const ruleOverrides = combineRuleOverrides(options.rule ?? []);
  const limit = parseOptionalLimit(options.limit);
  const failOn = parseFailPolicy(options.failOn);

  const result = await diagnose({
    configPath: options.config,
    spaceId: parseOptionalNumber(options.space),
    region: options.region,
    token: options.token,
    ruleOverrides
  });

  if (options.format === "json") {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(formatTerminalDiagnose(result, limit, failOn));
  }

  return evaluateFailPolicy(result, failOn);
}

function formatTerminalDiagnose(
  result: Awaited<ReturnType<typeof diagnose>>,
  findingLimit: number,
  failOn: FailPolicy
): string {
  const lines: string[] = [];

  lines.push(`Bloktor diagnose for ${result.space.name} (${result.space.id})`);
  lines.push(`Score: ${result.score.score} (${result.score.label})`);
  lines.push(
    `Summary: ${result.summary.errors} errors, ${result.summary.warnings} warnings, ${result.summary.info} info (${result.summary.total} total) | active rules ${result.summary.activeRules}`
  );
  lines.push(`Fail policy: ${failOn}`);
  lines.push(
    `Baseline cache: ${result.baselineCache.path} (${result.baselineCache.exists ? "found" : "missing"})`
  );

  if (result.findings.length === 0) {
    lines.push("");
    lines.push("No findings.");
    return lines.join("\n");
  }

  const shown = result.findings.slice(0, findingLimit);
  lines.push("");
  lines.push(`Top findings (${shown.length}/${result.findings.length}):`);
  for (const finding of shown) {
    lines.push(
      `- [${finding.severity}] ${finding.ruleId} @ ${formatTarget(finding.target)}: ${finding.message}`
    );
  }

  if (result.findings.length > shown.length) {
    lines.push(`- ... ${result.findings.length - shown.length} more`);
  }

  return lines.join("\n");
}

function parseOptionalNumber(value: string | undefined): number | undefined {
  if (!value) {
    return undefined;
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`--space must be a positive integer. Received: ${value}`);
  }

  return parsed;
}

function parseOptionalLimit(value: string | undefined): number {
  if (!value) {
    return 12;
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`--limit must be a positive integer. Received: ${value}`);
  }

  return parsed;
}

type FailPolicy = "none" | "error" | "warning";

function parseFailPolicy(value: string | undefined): FailPolicy {
  const normalized = (value ?? "error").trim().toLowerCase();

  if (normalized === "none" || normalized === "error" || normalized === "warning") {
    return normalized;
  }

  throw new Error(`--fail-on must be one of: none|error|warning. Received: ${value}`);
}

function evaluateFailPolicy(result: Awaited<ReturnType<typeof diagnose>>, failOn: FailPolicy): number {
  if (failOn === "none") {
    return 0;
  }

  if (failOn === "error") {
    return result.summary.errors > 0 ? 1 : 0;
  }

  return result.summary.errors > 0 || result.summary.warnings > 0 ? 1 : 0;
}

function combineRuleOverrides(ruleFlags: string[]): Record<string, RuleSetting> {
  const merged: Record<string, RuleSetting> = {};

  for (const rule of ruleFlags) {
    Object.assign(merged, parseInlineRuleOverride(rule));
  }

  return merged;
}

function formatTarget(target: {
  type: "space" | "component" | "field" | "group" | "datasource";
  component?: string;
  field?: string;
  group?: string;
  datasource?: string;
}): string {
  if (target.type === "space") {
    return "space";
  }

  if (target.type === "component" && target.component) {
    return target.component;
  }

  if (target.type === "field" && target.component && target.field) {
    return `${target.component}.${target.field}`;
  }

  if (target.type === "group" && target.group) {
    return target.group;
  }

  if (target.type === "datasource" && target.datasource) {
    return target.datasource;
  }

  return "unknown";
}
