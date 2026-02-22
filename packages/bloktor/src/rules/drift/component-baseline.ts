import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import type { BloktorApiClient, Component, RuleContext } from "../../core/types.js";

import { resolveDriftTarget } from "./utils.js";

export type BaselineResolution =
  | {
      kind: "baseline";
      label: string;
      components: Component[];
    }
  | {
      kind: "skip";
    }
  | {
      kind: "error";
      message: string;
    };

export async function resolveComponentBaseline(input: {
  api: BloktorApiClient;
  options: Record<string, unknown>;
  settings: RuleContext["settings"];
  compareWith: RuleContext["compareWith"];
  currentSpaceId?: number;
  settingsKey?: string;
}): Promise<BaselineResolution> {
  const explicitSource = readSourceValue(
    input.options,
    input.settings,
    input.settingsKey ?? "schemaSource",
  );

  if (explicitSource) {
    return loadFromExplicitSource(explicitSource, input.api);
  }

  const driftTarget = resolveDriftTarget(input.compareWith, input.options);
  if (driftTarget.kind !== "skip") {
    if (driftTarget.kind === "error") {
      return {
        kind: "error",
        message: driftTarget.message,
      };
    }

    try {
      const components = await input.api.getComponents(driftTarget.target.reference.space);
      return {
        kind: "baseline",
        label: `${driftTarget.target.label} (${driftTarget.target.reference.space})`,
        components,
      };
    } catch (error) {
      return {
        kind: "error",
        message: `Unable to load baseline components from "${driftTarget.target.label}" (${driftTarget.target.reference.space}): ${toErrorMessage(error)}`,
      };
    }
  }

  if (typeof input.currentSpaceId !== "number" || input.currentSpaceId <= 0) {
    return { kind: "skip" };
  }

  const defaultSnapshotPath = resolve(
    process.cwd(),
    ".bloktor",
    "snapshots",
    `space-${input.currentSpaceId}.json`,
  );

  try {
    const components = await loadSnapshotComponents(defaultSnapshotPath);
    return {
      kind: "baseline",
      label: defaultSnapshotPath,
      components,
    };
  } catch (error) {
    if (isErrnoCode(error, "ENOENT")) {
      return { kind: "skip" };
    }

    return {
      kind: "error",
      message: `Unable to load baseline components from ${defaultSnapshotPath}: ${toErrorMessage(error)}`,
    };
  }
}

function readSourceValue(
  options: Record<string, unknown>,
  settings: RuleContext["settings"],
  settingsKey: string,
): string | null {
  const source = asString(options.source);
  if (source) {
    return source;
  }

  const driftSettings = asObject(settings.drift);
  const fromSettings = asString(driftSettings?.[settingsKey]);
  if (fromSettings) {
    return fromSettings;
  }

  return null;
}

async function loadFromExplicitSource(
  source: string,
  api: BloktorApiClient,
): Promise<BaselineResolution> {
  const sourceSpaceId = parseSourceSpaceId(source);
  if (sourceSpaceId !== undefined) {
    try {
      const components = await api.getComponents(sourceSpaceId);
      return {
        kind: "baseline",
        label: `space:${sourceSpaceId}`,
        components,
      };
    } catch (error) {
      return {
        kind: "error",
        message: `Unable to load baseline components from space:${sourceSpaceId}: ${toErrorMessage(error)}`,
      };
    }
  }

  const absolutePath = resolve(process.cwd(), source);

  try {
    const components = await loadSnapshotComponents(absolutePath);
    return {
      kind: "baseline",
      label: absolutePath,
      components,
    };
  } catch (error) {
    return {
      kind: "error",
      message: `Unable to load baseline components from ${absolutePath}: ${toErrorMessage(error)}`,
    };
  }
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

  throw new Error("Snapshot must be a component array or an object with a components array.");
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

function asString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asObject(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }

  return value as Record<string, unknown>;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isErrnoCode(error: unknown, code: string): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  return (error as { code?: unknown }).code === code;
}
