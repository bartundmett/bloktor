import { access, readdir } from "node:fs/promises";
import { constants as fsConstants } from "node:fs";
import { resolve } from "node:path";

import { compareComponentSchemas } from "../../diff/comparator.js";
import type { BloktorRuleDefinition, Finding } from "../../core/types.js";

import { resolveComponentBaseline } from "./component-baseline.js";

const RULE_ID = "drift/require-migration-for-breaking";

const requireMigrationForBreakingRule: BloktorRuleDefinition = {
  meta: {
    description: "Require migration artifacts when breaking schema drift is detected",
    category: "drift",
    defaultSeverity: "error",
    docs: {
      description:
        "Checks whether breaking schema drift is accompanied by migration files."
    },
    schema: [
      {
        type: "object",
        properties: {
          source: { type: "string" },
          target: { type: "string" },
          space: { type: "integer", minimum: 1 },
          migrationsDir: { type: "string", default: "bloktor-migrations" },
          includeProbablyBreaking: { type: "boolean", default: true }
        },
        additionalProperties: false
      }
    ]
  },
  requires: ["components"],
  async check({ space, components, api, options, settings, compareWith }) {
    const includeProbablyBreaking =
      options.includeProbablyBreaking === undefined
        ? true
        : options.includeProbablyBreaking === true;
    const baseline = await resolveComponentBaseline({
      api,
      options,
      settings,
      compareWith,
      currentSpaceId: space.id,
      settingsKey: "schemaSource"
    });

    if (baseline.kind === "skip") {
      return [];
    }

    if (baseline.kind === "error") {
      return [
        {
          ruleId: RULE_ID,
          severity: "error",
          message: baseline.message,
          target: { type: "space" },
          suggestion: "Set rule option source (file path or space:<id>) or configure compareWith."
        }
      ];
    }

    const diff = compareComponentSchemas(baseline.components, components);
    const breakingChanges = diff.changes.filter((change) => {
      if (change.classification === "breaking") {
        return true;
      }

      if (includeProbablyBreaking && change.classification === "probably-breaking") {
        return true;
      }

      return false;
    });

    if (breakingChanges.length === 0) {
      return [];
    }

    const migrationsDir = resolveMigrationsDir(options, settings);
    const migrationFiles = await listMigrationFiles(migrationsDir);
    if (migrationFiles.length > 0) {
      return [];
    }

    return [
      {
        ruleId: RULE_ID,
        severity: "error",
        message: `Detected ${breakingChanges.length} breaking schema drift change(s) vs "${baseline.label}" but found no migration files in ${migrationsDir}.`,
        target: { type: "space" },
        suggestion: "Create and commit a migration script before applying breaking schema changes."
      }
    ];
  }
};

export default requireMigrationForBreakingRule;

function resolveMigrationsDir(
  options: Record<string, unknown>,
  settings: Record<string, unknown>
): string {
  const optionDir = asString(options.migrationsDir);
  if (optionDir) {
    return resolve(process.cwd(), optionDir);
  }

  const driftSettings = asObject(settings.drift);
  const settingsDir = asString(driftSettings?.migrationsDir);
  if (settingsDir) {
    return resolve(process.cwd(), settingsDir);
  }

  return resolve(process.cwd(), "bloktor-migrations");
}

async function listMigrationFiles(dirPath: string): Promise<string[]> {
  const exists = await canAccess(dirPath);
  if (!exists) {
    return [];
  }

  const entries = await readdir(dirPath, { withFileTypes: true });
  const migrationFiles = entries
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .filter((name) => !name.startsWith("."));

  return migrationFiles;
}

async function canAccess(path: string): Promise<boolean> {
  try {
    await access(path, fsConstants.F_OK);
    return true;
  } catch {
    return false;
  }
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
