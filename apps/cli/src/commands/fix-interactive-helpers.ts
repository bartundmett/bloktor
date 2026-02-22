import { confirm, isCancel, select } from "@clack/prompts";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

import {
  applyFixOperationsWithHandlers,
  runCheck,
  sanitizeErrorMessage,
  type FixOperationHandlerCatalog,
  StoryblokManagementApiClient,
} from "@bloktor/core";
import type { Finding, FixKind, FixResult, ResolvedRule } from "@bloktor/core";

export interface InteractiveFixItem {
  finding: Finding;
  fixKind: FixKind;
  result: FixResult;
}

export interface InteractiveSkipItem {
  finding: Finding;
  fixKind: FixKind;
  reason: string;
}

export interface InteractiveFixState {
  planned: InteractiveFixItem[];
  applied: InteractiveFixItem[];
  skipped: InteractiveSkipItem[];
  ignoredPatterns: Set<string>;
  migrationFiles: string[];
}

type InteractiveFindingOutcome =
  | { kind: "planned"; item: InteractiveFixItem; migrationFile?: string }
  | { kind: "applied"; item: InteractiveFixItem }
  | { kind: "skipped"; item: InteractiveSkipItem }
  | { kind: "ignored"; pattern: string; item: InteractiveSkipItem }
  | { kind: "canceled" };

export function createInteractiveFixState(): InteractiveFixState {
  return {
    planned: [],
    applied: [],
    skipped: [],
    ignoredPatterns: new Set<string>(),
    migrationFiles: [],
  };
}

export async function processInteractiveFinding(input: {
  finding: Finding;
  rule: ResolvedRule;
  dryRun: boolean;
  yes?: boolean;
  writeClient: StoryblokManagementApiClient;
  space: Awaited<ReturnType<typeof runCheck>>["space"];
  spaceId: number;
  migrationsDir: string;
  fixOperationHandlers: FixOperationHandlerCatalog;
}): Promise<InteractiveFindingOutcome> {
  const ignorePattern = toIgnorePattern(input.finding);
  const fixKind = input.rule.definition.meta.fixable;
  if (!fixKind || !input.rule.definition.fix) {
    return {
      kind: "skipped",
      item: {
        finding: input.finding,
        fixKind: "safe",
        reason: "Rule does not provide an interactive fix.",
      },
    };
  }

  const preview = await buildFixPreview({
    rule: input.rule,
    finding: input.finding,
    writeClient: input.writeClient,
    space: input.space,
  });
  if ("error" in preview) {
    return {
      kind: "skipped",
      item: {
        finding: input.finding,
        fixKind,
        reason: preview.error,
      },
    };
  }

  const decision = await requestFixDecision({
    finding: input.finding,
    fixKind,
    description: preview.result.description,
    dryRun: input.dryRun,
    ignorePattern,
  });

  if (decision === "cancel") {
    return { kind: "canceled" };
  }

  if (decision === "skip") {
    return {
      kind: "skipped",
      item: {
        finding: input.finding,
        fixKind,
        reason: "Skipped by user.",
      },
    };
  }

  if (decision === "ignore") {
    return {
      kind: "ignored",
      pattern: ignorePattern,
      item: {
        finding: input.finding,
        fixKind,
        reason: `Ignored in session (${ignorePattern}).`,
      },
    };
  }

  const confirmation = await resolveFixConfirmation({
    dryRun: input.dryRun,
    yes: input.yes,
    fixKind,
    finding: input.finding,
  });
  if (confirmation === "cancel") {
    return { kind: "canceled" };
  }
  if (confirmation === "no") {
    return {
      kind: "skipped",
      item: {
        finding: input.finding,
        fixKind,
        reason: "Confirmation declined.",
      },
    };
  }

  if (input.dryRun) {
    return {
      kind: "planned",
      item: {
        finding: input.finding,
        fixKind,
        result: preview.result,
      },
    };
  }

  return applyInteractiveFix({
    finding: input.finding,
    fixKind,
    preview: preview.result,
    writeClient: input.writeClient,
    space: input.space,
    spaceId: input.spaceId,
    migrationsDir: input.migrationsDir,
    fixOperationHandlers: input.fixOperationHandlers,
  });
}

export function isFindingFixable(finding: Finding, ruleById: Map<string, ResolvedRule>): boolean {
  const rule = ruleById.get(finding.ruleId);
  return Boolean(rule?.definition.meta.fixable && rule.definition.fix);
}

export function resolveToken(
  cliToken: string | undefined,
  configToken: string | undefined,
): string {
  const token =
    cliToken ?? configToken ?? process.env.STORYBLOK_OAUTH_TOKEN ?? process.env.STORYBLOK_TOKEN;

  if (!token) {
    throw new Error(
      "Missing Storyblok management token. Set --token, config token, or STORYBLOK_OAUTH_TOKEN.",
    );
  }

  return token;
}

export async function maybePersistIgnores(
  configPath: string | null,
  patterns: string[],
): Promise<"persisted" | "manual" | "none"> {
  if (patterns.length === 0 || !configPath) {
    return "none";
  }

  const confirmed = await confirm({
    message: `Persist ${patterns.length} ignored pattern(s) to config?`,
    initialValue: true,
  });

  if (isCancel(confirmed) || !confirmed) {
    return "none";
  }

  if (!configPath.endsWith(".json")) {
    return "manual";
  }

  const raw = await readFile(configPath, "utf8");
  const parsed = JSON.parse(raw) as {
    ignore?: string[];
  };

  const current = Array.isArray(parsed.ignore) ? parsed.ignore : [];
  parsed.ignore = [...new Set([...current, ...patterns])];

  await writeFile(configPath, `${JSON.stringify(parsed, null, 2)}\n`, "utf8");
  return "persisted";
}

async function buildFixPreview(input: {
  rule: ResolvedRule;
  finding: Finding;
  writeClient: StoryblokManagementApiClient;
  space: Awaited<ReturnType<typeof runCheck>>["space"];
}): Promise<{ result: FixResult } | { error: string }> {
  if (!input.rule.definition.fix || !input.rule.definition.meta.fixable) {
    return {
      error: "Rule is marked fixable but does not implement fix().",
    };
  }

  try {
    const result = await input.rule.definition.fix(input.finding, {
      api: input.writeClient,
      space: input.space,
      dryRun: true,
      confirm: async () => false,
    });
    return { result };
  } catch (error) {
    return {
      error: `Failed to build fix preview: ${errorMessage(error)}`,
    };
  }
}

async function requestFixDecision(input: {
  finding: Finding;
  fixKind: FixKind;
  description: string;
  dryRun: boolean;
  ignorePattern: string;
}): Promise<"apply" | "skip" | "ignore" | "cancel"> {
  const decision = await select({
    message: `[${input.fixKind}] ${input.finding.ruleId} @ ${formatFindingTarget(input.finding)}\n${input.finding.message}\n${input.description}`,
    options: [
      {
        value: "apply",
        label: input.dryRun ? "Plan this fix (dry-run)" : "Apply this fix",
      },
      {
        value: "skip",
        label: "Skip",
      },
      {
        value: "ignore",
        label: `Ignore ${input.ignorePattern}`,
      },
    ],
  });

  if (isCancel(decision)) {
    return "cancel";
  }

  return decision;
}

async function resolveFixConfirmation(input: {
  dryRun: boolean;
  yes?: boolean;
  fixKind: FixKind;
  finding: Finding;
}): Promise<"yes" | "no" | "cancel"> {
  if (input.dryRun || input.fixKind !== "confirm" || input.yes) {
    return "yes";
  }

  return confirmWithCancel(
    `Apply confirm fix for ${input.finding.ruleId} @ ${formatFindingTarget(input.finding)}?`,
  );
}

async function applyInteractiveFix(input: {
  finding: Finding;
  fixKind: FixKind;
  preview: FixResult;
  writeClient: StoryblokManagementApiClient;
  space: Awaited<ReturnType<typeof runCheck>>["space"];
  spaceId: number;
  migrationsDir: string;
  fixOperationHandlers: FixOperationHandlerCatalog;
}): Promise<InteractiveFindingOutcome> {
  try {
    if (input.fixKind === "migration") {
      if (!input.preview.migrationScript) {
        return {
          kind: "skipped",
          item: {
            finding: input.finding,
            fixKind: "migration",
            reason: "Migration fix did not return a migrationScript.",
          },
        };
      }

      const migrationFile = await writeMigrationScript(
        input.migrationsDir,
        input.preview.migrationScript.filename,
        input.preview.migrationScript.content,
      );

      return {
        kind: "planned",
        item: {
          finding: input.finding,
          fixKind: "migration",
          result: input.preview,
        },
        migrationFile,
      };
    }

    if (input.preview.operations.length > 0) {
      await applyFixOperationsWithHandlers({
        apiClient: input.writeClient,
        space: input.space,
        operations: input.preview.operations,
        handlers: input.fixOperationHandlers,
      });

      return {
        kind: "applied",
        item: {
          finding: input.finding,
          fixKind: input.fixKind,
          result: input.preview,
        },
      };
    }

    if (input.preview.applied) {
      return {
        kind: "applied",
        item: {
          finding: input.finding,
          fixKind: input.fixKind,
          result: input.preview,
        },
      };
    }

    return {
      kind: "skipped",
      item: {
        finding: input.finding,
        fixKind: input.fixKind,
        reason: "Fix returned no operations to apply and did not mark itself as applied.",
      },
    };
  } catch (error) {
    return {
      kind: "skipped",
      item: {
        finding: input.finding,
        fixKind: input.fixKind,
        reason: `Fix application failed: ${errorMessage(error)}`,
      },
    };
  }
}

function formatFindingTarget(finding: Finding): string {
  switch (finding.target.type) {
    case "space":
      return "space";
    case "component":
      return finding.target.component;
    case "field":
      return `${finding.target.component}.${finding.target.field}`;
    case "group":
      return finding.target.group;
    case "datasource":
      return finding.target.datasource;
    default:
      return "unknown";
  }
}

function toIgnorePattern(finding: Finding): string {
  switch (finding.target.type) {
    case "space":
      return "space";
    case "component":
      return finding.target.component;
    case "field":
      return `${finding.target.component}.${finding.target.field}`;
    case "group":
      return finding.target.group;
    case "datasource":
      return finding.target.datasource;
    default:
      return finding.ruleId;
  }
}

async function confirmWithCancel(message: string): Promise<"yes" | "no" | "cancel"> {
  const accepted = await confirm({
    message,
    initialValue: false,
  });

  if (isCancel(accepted)) {
    return "cancel";
  }

  return accepted ? "yes" : "no";
}

async function writeMigrationScript(
  migrationsDir: string,
  filename: string,
  content: string,
): Promise<string> {
  const root = resolve(process.cwd(), migrationsDir);
  await mkdir(root, { recursive: true });

  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, "-");
  const path = resolve(root, `${Date.now()}-${safeName}`);
  await writeFile(path, content, "utf8");

  return path;
}

function errorMessage(error: unknown): string {
  return sanitizeErrorMessage(error, [
    process.env.STORYBLOK_OAUTH_TOKEN,
    process.env.STORYBLOK_TOKEN,
  ]);
}
