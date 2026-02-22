import {
  formatJsonReport,
  formatMarkdownReport,
  formatSarifReport,
  formatTerminalReport,
  parseInlineRuleOverride,
  runCheck,
} from "@bloktor/core";
import type {
  BloktorPlugin,
  BloktorReporter,
  BloktorReporterContext,
  RuleSetting,
} from "@bloktor/core";

import { parseOptionalRegion, parseOptionalSpace } from "./options.js";

export interface CheckCommandOptions {
  space?: string;
  config?: string;
  region?: string;
  token?: string;
  format?: string;
  rule?: string[];
  strict?: boolean;
}

export async function handleCheckCommand(options: CheckCommandOptions): Promise<number> {
  const overrides = combineRuleOverrides(options.rule ?? []);

  const result = await runCheck({
    configPath: options.config,
    spaceId: parseOptionalSpace(options.space),
    region: parseOptionalRegion(options.region),
    token: options.token,
    ruleOverrides: overrides,
  });

  const format = (options.format ?? "terminal").trim();

  if (format === "json") {
    console.log(formatJsonReport(result));
  } else if (format === "markdown") {
    console.log(formatMarkdownReport(result));
  } else if (format === "sarif") {
    console.log(formatSarifReport(result));
  } else if (format === "terminal") {
    console.log(formatTerminalReport(result));
  } else {
    const reporter = resolvePluginReporter(format, result.config.plugins);
    if (!reporter) {
      const available = [
        "terminal",
        "json",
        "markdown",
        "sarif",
        ...listPluginReporterFormats(result.config.plugins),
      ];
      throw new Error(`Unknown --format "${format}". Available: ${available.join(", ")}`);
    }

    const output = await reporter(toReporterContext(result));
    if (typeof output !== "string") {
      throw new Error(`Reporter "${format}" must return a string output.`);
    }

    console.log(output);
  }

  if (result.counts.error > 0) {
    return 1;
  }

  if (options.strict && result.counts.warn > 0) {
    return 2;
  }

  return 0;
}

function combineRuleOverrides(ruleFlags: string[]): Record<string, RuleSetting> {
  const merged: Record<string, RuleSetting> = {};

  for (const rule of ruleFlags) {
    Object.assign(merged, parseInlineRuleOverride(rule));
  }

  return merged;
}

function resolvePluginReporter(
  format: string,
  plugins: Record<string, BloktorPlugin>,
): BloktorReporter | undefined {
  const catalog = buildPluginReporterCatalog(plugins);
  return catalog.get(format);
}

function listPluginReporterFormats(plugins: Record<string, BloktorPlugin>): string[] {
  return [...buildPluginReporterCatalog(plugins).keys()].sort((a, b) => a.localeCompare(b));
}

function buildPluginReporterCatalog(
  plugins: Record<string, BloktorPlugin>,
): Map<string, BloktorReporter> {
  const catalog = new Map<string, BloktorReporter>();
  const shortNameIndex = new Map<string, { count: number; reporter: BloktorReporter }>();

  for (const [namespace, plugin] of Object.entries(plugins)) {
    for (const [name, reporter] of Object.entries(plugin.reporters ?? {})) {
      const fullName = name.includes("/") ? name : `${namespace}/${name}`;
      catalog.set(fullName, reporter);

      const shortName = name.includes("/") ? name.split("/").at(-1) : name;
      if (!shortName) {
        continue;
      }

      const existing = shortNameIndex.get(shortName);
      if (existing) {
        shortNameIndex.set(shortName, {
          count: existing.count + 1,
          reporter: existing.reporter,
        });
      } else {
        shortNameIndex.set(shortName, {
          count: 1,
          reporter,
        });
      }
    }
  }

  for (const [shortName, entry] of shortNameIndex) {
    if (entry.count === 1 && !catalog.has(shortName)) {
      catalog.set(shortName, entry.reporter);
    }
  }

  return catalog;
}

function toReporterContext(result: Awaited<ReturnType<typeof runCheck>>): BloktorReporterContext {
  return {
    configPath: result.configPath,
    space: result.space,
    findings: result.findings,
    counts: result.counts,
    activeRules: result.activeRules.map((rule) => ({
      id: rule.id,
      level: rule.level,
      source: rule.source,
      pluginName: rule.pluginName,
      pluginNamespace: rule.pluginNamespace,
      description: rule.definition.meta.description,
    })),
  };
}
