import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

import { StoryblokManagementApiClient } from "../api/client.js";
import { compareComponentSchemas } from "../diff/comparator.js";
import { builtInPlugin } from "../rules/index.js";
import { loadConfig } from "./config.js";
import { buildRuleCatalog, runEngine } from "./engine.js";
import type {
  CheckRunResult,
  Component,
  ListRulesOptions,
  ResolvedBloktorConfig,
  RunDiffOptions,
  RunDiffResult,
  RuleSetting,
  RunCheckOptions
} from "./types.js";

export interface RunCheckResult extends CheckRunResult {
  configPath: string | null;
  config: ResolvedBloktorConfig;
}

export interface ListedRule {
  id: string;
  source: "built-in" | "plugin";
  pluginName?: string;
  category: string;
  defaultSeverity: "warn" | "error";
  fixable?: string;
  description: string;
  configured?: RuleSetting;
}

export async function runCheck(options: RunCheckOptions = {}): Promise<RunCheckResult> {
  const { path: configPath, config: loadedConfig } = await loadConfig({
    ...options,
    allowMissingConfig: true
  });
  const config = configPath ? loadedConfig : withDefaultRules(loadedConfig);
  const spaceId = options.spaceId ?? config.space;

  if (!spaceId) {
    throw new Error(
      "No space ID configured. Set `space` in bloktor.config.* or pass --space <id>."
    );
  }

  const region = options.region ?? config.region;
  const token =
    options.token ?? config.token ?? process.env.STORYBLOK_OAUTH_TOKEN ?? process.env.STORYBLOK_TOKEN;

  const apiClient =
    options.apiClient ??
    new StoryblokManagementApiClient({
      token: requiredToken(token),
      region
    });

  const result = await runEngine({
    config,
    spaceId,
    region,
    apiClient
  });

  return {
    ...result,
    configPath,
    config
  };
}

export async function listRules(options: ListRulesOptions = {}): Promise<ListedRule[]> {
  const { config } = await loadConfig({
    cwd: options.cwd,
    configPath: options.configPath,
    allowMissingConfig: true
  });

  const catalog = buildRuleCatalog(config);

  return catalog.map((entry) => ({
    id: entry.id,
    source: entry.source,
    pluginName: entry.pluginName,
    category: entry.definition.meta.category,
    defaultSeverity: entry.definition.meta.defaultSeverity,
    fixable: entry.definition.meta.fixable,
    description: entry.definition.meta.description,
    configured: config.rules[entry.id]
  }));
}

export async function runDiff(options: RunDiffOptions): Promise<RunDiffResult> {
  const { path: configPath, config } = await loadConfig({
    ...options,
    allowMissingConfig: true
  });
  const targetSpaceId = options.spaceId ?? config.space;

  if (!targetSpaceId) {
    throw new Error(
      "No target space ID configured. Set `space` in bloktor.config.* or pass --space <id>."
    );
  }

  const sourceInput = options.source?.trim();
  if (!sourceInput) {
    throw new Error("Missing --source for diff. Use a source space id or a local snapshot path.");
  }

  const region = options.region ?? config.region;
  const token =
    options.token ?? config.token ?? process.env.STORYBLOK_OAUTH_TOKEN ?? process.env.STORYBLOK_TOKEN;

  const apiClient =
    options.apiClient ??
    new StoryblokManagementApiClient({
      token: requiredToken(token),
      region
    });

  const targetSpace = await apiClient.getSpace(targetSpaceId);
  const targetComponents = await apiClient.getComponents(targetSpaceId);

  const sourceSpaceId = parseSourceSpaceId(sourceInput);

  const sourceSnapshot = sourceSpaceId
    ? {
        kind: "space" as const,
        label: `space:${sourceSpaceId}`,
        spaceId: sourceSpaceId,
        components: await apiClient.getComponents(sourceSpaceId)
      }
    : {
        kind: "file" as const,
        label: resolve(options.cwd ?? process.cwd(), sourceInput),
        components: await loadSnapshotComponents(resolve(options.cwd ?? process.cwd(), sourceInput))
      };

  const diff = compareComponentSchemas(sourceSnapshot.components, targetComponents);

  return {
    ...diff,
    configPath,
    source: {
      kind: sourceSnapshot.kind,
      label: sourceSnapshot.label,
      spaceId: sourceSnapshot.spaceId
    },
    target: {
      spaceId: targetSpace.id,
      name: targetSpace.name,
      region: targetSpace.region
    }
  };
}

export async function writeInitConfig(cwd = process.cwd()): Promise<string> {
  const filePath = resolve(cwd, "bloktor.config.js");

  const fileContent = `import { builtInPlugin, defineConfig } from "bloktor";

export default defineConfig({
  space: 12345,
  region: "eu",
  extends: [builtInPlugin.configs.recommended],
  rules: {},
  ignore: []
});
`;

  await writeFile(filePath, fileContent, "utf8");

  return filePath;
}

export function recommendedConfig() {
  return builtInPlugin.configs?.recommended;
}

function withDefaultRules(config: ResolvedBloktorConfig): ResolvedBloktorConfig {
  const defaultRules = getRecommendedRules();

  return {
    ...config,
    rules: {
      ...defaultRules,
      ...config.rules
    }
  };
}

function getRecommendedRules(): Record<string, RuleSetting> {
  const recommended = builtInPlugin.configs?.recommended;

  if (!recommended) {
    return {};
  }

  if (!Array.isArray(recommended)) {
    return recommended.rules ?? {};
  }

  const merged: Record<string, RuleSetting> = {};

  for (const config of recommended) {
    if (Array.isArray(config) || !config.rules) {
      continue;
    }

    Object.assign(merged, config.rules);
  }

  return merged;
}

function requiredToken(token: string | undefined): string {
  if (!token) {
    throw new Error(
      "Missing Storyblok management token. Set `token` in config or export STORYBLOK_OAUTH_TOKEN."
    );
  }

  return token;
}

async function loadSnapshotComponents(filePath: string): Promise<Component[]> {
  const raw = await readFile(filePath, "utf8");
  const parsed = JSON.parse(raw) as unknown;

  if (Array.isArray(parsed)) {
    return parsed as Component[];
  }

  if (isPlainObject(parsed) && Array.isArray(parsed.components)) {
    return parsed.components as Component[];
  }

  throw new Error(
    `Snapshot at ${filePath} must be a component array or an object with a components array.`
  );
}

function parseSourceSpaceId(value: string): number | undefined {
  if (/^\\d+$/.test(value)) {
    return Number(value);
  }

  const prefixedMatch = /^space:(\\d+)$/.exec(value);
  if (prefixedMatch) {
    return Number(prefixedMatch[1]);
  }

  return undefined;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
