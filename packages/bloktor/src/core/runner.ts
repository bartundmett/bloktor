import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

import { FixOperationApplyError, StoryblokManagementApiClient } from "../api/client.js";
import {
  DIFF_REPORT_OUTPUT_SCHEMA,
  OUTPUT_SCHEMA_VERSION,
  SNAPSHOT_INSPECT_OUTPUT_SCHEMA,
  SNAPSHOT_LIST_OUTPUT_SCHEMA,
  SNAPSHOT_WRITE_OUTPUT_SCHEMA,
} from "./contracts.js";
import { compareComponentSchemas } from "../diff/comparator.js";
import { builtInPlugin } from "../rules/index.js";
import { loadConfig } from "./config.js";
import { sanitizeErrorMessage } from "./redact.js";
import { buildRuleCatalog, runEngine } from "./engine.js";
import type {
  BloktorApiClient,
  CheckRunResult,
  Component,
  FixResult,
  ListRulesOptions,
  ResolvedBloktorConfig,
  RunFixOptions,
  RunFixResult,
  RunDiffOptions,
  RunDiffResult,
  RunSnapshotOptions,
  RunSnapshotResult,
  RunSnapshotListOptions,
  RunSnapshotListResult,
  RunSnapshotInspectOptions,
  RunSnapshotInspectResult,
  SnapshotListItem,
  SnapshotListWarning,
  RuleSetting,
  RunCheckOptions,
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

export type BuiltInPresetName = "recommended" | "strict";

export async function runCheck(options: RunCheckOptions = {}): Promise<RunCheckResult> {
  const { path: configPath, config: loadedConfig } = await loadConfig({
    ...options,
    allowMissingConfig: true,
  });
  const config = configPath ? loadedConfig : withDefaultRules(loadedConfig);
  const spaceId = options.spaceId ?? config.space;

  if (!spaceId) {
    throw new Error(
      "No space ID configured. Set `space` in bloktor.config.* or pass --space <id>.",
    );
  }

  const region = options.region ?? config.region;
  const token =
    options.token ??
    config.token ??
    process.env.STORYBLOK_OAUTH_TOKEN ??
    process.env.STORYBLOK_TOKEN;

  const apiClient =
    options.apiClient ??
    new StoryblokManagementApiClient({
      token: requiredToken(token),
      region,
    });

  const result = await runEngine({
    config,
    spaceId,
    region,
    apiClient,
    includeDataSnapshot: options.includeDataSnapshot,
  });

  return {
    ...result,
    configPath,
    config,
  };
}

export async function listRules(options: ListRulesOptions = {}): Promise<ListedRule[]> {
  const { config } = await loadConfig({
    cwd: options.cwd,
    configPath: options.configPath,
    allowMissingConfig: true,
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
    configured: config.rules[entry.id],
  }));
}

export async function runFix(options: RunFixOptions = {}): Promise<RunFixResult> {
  const dryRun = options.dryRun ?? true;
  const yes = options.yes ?? false;
  const checkResult = await runCheck(options);
  const fixApiClient = createFixApiClient(options, checkResult.config);

  const ruleById = new Map(checkResult.activeRules.map((rule) => [rule.id, rule]));
  const planned: RunFixResult["planned"] = [];
  const skipped: RunFixResult["skipped"] = [];
  const migrationFiles: string[] = [];
  let preFixSnapshot: RunFixResult["preFixSnapshot"] = null;

  let fixableFindings = 0;
  let appliedCount = 0;

  for (const finding of checkResult.findings) {
    const resolvedRule = ruleById.get(finding.ruleId);

    if (!resolvedRule || !resolvedRule.definition.meta.fixable) {
      continue;
    }

    fixableFindings += 1;

    if (!resolvedRule.definition.fix) {
      skipped.push({
        finding,
        fixKind: resolvedRule.definition.meta.fixable,
        status: "skipped",
        reason: "Rule is marked fixable but does not implement fix().",
        result: emptyFixResult("No fix implementation available."),
      });
      continue;
    }

    if (!dryRun && resolvedRule.definition.meta.fixable === "confirm" && !yes) {
      skipped.push({
        finding,
        fixKind: "confirm",
        status: "skipped",
        reason: "Confirmation required. Re-run with --yes to apply confirm fixes.",
        result: emptyFixResult("Skipped: confirmation required."),
      });
      continue;
    }

    let fixResult: FixResult;

    try {
      fixResult = await resolvedRule.definition.fix(finding, {
        api: fixApiClient,
        space: checkResult.space,
        dryRun,
        confirm: async () => yes,
      });
    } catch (error) {
      skipped.push({
        finding,
        fixKind: resolvedRule.definition.meta.fixable,
        status: "skipped",
        reason: `Fix execution failed: ${sanitizeErrorMessage(error)}`,
        result: emptyFixResult("Fix execution failed."),
      });
      continue;
    }

    if (resolvedRule.definition.meta.fixable === "migration") {
      if (!dryRun && fixResult.migrationScript) {
        const filePath = await writeMigrationScript(
          options.migrationsDir ?? "bloktor-migrations",
          fixResult.migrationScript.filename,
          fixResult.migrationScript.content,
          options.cwd,
        );
        migrationFiles.push(filePath);
      }

      planned.push({
        finding,
        fixKind: "migration",
        status: "planned",
        result: fixResult,
        reason: dryRun ? "Dry-run: migration script not written." : undefined,
      });
      continue;
    }

    if (dryRun) {
      planned.push({
        finding,
        fixKind: resolvedRule.definition.meta.fixable,
        status: "planned",
        result: fixResult,
      });
      continue;
    }

    if (fixResult.operations.length === 0 && !fixResult.applied) {
      skipped.push({
        finding,
        fixKind: resolvedRule.definition.meta.fixable,
        status: "skipped",
        reason: "Fix returned no operations to apply.",
        result: fixResult,
      });
      continue;
    }

    if (fixApiClient.applyFixOperations && fixResult.operations.length > 0) {
      if (!preFixSnapshot) {
        preFixSnapshot = await createPreFixSnapshot({
          apiClient: fixApiClient,
          space: checkResult.space,
          cwd: options.cwd,
        });
      }

      try {
        await fixApiClient.applyFixOperations(checkResult.space.id, fixResult.operations);
      } catch (error) {
        skipped.push({
          finding,
          fixKind: resolvedRule.definition.meta.fixable,
          status: "skipped",
          reason: toFixApplyFailureReason(error),
          result: fixResult,
        });
        continue;
      }

      appliedCount += 1;
      planned.push({
        finding,
        fixKind: resolvedRule.definition.meta.fixable,
        status: "applied",
        result: fixResult,
      });
      continue;
    }

    if (fixResult.applied) {
      appliedCount += 1;
      planned.push({
        finding,
        fixKind: resolvedRule.definition.meta.fixable,
        status: "applied",
        result: fixResult,
      });
      continue;
    }

    skipped.push({
      finding,
      fixKind: resolvedRule.definition.meta.fixable,
      status: "skipped",
      reason:
        "API client does not support applyFixOperations(). Re-run with --dry-run for preview or provide a write-capable client.",
      result: fixResult,
    });
  }

  return {
    configPath: checkResult.configPath,
    space: checkResult.space,
    dryRun,
    preFixSnapshot,
    planned,
    skipped,
    appliedCount,
    plannedCount: planned.length,
    skippedCount: skipped.length,
    migrationFiles,
    totalFindings: checkResult.findings.length,
    fixableFindings,
  };
}

export async function runDiff(options: RunDiffOptions): Promise<RunDiffResult> {
  const { path: configPath, config } = await loadConfig({
    ...options,
    allowMissingConfig: true,
  });
  const targetSpaceId = options.spaceId ?? config.space;

  if (!targetSpaceId) {
    throw new Error(
      "No target space ID configured. Set `space` in bloktor.config.* or pass --space <id>.",
    );
  }

  const cwd = resolve(options.cwd ?? process.cwd());
  const cachePath = resolveDiffCachePath(cwd, targetSpaceId, options.cachePath);
  const sourceInput = options.source?.trim();
  const useCacheSource = !sourceInput || sourceInput === "cache";
  const normalizedSource = useCacheSource ? cachePath : sourceInput;

  const region = options.region ?? config.region;
  const token =
    options.token ??
    config.token ??
    process.env.STORYBLOK_OAUTH_TOKEN ??
    process.env.STORYBLOK_TOKEN;

  const apiClient =
    options.apiClient ??
    new StoryblokManagementApiClient({
      token: requiredToken(token),
      region,
    });

  const targetSpace = await apiClient.getSpace(targetSpaceId);
  const targetComponents = await apiClient.getComponents(targetSpaceId);

  const sourceSpaceId = parseSourceSpaceId(normalizedSource);

  const sourceSnapshot = sourceSpaceId
    ? {
        kind: "space" as const,
        label: `space:${sourceSpaceId}`,
        spaceId: sourceSpaceId,
        components: await apiClient.getComponents(sourceSpaceId),
      }
    : await loadSourceSnapshotFromFile(normalizedSource, cwd, useCacheSource);

  const diff = compareComponentSchemas(sourceSnapshot.components, targetComponents);
  const wroteCache = options.writeCache === true;

  if (wroteCache) {
    await writeDiffCacheSnapshot(cachePath, buildSnapshotPayload(targetSpace, targetComponents));
  }

  return {
    ...diff,
    outputSchema: DIFF_REPORT_OUTPUT_SCHEMA,
    outputSchemaVersion: OUTPUT_SCHEMA_VERSION,
    configPath,
    source:
      sourceSnapshot.kind === "space"
        ? {
            kind: "space",
            label: sourceSnapshot.label,
            spaceId: sourceSnapshot.spaceId,
          }
        : {
            kind: "file",
            label: sourceSnapshot.label,
          },
    target: {
      spaceId: targetSpace.id,
      name: targetSpace.name,
      region: targetSpace.region,
    },
    cache: {
      path: cachePath,
      usedAsSource: useCacheSource,
      written: wroteCache,
    },
  };
}

export async function runSnapshot(options: RunSnapshotOptions = {}): Promise<RunSnapshotResult> {
  const { path: configPath, config } = await loadConfig({
    cwd: options.cwd,
    configPath: options.configPath,
    spaceId: options.spaceId,
    region: options.region,
    token: options.token,
    allowMissingConfig: true,
  });
  const spaceId = options.spaceId ?? config.space;

  if (!spaceId) {
    throw new Error(
      "No space ID configured. Set `space` in bloktor.config.* or pass --space <id>.",
    );
  }

  const region = options.region ?? config.region;
  const token =
    options.token ??
    config.token ??
    process.env.STORYBLOK_OAUTH_TOKEN ??
    process.env.STORYBLOK_TOKEN;
  const cwd = resolve(options.cwd ?? process.cwd());
  const snapshotPath = options.outPath
    ? resolve(cwd, options.outPath)
    : resolveDiffCachePath(cwd, spaceId, undefined);

  const apiClient =
    options.apiClient ??
    new StoryblokManagementApiClient({
      token: requiredToken(token),
      region,
    });

  const [space, components] = await Promise.all([
    apiClient.getSpace(spaceId),
    apiClient.getComponents(spaceId),
  ]);

  const snapshot = buildSnapshotPayload(space, components);
  await writeDiffCacheSnapshot(snapshotPath, snapshot);

  return {
    outputSchema: SNAPSHOT_WRITE_OUTPUT_SCHEMA,
    outputSchemaVersion: OUTPUT_SCHEMA_VERSION,
    configPath,
    snapshotPath,
    generatedAt: snapshot.generatedAt,
    space: snapshot.space,
    componentCount: snapshot.components.length,
  };
}

export async function runSnapshotList(
  options: RunSnapshotListOptions = {},
): Promise<RunSnapshotListResult> {
  const cwd = resolve(options.cwd ?? process.cwd());
  const directory = resolveSnapshotDirectory(cwd, options.dirPath);

  let entries: Array<{ name: string; isFile(): boolean }>;
  try {
    entries = await readdir(directory, { withFileTypes: true, encoding: "utf8" });
  } catch (error) {
    if (isErrnoCode(error, "ENOENT")) {
      return {
        outputSchema: SNAPSHOT_LIST_OUTPUT_SCHEMA,
        outputSchemaVersion: OUTPUT_SCHEMA_VERSION,
        directory,
        snapshots: [],
        warnings: [],
      };
    }

    throw error;
  }

  const files = entries
    .filter(
      (entry) => entry.isFile() && entry.name.endsWith(".json") && !entry.name.startsWith("."),
    )
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  const snapshots: SnapshotListItem[] = [];
  const warnings: SnapshotListWarning[] = [];

  for (const fileName of files) {
    const filePath = resolve(directory, fileName);
    let snapshot: Awaited<ReturnType<typeof readSnapshotDocument>>;
    try {
      snapshot = await readSnapshotDocument(filePath);
    } catch (error) {
      warnings.push({
        name: fileName,
        path: filePath,
        error: sanitizeErrorMessage(error),
      });
      continue;
    }

    snapshots.push({
      name: fileName,
      path: filePath,
      generatedAt: snapshot.generatedAt,
      space: snapshot.space,
      componentCount: snapshot.components.length,
    });
  }

  return {
    outputSchema: SNAPSHOT_LIST_OUTPUT_SCHEMA,
    outputSchemaVersion: OUTPUT_SCHEMA_VERSION,
    directory,
    snapshots,
    warnings,
  };
}

export async function runSnapshotInspect(
  options: RunSnapshotInspectOptions,
): Promise<RunSnapshotInspectResult> {
  if (!options.filePath || options.filePath.trim().length === 0) {
    throw new Error("Missing snapshot file path. Pass --file <path>.");
  }

  const cwd = resolve(options.cwd ?? process.cwd());
  const path = resolve(cwd, options.filePath);
  const snapshot = await readSnapshotDocument(path);

  const components = [...snapshot.components]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((component) => ({
      name: component.name,
      fieldCount: Object.keys(component.schema).length,
      isRoot: component.is_root,
      isNestable: component.is_nestable,
    }));

  return {
    outputSchema: SNAPSHOT_INSPECT_OUTPUT_SCHEMA,
    outputSchemaVersion: OUTPUT_SCHEMA_VERSION,
    path,
    generatedAt: snapshot.generatedAt,
    space: snapshot.space,
    componentCount: snapshot.components.length,
    components,
  };
}

export async function writeInitConfig(
  cwd = process.cwd(),
  preset: BuiltInPresetName = "recommended",
): Promise<string> {
  if (!builtInPlugin.configs?.[preset]) {
    throw new Error(`Unknown built-in preset "${preset}".`);
  }

  const filePath = resolve(cwd, "bloktor.config.js");

  const fileContent = `import { builtInPlugin, defineConfig } from "bloktor";

export default defineConfig({
  space: 12345,
  region: "eu",
  extends: [builtInPlugin.configs.${preset}],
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
      ...config.rules,
    },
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
      "Missing Storyblok management token. Set `token` in config or export STORYBLOK_OAUTH_TOKEN.",
    );
  }

  return token;
}

function toFixApplyFailureReason(error: unknown): string {
  if (error instanceof FixOperationApplyError) {
    return sanitizeErrorMessage(error.message);
  }

  return `Fix application failed: ${sanitizeErrorMessage(error)}`;
}

async function loadSnapshotComponents(filePath: string): Promise<Component[]> {
  const snapshot = await readSnapshotDocument(filePath);
  return snapshot.components;
}

async function readSnapshotDocument(filePath: string): Promise<{
  components: Component[];
  generatedAt?: string;
  space?: {
    id: number;
    name: string;
    region: string;
  };
}> {
  const raw = await readFile(filePath, "utf8");
  const parsed = JSON.parse(raw) as unknown;

  if (Array.isArray(parsed)) {
    return {
      components: parsed as Component[],
    };
  }

  if (isPlainObject(parsed) && Array.isArray(parsed.components)) {
    const generatedAt =
      typeof parsed.generatedAt === "string" && parsed.generatedAt.trim().length > 0
        ? parsed.generatedAt
        : undefined;
    const space = normalizeSnapshotSpace(parsed.space);

    return {
      components: parsed.components as Component[],
      generatedAt,
      space,
    };
  }

  throw new Error(
    `Snapshot at ${filePath} must be a component array or an object with a components array.`,
  );
}

async function loadSourceSnapshotFromFile(
  sourceInput: string,
  cwd: string,
  isCacheSource: boolean,
): Promise<{
  kind: "file";
  label: string;
  components: Component[];
}> {
  const resolvedPath = resolve(cwd, sourceInput);

  try {
    return {
      kind: "file",
      label: resolvedPath,
      components: await loadSnapshotComponents(resolvedPath),
    };
  } catch (error) {
    if (
      isCacheSource &&
      isPlainObject(error) &&
      typeof error.code === "string" &&
      error.code === "ENOENT"
    ) {
      throw new Error(
        `No cached snapshot found at ${resolvedPath}. Run "bloktor diff --source space:<space-id> --write-cache" first or pass --source.`,
      );
    }

    throw error;
  }
}

function resolveDiffCachePath(
  cwd: string,
  targetSpaceId: number,
  cachePath: string | undefined,
): string {
  if (cachePath && cachePath.trim().length > 0) {
    return resolve(cwd, cachePath);
  }

  return resolve(resolveSnapshotDirectory(cwd, undefined), `space-${targetSpaceId}.json`);
}

function resolveSnapshotDirectory(cwd: string, dirPath: string | undefined): string {
  if (dirPath && dirPath.trim().length > 0) {
    return resolve(cwd, dirPath);
  }

  return resolve(cwd, ".bloktor", "snapshots");
}

async function createPreFixSnapshot(input: {
  apiClient: BloktorApiClient;
  space: {
    id: number;
    name: string;
    region: string;
  };
  cwd?: string;
}): Promise<RunFixResult["preFixSnapshot"]> {
  const generatedAt = new Date().toISOString();
  const timestamp = generatedAt.replace(/[:.]/g, "-");
  const cwd = resolve(input.cwd ?? process.cwd());
  const snapshotPath = resolve(
    resolveSnapshotDirectory(cwd, undefined),
    `pre-fix-space-${input.space.id}-${timestamp}.json`,
  );

  try {
    const components = await input.apiClient.getComponents(input.space.id);
    await writeDiffCacheSnapshot(snapshotPath, {
      snapshotType: "pre-fix",
      generatedAt,
      space: {
        id: input.space.id,
        name: input.space.name,
        region: input.space.region,
      },
      components,
    });

    return {
      path: snapshotPath,
      generatedAt,
      componentCount: components.length,
    };
  } catch (error) {
    throw new Error(
      `Failed to create pre-fix snapshot before apply: ${sanitizeErrorMessage(error)}`,
    );
  }
}

async function writeDiffCacheSnapshot(
  filePath: string,
  snapshot: Record<string, unknown>,
): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
}

function buildSnapshotPayload(
  space: {
    id: number;
    name: string;
    region: string;
  },
  components: Component[],
): {
  generatedAt: string;
  space: {
    id: number;
    name: string;
    region: string;
  };
  components: Component[];
} {
  return {
    generatedAt: new Date().toISOString(),
    space: {
      id: space.id,
      name: space.name,
      region: space.region,
    },
    components,
  };
}

function parseSourceSpaceId(value: string): number | undefined {
  if (/^\d+$/.test(value)) {
    return Number(value);
  }

  const prefixedMatch = /^space:(\d+)$/.exec(value);
  if (prefixedMatch) {
    return Number(prefixedMatch[1]);
  }

  return undefined;
}

function normalizeSnapshotSpace(value: unknown):
  | {
      id: number;
      name: string;
      region: string;
    }
  | undefined {
  if (!isPlainObject(value)) {
    return undefined;
  }

  const id =
    typeof value.id === "number" && Number.isInteger(value.id) && value.id > 0
      ? value.id
      : undefined;
  const name =
    typeof value.name === "string" && value.name.trim().length > 0 ? value.name : undefined;
  const region =
    typeof value.region === "string" && value.region.trim().length > 0 ? value.region : undefined;

  if (!id || !name || !region) {
    return undefined;
  }

  return { id, name, region };
}

function isErrnoCode(error: unknown, code: string): boolean {
  if (!isPlainObject(error)) {
    return false;
  }

  return error.code === code;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function emptyFixResult(description: string): FixResult {
  return {
    applied: false,
    description,
    operations: [],
  };
}

async function writeMigrationScript(
  migrationsDir: string,
  filename: string,
  content: string,
  cwd = process.cwd(),
): Promise<string> {
  const root = resolve(cwd, migrationsDir);
  await mkdir(root, { recursive: true });

  const safeName = sanitizeFilename(filename);
  const targetPath = resolve(root, `${Date.now()}-${safeName}`);
  await writeFile(targetPath, content, "utf8");

  return targetPath;
}

function sanitizeFilename(filename: string): string {
  return filename.replace(/[^a-zA-Z0-9._-]/g, "-");
}

function createFixApiClient(
  options: RunFixOptions,
  config: ResolvedBloktorConfig,
): BloktorApiClient {
  if (options.apiClient) {
    return options.apiClient;
  }

  const token =
    options.token ??
    config.token ??
    process.env.STORYBLOK_OAUTH_TOKEN ??
    process.env.STORYBLOK_TOKEN;

  return new StoryblokManagementApiClient({
    token: requiredToken(token),
    region: options.region ?? config.region,
  });
}
