import { createJiti } from "jiti";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import type {
  BloktorConfig,
  BloktorConfigInput,
  LoadedConfig,
  ResolvedBloktorConfig,
  RuleSetting,
  RunCheckOptions
} from "./types.js";

const DEFAULT_CONFIG_FILES = [
  "bloktor.config.ts",
  "bloktor.config.mjs",
  "bloktor.config.js",
  "bloktor.config.cjs",
  ".bloktorrc.json"
];

const DEFAULT_REGION = "eu";

interface LoadConfigOptions extends Omit<RunCheckOptions, "apiClient"> {
  allowMissingConfig?: boolean;
}

export function defineConfig<T extends BloktorConfigInput>(config: T): T {
  return config;
}

export async function loadConfig(options: LoadConfigOptions = {}): Promise<LoadedConfig> {
  const cwd = resolve(options.cwd ?? process.cwd());
  const configPath = await resolveConfigPath(cwd, options.configPath);

  if (!configPath) {
    if (options.allowMissingConfig) {
      return {
        path: null,
        config: normalizeConfig({
          space: options.spaceId,
          region: options.region,
          token: options.token,
          rules: options.ruleOverrides
        })
      };
    }

    throw new Error(
      `No Bloktor config found in ${cwd}. Expected one of: ${DEFAULT_CONFIG_FILES.join(", ")}.`
    );
  }

  const rawConfig = await loadConfigFile(configPath);
  const flatConfigs = flattenConfig(rawConfig);

  const mergedFromFile = flatConfigs.reduce<BloktorConfig>(
    (acc, current) => mergeConfigs(acc, current),
    {}
  );

  const withCliOverrides = mergeConfigs(mergedFromFile, {
    space: options.spaceId,
    region: options.region,
    token: options.token,
    rules: options.ruleOverrides
  });

  return {
    path: configPath,
    config: normalizeConfig(withCliOverrides)
  };
}

export function normalizeConfig(config: BloktorConfig): ResolvedBloktorConfig {
  return {
    space: config.space,
    region: config.region ?? DEFAULT_REGION,
    token: config.token,
    plugins: config.plugins ?? {},
    rules: config.rules ?? {},
    settings: config.settings ?? {},
    ignore: unique(config.ignore ?? []),
    compareWith: config.compareWith ?? {}
  };
}

export function mergeConfigs(base: BloktorConfig, next: BloktorConfig): BloktorConfig {
  return {
    space: next.space ?? base.space,
    region: next.region ?? base.region,
    token: next.token ?? base.token,
    plugins: {
      ...(base.plugins ?? {}),
      ...(next.plugins ?? {})
    },
    rules: {
      ...(base.rules ?? {}),
      ...(next.rules ?? {})
    },
    settings: mergePlainObject(base.settings, next.settings),
    ignore: unique([...(base.ignore ?? []), ...(next.ignore ?? [])]),
    compareWith: {
      ...(base.compareWith ?? {}),
      ...(next.compareWith ?? {})
    }
  };
}

export function parseInlineRuleOverride(input: string): Record<string, RuleSetting> {
  const [ruleId, rawLevel] = input.split("=");

  if (!ruleId || !rawLevel) {
    throw new Error(`Invalid --rule value "${input}". Expected "rule/id=level".`);
  }

  const level = rawLevel.trim();

  if (!["off", "warn", "error", "0", "1", "2"].includes(level)) {
    throw new Error(
      `Invalid rule level "${rawLevel}" for ${ruleId}. Use off|warn|error|0|1|2.`
    );
  }

  if (level === "0" || level === "1" || level === "2") {
    return { [ruleId.trim()]: Number(level) as 0 | 1 | 2 };
  }

  return { [ruleId.trim()]: level as "off" | "warn" | "error" };
}

async function resolveConfigPath(cwd: string, configPath?: string): Promise<string | null> {
  if (configPath) {
    const absolute = resolve(cwd, configPath);

    if (!existsSync(absolute)) {
      throw new Error(`Config file not found: ${absolute}`);
    }

    return absolute;
  }

  for (const candidate of DEFAULT_CONFIG_FILES) {
    const absolute = resolve(cwd, candidate);
    if (existsSync(absolute)) {
      return absolute;
    }
  }

  return null;
}

async function loadConfigFile(configPath: string): Promise<BloktorConfigInput> {
  if (configPath.endsWith(".json")) {
    const raw = await readFile(configPath, "utf8");
    const parsed = JSON.parse(raw) as BloktorConfig;

    if (parsed.plugins && Object.keys(parsed.plugins).length > 0) {
      throw new Error(
        "Plugin imports are not supported in .bloktorrc.json. Use bloktor.config.js/ts for plugins."
      );
    }

    return parsed;
  }

  let loadedModule: unknown;

  if (configPath.endsWith(".ts")) {
    const jiti = createJiti(import.meta.url, { interopDefault: true });
    loadedModule = await jiti.import(configPath);
  } else {
    loadedModule = await import(pathToFileURL(configPath).href);
  }

  return extractConfigExport(loadedModule, configPath);
}

function extractConfigExport(moduleValue: unknown, configPath: string): BloktorConfigInput {
  if (moduleValue && typeof moduleValue === "object" && "default" in moduleValue) {
    const defaultExport = (moduleValue as { default: unknown }).default;
    if (Array.isArray(defaultExport) || isPlainObject(defaultExport)) {
      return defaultExport as BloktorConfigInput;
    }
  }

  if (Array.isArray(moduleValue) || isPlainObject(moduleValue)) {
    return moduleValue as BloktorConfigInput;
  }

  throw new Error(`Config at ${configPath} must export an object or an array of objects.`);
}

function flattenConfig(input: BloktorConfigInput): BloktorConfig[] {
  return flattenConfigInternal(input, new Set<object>());
}

function flattenConfigInternal(input: BloktorConfigInput, stack: Set<object>): BloktorConfig[] {
  if (Array.isArray(input)) {
    return input.flatMap((entry) => flattenConfigInternal(entry, stack));
  }

  if (!isPlainObject(input)) {
    throw new Error("Each config entry must be an object.");
  }

  const config = input as BloktorConfig;

  if (stack.has(config)) {
    throw new Error("Detected circular config extends chain.");
  }

  stack.add(config);

  const flattened: BloktorConfig[] = [];

  for (const extension of config.extends ?? []) {
    flattened.push(...flattenConfigInternal(extension, stack));
  }

  const { extends: _ignored, ...rest } = config;
  flattened.push(rest);

  stack.delete(config);

  return flattened;
}

function mergePlainObject(
  base: Record<string, unknown> | undefined,
  next: Record<string, unknown> | undefined
): Record<string, unknown> {
  if (!base && !next) {
    return {};
  }

  if (!base) {
    return structuredClone(next ?? {});
  }

  if (!next) {
    return structuredClone(base);
  }

  const merged: Record<string, unknown> = { ...base };

  for (const [key, nextValue] of Object.entries(next)) {
    const baseValue = merged[key];

    if (isPlainObject(baseValue) && isPlainObject(nextValue)) {
      merged[key] = mergePlainObject(baseValue, nextValue);
      continue;
    }

    merged[key] = nextValue;
  }

  return merged;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}
