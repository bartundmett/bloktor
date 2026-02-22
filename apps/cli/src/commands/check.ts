import {
  formatJsonReport,
  formatMarkdownReport,
  formatSarifReport,
  formatTerminalReport,
  parseInlineRuleOverride,
  runCheck,
} from "@bloktor/core";
import type { ReporterFormat, RuleSetting } from "@bloktor/core";

export interface CheckCommandOptions {
  space?: string;
  config?: string;
  region?: string;
  token?: string;
  format?: ReporterFormat;
  rule?: string[];
  strict?: boolean;
}

export async function handleCheckCommand(options: CheckCommandOptions): Promise<number> {
  const overrides = combineRuleOverrides(options.rule ?? []);

  const result = await runCheck({
    configPath: options.config,
    spaceId: parseOptionalNumber(options.space),
    region: options.region,
    token: options.token,
    ruleOverrides: overrides,
  });

  const format = options.format ?? "terminal";

  if (format === "json") {
    console.log(formatJsonReport(result));
  } else if (format === "markdown") {
    console.log(formatMarkdownReport(result));
  } else if (format === "sarif") {
    console.log(formatSarifReport(result));
  } else {
    console.log(formatTerminalReport(result));
  }

  if (result.counts.error > 0) {
    return 1;
  }

  if (options.strict && result.counts.warn > 0) {
    return 2;
  }

  return 0;
}

function parseOptionalNumber(value: string | undefined): number | undefined {
  if (!value) {
    return undefined;
  }

  const number = Number(value);

  if (!Number.isInteger(number) || number <= 0) {
    throw new Error(`--space must be a positive integer. Received: ${value}`);
  }

  return number;
}

function combineRuleOverrides(ruleFlags: string[]): Record<string, RuleSetting> {
  const merged: Record<string, RuleSetting> = {};

  for (const rule of ruleFlags) {
    Object.assign(merged, parseInlineRuleOverride(rule));
  }

  return merged;
}
