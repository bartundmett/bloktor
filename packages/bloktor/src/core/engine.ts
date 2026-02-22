import { createRequire } from "node:module";
import { minimatch } from "minimatch";

import { builtInPlugin } from "../rules/index.js";
import type {
  BloktorPlugin,
  CheckRunResult,
  EngineDataSnapshot,
  EngineRunInput,
  Finding,
  FindingSeverity,
  ResolvedBloktorConfig,
  ResolvedRule,
  RuleCatalogEntry,
  RuleLevel,
  RuleSetting,
} from "./types.js";
import { sanitizeErrorMessage } from "./redact.js";

const require = createRequire(import.meta.url);
const Ajv = require("ajv");

const ajv = new Ajv({
  allErrors: true,
  useDefaults: true,
  strict: false,
});

export function buildRuleCatalog(config: ResolvedBloktorConfig): RuleCatalogEntry[] {
  const catalog: RuleCatalogEntry[] = [];

  for (const [ruleId, definition] of Object.entries(builtInPlugin.rules)) {
    catalog.push({
      id: ruleId,
      definition,
      source: "built-in",
      pluginName: builtInPlugin.meta.name,
    });
  }

  for (const [namespace, plugin] of Object.entries(config.plugins)) {
    catalog.push(...expandPluginRules(namespace, plugin));
  }

  catalog.sort((a, b) => a.id.localeCompare(b.id));

  return catalog;
}

export function resolveActiveRules(config: ResolvedBloktorConfig): ResolvedRule[] {
  const catalog = buildRuleCatalog(config);
  const catalogById = new Map(catalog.map((entry) => [entry.id, entry]));

  const activeRules: ResolvedRule[] = [];

  for (const [ruleId, setting] of Object.entries(config.rules)) {
    const rule = catalogById.get(ruleId);

    if (!rule) {
      const availableRules = catalog.map((entry) => entry.id).join(", ");
      throw new Error(`Unknown rule \"${ruleId}\". Available rules: ${availableRules}`);
    }

    const { level, options } = normalizeRuleSetting(setting, rule.definition.meta.defaultSeverity);

    if (isRuleDisabled(level)) {
      continue;
    }

    const resolvedOptions = validateRuleOptions(ruleId, rule.definition.meta.schema, options);

    activeRules.push({
      id: ruleId,
      definition: rule.definition,
      severity: toSeverity(level),
      level,
      options: resolvedOptions,
      source: rule.source,
      pluginNamespace: rule.pluginNamespace,
      pluginName: rule.pluginName,
    });
  }

  return activeRules;
}

export async function runEngine(input: EngineRunInput): Promise<CheckRunResult> {
  const { config, apiClient, spaceId } = input;

  const activeRules = resolveActiveRules(config);
  const requirements = collectRequirements(activeRules);

  const data = await loadRequiredData(apiClient, spaceId, requirements);

  const findings: Finding[] = [];

  for (const rule of activeRules) {
    const options = optionsToRecord(rule.options);

    let rawFindings: Finding[];
    try {
      rawFindings = await rule.definition.check({
        ...data,
        options,
        api: apiClient,
        settings: config.settings,
        compareWith: config.compareWith,
      });
    } catch (error) {
      findings.push(buildRuleExecutionFailureFinding(rule, error, config));
      continue;
    }

    for (const finding of rawFindings) {
      const withSeverity: Finding = {
        ...finding,
        ruleId: finding.ruleId || rule.id,
        severity: resolveFindingSeverity(finding.severity, rule.severity),
      };

      if (isIgnoredFinding(withSeverity, config.ignore)) {
        continue;
      }

      findings.push(withSeverity);
    }
  }

  const counts = countFindings(findings);

  const result: CheckRunResult = {
    space: data.space,
    findings,
    counts,
    activeRules,
  };

  if (input.includeDataSnapshot) {
    result.data = data;
  }

  return result;
}

function buildRuleExecutionFailureFinding(
  rule: ResolvedRule,
  error: unknown,
  config: ResolvedBloktorConfig,
): Finding {
  const sourceHint =
    rule.source === "plugin"
      ? `plugin rule "${rule.id}" (${rule.pluginName ?? rule.pluginNamespace ?? "unknown plugin"})`
      : `rule "${rule.id}"`;
  const message = sanitizeErrorMessage(error, [
    config.token,
    process.env.STORYBLOK_OAUTH_TOKEN,
    process.env.STORYBLOK_TOKEN,
  ]);

  return {
    ruleId: rule.id,
    severity: "error",
    message: `${sourceHint} failed during check(): ${message}`,
    target: { type: "space" },
    suggestion:
      rule.source === "plugin"
        ? `Fix the plugin rule implementation or disable "${rule.id}" in config.`
        : `This is an internal rule execution failure. Open an issue with the rule id and stack context.`,
  };
}

async function loadRequiredData(
  apiClient: EngineRunInput["apiClient"],
  spaceId: number,
  requirements: Set<string>,
): Promise<EngineDataSnapshot> {
  const [space, components, componentGroups, datasources, spaceRoles, workflows, presets, stories] =
    await Promise.all([
      apiClient.getSpace(spaceId),
      requirements.has("components") ? apiClient.getComponents(spaceId) : Promise.resolve([]),
      requirements.has("componentGroups")
        ? apiClient.getComponentGroups(spaceId)
        : Promise.resolve([]),
      requirements.has("datasources")
        ? apiClient.getDatasources(spaceId)
        : Promise.resolve(undefined),
      requirements.has("spaceRoles")
        ? apiClient.getSpaceRoles(spaceId)
        : Promise.resolve(undefined),
      requirements.has("workflows") ? apiClient.getWorkflows(spaceId) : Promise.resolve(undefined),
      requirements.has("presets") ? apiClient.getPresets(spaceId) : Promise.resolve(undefined),
      requirements.has("stories") ? apiClient.getStories(spaceId) : Promise.resolve(undefined),
    ]);

  return {
    space,
    components,
    componentGroups,
    datasources,
    spaceRoles,
    workflows,
    presets,
    stories,
  };
}

function expandPluginRules(namespace: string, plugin: BloktorPlugin): RuleCatalogEntry[] {
  const entries: RuleCatalogEntry[] = [];

  for (const [ruleName, definition] of Object.entries(plugin.rules)) {
    const ruleId = ruleName.includes("/") ? ruleName : `${namespace}/${ruleName}`;

    entries.push({
      id: ruleId,
      definition,
      source: "plugin",
      pluginNamespace: namespace,
      pluginName: plugin.meta.name,
    });
  }

  return entries;
}

function normalizeRuleSetting(
  setting: RuleSetting,
  fallbackSeverity: "warn" | "error",
): { level: RuleLevel; options: unknown[] } {
  if (Array.isArray(setting)) {
    const [level, ...options] = setting;

    return {
      level: normalizeRuleLevel(level, fallbackSeverity),
      options,
    };
  }

  return {
    level: normalizeRuleLevel(setting, fallbackSeverity),
    options: [],
  };
}

function normalizeRuleLevel(level: RuleLevel, fallbackSeverity: "warn" | "error"): RuleLevel {
  if (level === undefined || level === null) {
    return fallbackSeverity;
  }

  if (["off", "warn", "error", 0, 1, 2].includes(level)) {
    return level;
  }

  throw new Error(`Invalid rule level: ${String(level)}`);
}

function isRuleDisabled(level: RuleLevel): boolean {
  return level === "off" || level === 0;
}

function toSeverity(level: RuleLevel): Exclude<FindingSeverity, "info"> {
  if (level === "warn" || level === 1) {
    return "warn";
  }

  return "error";
}

function resolveFindingSeverity(
  findingSeverity: FindingSeverity,
  configured: Exclude<FindingSeverity, "info"> | null,
): FindingSeverity {
  if (findingSeverity === "info") {
    return "info";
  }

  if (!configured) {
    return findingSeverity;
  }

  return configured;
}

function collectRequirements(rules: ResolvedRule[]): Set<string> {
  const requirements = new Set<string>(["components"]);

  for (const rule of rules) {
    for (const requirement of rule.definition.requires) {
      requirements.add(requirement);
    }
  }

  return requirements;
}

function optionsToRecord(options: unknown[]): Record<string, unknown> {
  if (options.length === 0) {
    return {};
  }

  if (options.length === 1 && isPlainObject(options[0])) {
    return options[0] as Record<string, unknown>;
  }

  if (isPlainObject(options[0])) {
    return {
      ...(options[0] as Record<string, unknown>),
      __extra: options.slice(1),
    };
  }

  return {
    value: options[0],
    values: options,
  };
}

function validateRuleOptions(
  ruleId: string,
  schema: ResolvedRule["definition"]["meta"]["schema"] | undefined,
  options: unknown[],
): unknown[] {
  if (!schema || schema.length === 0) {
    return options;
  }

  const preparedOptions = withSchemaDefaultCandidates(options, schema);

  const validator = ajv.compile({
    type: "array",
    items: schema,
    additionalItems: false,
  });

  if (!validator(preparedOptions)) {
    const details = (validator.errors ?? [])
      .map(
        (error: { instancePath?: string; message?: string }) =>
          `${error.instancePath || "/"} ${error.message}`,
      )
      .join("; ");

    throw new Error(`Invalid options for rule \"${ruleId}\": ${details}`);
  }

  return preparedOptions;
}

function withSchemaDefaultCandidates(
  options: unknown[],
  schema: ResolvedRule["definition"]["meta"]["schema"],
): unknown[] {
  const prepared = options.slice();

  if (prepared.length > 0) {
    return prepared;
  }

  for (const schemaEntry of schema ?? []) {
    if (!isPlainObject(schemaEntry)) {
      break;
    }

    if ("default" in schemaEntry) {
      prepared.push(structuredClone(schemaEntry.default));
      continue;
    }

    if (canSeedObjectForDefaults(schemaEntry)) {
      prepared.push({});
      continue;
    }

    break;
  }

  return prepared;
}

function canSeedObjectForDefaults(schemaEntry: Record<string, unknown>): boolean {
  if (schemaEntry.type !== "object") {
    return false;
  }

  const properties = schemaEntry.properties;
  if (!isPlainObject(properties)) {
    return false;
  }

  const defaultableKeys = Object.entries(properties)
    .filter(([, value]) => isPlainObject(value) && "default" in value)
    .map(([key]) => key);

  if (defaultableKeys.length === 0) {
    return false;
  }

  const required = Array.isArray(schemaEntry.required)
    ? schemaEntry.required.filter((value): value is string => typeof value === "string")
    : [];

  return required.every((name) => defaultableKeys.includes(name));
}

function isIgnoredFinding(finding: Finding, patterns: string[]): boolean {
  if (patterns.length === 0) {
    return false;
  }

  const candidates = matchCandidatesForFinding(finding);

  return patterns.some((pattern) =>
    candidates.some((candidate) =>
      minimatch(candidate, pattern, {
        dot: true,
        nocase: false,
      }),
    ),
  );
}

function matchCandidatesForFinding(finding: Finding): string[] {
  switch (finding.target.type) {
    case "space":
      return ["space"];
    case "component":
      return [finding.target.component];
    case "field":
      return [`${finding.target.component}.${finding.target.field}`, finding.target.component];
    case "group":
      return [finding.target.group];
    case "datasource":
      return [finding.target.datasource];
    default:
      return [];
  }
}

function countFindings(findings: Finding[]): Record<FindingSeverity, number> {
  const counts: Record<FindingSeverity, number> = {
    error: 0,
    warn: 0,
    info: 0,
  };

  for (const finding of findings) {
    counts[finding.severity] += 1;
  }

  return counts;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
