import { confirm, intro, isCancel, note, outro, select } from "@clack/prompts";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

import {
  runCheck,
  runFix,
  sanitizeErrorMessage,
  StoryblokManagementApiClient,
} from "@bloktor/core";
import type { Finding, FixKind, FixResult, ResolvedRule } from "@bloktor/core";

export interface FixCommandOptions {
  space?: string;
  config?: string;
  region?: string;
  token?: string;
  dryRun?: boolean;
  apply?: boolean;
  yes?: boolean;
  format?: "terminal" | "json";
  migrationsDir?: string;
  interactive?: boolean;
}

export async function handleFixCommand(options: FixCommandOptions): Promise<number> {
  const dryRun = options.dryRun === true ? true : !options.apply;
  const spaceId = parseOptionalNumber(options.space);
  const interactive = shouldRunInteractive(options);

  if (interactive) {
    return runInteractiveFix(options, dryRun, spaceId);
  }

  const result = await runFix({
    configPath: options.config,
    spaceId,
    region: options.region,
    token: options.token,
    dryRun,
    yes: options.yes,
    migrationsDir: options.migrationsDir,
  });

  if (options.format === "json") {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(formatTerminalFix(result));
  }

  if (!result.dryRun && result.skippedCount > 0) {
    return 2;
  }

  return 0;
}

async function runInteractiveFix(
  options: FixCommandOptions,
  dryRun: boolean,
  spaceId: number | undefined,
): Promise<number> {
  intro(`Bloktor fix (${dryRun ? "dry-run" : "apply"})`);

  const checkResult = await runCheck({
    configPath: options.config,
    spaceId,
    region: options.region,
    token: options.token,
  });

  const token = resolveToken(options.token, checkResult.config.token);
  const writeClient = new StoryblokManagementApiClient({
    token,
    region: options.region ?? checkResult.config.region,
  });

  const ruleById = new Map(checkResult.activeRules.map((rule) => [rule.id, rule]));
  const fixable = checkResult.findings.filter((finding) => isFindingFixable(finding, ruleById));

  if (fixable.length === 0) {
    outro("No fixable findings.");
    return 0;
  }

  const planned: Array<{ finding: Finding; fixKind: FixKind; result: FixResult }> = [];
  const applied: Array<{ finding: Finding; fixKind: FixKind; result: FixResult }> = [];
  const skipped: Array<{ finding: Finding; fixKind: FixKind; reason: string }> = [];
  const ignoredPatterns = new Set<string>();
  const migrationFiles: string[] = [];

  for (const finding of fixable) {
    const rule = ruleById.get(finding.ruleId);
    if (!rule?.definition.meta.fixable || !rule.definition.fix) {
      continue;
    }

    const ignorePattern = toIgnorePattern(finding);
    if (ignoredPatterns.has(ignorePattern)) {
      skipped.push({
        finding,
        fixKind: rule.definition.meta.fixable,
        reason: `Ignored in this session (${ignorePattern}).`,
      });
      continue;
    }

    let preview: FixResult;
    try {
      preview = await rule.definition.fix(finding, {
        api: writeClient,
        space: checkResult.space,
        dryRun: true,
        confirm: async () => false,
      });
    } catch (error) {
      skipped.push({
        finding,
        fixKind: rule.definition.meta.fixable,
        reason: `Failed to build fix preview: ${errorMessage(error)}`,
      });
      continue;
    }

    const decision = await select({
      message: `[${rule.definition.meta.fixable}] ${finding.ruleId} @ ${formatFindingTarget(finding)}\n${finding.message}\n${preview.description}`,
      options: [
        {
          value: "apply",
          label: dryRun ? "Plan this fix (dry-run)" : "Apply this fix",
        },
        {
          value: "skip",
          label: "Skip",
        },
        {
          value: "ignore",
          label: `Ignore ${ignorePattern}`,
        },
      ],
    });

    if (isCancel(decision)) {
      outro("Fix session canceled.");
      return 130;
    }

    if (decision === "skip") {
      skipped.push({
        finding,
        fixKind: rule.definition.meta.fixable,
        reason: "Skipped by user.",
      });
      continue;
    }

    if (decision === "ignore") {
      ignoredPatterns.add(ignorePattern);
      skipped.push({
        finding,
        fixKind: rule.definition.meta.fixable,
        reason: `Ignored in session (${ignorePattern}).`,
      });
      continue;
    }

    const confirmationResult =
      dryRun || rule.definition.meta.fixable !== "confirm" || options.yes
        ? "yes"
        : await confirmWithCancel(
            `Apply confirm fix for ${finding.ruleId} @ ${formatFindingTarget(finding)}?`,
          );

    if (confirmationResult === "cancel") {
      outro("Fix session canceled.");
      return 130;
    }

    if (confirmationResult === "no") {
      skipped.push({
        finding,
        fixKind: rule.definition.meta.fixable,
        reason: "Confirmation declined.",
      });
      continue;
    }

    if (dryRun) {
      planned.push({
        finding,
        fixKind: rule.definition.meta.fixable,
        result: preview,
      });
      continue;
    }

    try {
      if (rule.definition.meta.fixable === "migration") {
        if (!preview.migrationScript) {
          skipped.push({
            finding,
            fixKind: "migration",
            reason: "Migration fix did not return a migrationScript.",
          });
          continue;
        }

        const migrationFile = await writeMigrationScript(
          options.migrationsDir ?? "bloktor-migrations",
          preview.migrationScript.filename,
          preview.migrationScript.content,
        );
        migrationFiles.push(migrationFile);
        planned.push({
          finding,
          fixKind: "migration",
          result: preview,
        });
        continue;
      }

      if (preview.operations.length > 0 && writeClient.applyFixOperations) {
        await writeClient.applyFixOperations(checkResult.space.id, preview.operations);
        applied.push({
          finding,
          fixKind: rule.definition.meta.fixable,
          result: preview,
        });
        continue;
      }

      if (preview.applied) {
        applied.push({
          finding,
          fixKind: rule.definition.meta.fixable,
          result: preview,
        });
        continue;
      }

      skipped.push({
        finding,
        fixKind: rule.definition.meta.fixable,
        reason: "Fix returned no operations to apply.",
      });
    } catch (error) {
      skipped.push({
        finding,
        fixKind: rule.definition.meta.fixable,
        reason: `Fix application failed: ${errorMessage(error)}`,
      });
    }
  }

  const persistedIgnore = await maybePersistIgnores(checkResult.configPath, [...ignoredPatterns]);

  const summary = formatInteractiveSummary({
    spaceName: checkResult.space.name,
    spaceId: checkResult.space.id,
    dryRun,
    totalFindings: checkResult.findings.length,
    fixableFindings: fixable.length,
    planned,
    applied,
    skipped,
    migrationFiles,
    persistedIgnore,
  });

  note(summary, "Fix Summary");
  outro("Fix session completed.");

  if (!dryRun && skipped.length > 0) {
    return 2;
  }

  return 0;
}

function formatTerminalFix(result: Awaited<ReturnType<typeof runFix>>): string {
  const lines: string[] = [];

  lines.push(`Bloktor fix for space ${result.space.name} (${result.space.id})`);
  lines.push(`Mode: ${result.dryRun ? "dry-run" : "apply"}`);
  if (!result.dryRun) {
    lines.push(
      "Warning: apply mode is non-atomic. Failed operations do not roll back earlier successful operations.",
    );
  }
  lines.push(
    `Findings: ${result.totalFindings} total, ${result.fixableFindings} fixable | planned ${result.plannedCount}, applied ${result.appliedCount}, skipped ${result.skippedCount}`,
  );

  if (result.migrationFiles.length > 0) {
    lines.push("Migration scripts:");
    for (const file of result.migrationFiles) {
      lines.push(`- ${file}`);
    }
  }

  if (result.planned.length > 0) {
    lines.push("");
    lines.push("Planned/Applied:");

    for (const item of result.planned) {
      lines.push(
        `- [${item.status}] ${item.fixKind} ${item.finding.ruleId}: ${item.result.description}`,
      );
    }
  }

  if (result.skipped.length > 0) {
    lines.push("");
    lines.push("Skipped:");

    for (const item of result.skipped) {
      lines.push(
        `- ${item.fixKind} ${item.finding.ruleId}: ${item.reason ?? item.result.description}`,
      );
    }
  }

  if (result.planned.length === 0 && result.skipped.length === 0) {
    lines.push("");
    lines.push("No fixable findings.");
  }

  return lines.join("\n");
}

function formatInteractiveSummary(input: {
  spaceName: string;
  spaceId: number;
  dryRun: boolean;
  totalFindings: number;
  fixableFindings: number;
  planned: Array<{ finding: Finding; fixKind: FixKind; result: FixResult }>;
  applied: Array<{ finding: Finding; fixKind: FixKind; result: FixResult }>;
  skipped: Array<{ finding: Finding; fixKind: FixKind; reason: string }>;
  migrationFiles: string[];
  persistedIgnore: "persisted" | "manual" | "none";
}): string {
  const lines: string[] = [];
  lines.push(`Space: ${input.spaceName} (${input.spaceId})`);
  lines.push(`Mode: ${input.dryRun ? "dry-run" : "apply"}`);
  if (!input.dryRun) {
    lines.push(
      "Warning: apply mode is non-atomic. Failed operations do not roll back earlier successful operations.",
    );
  }
  lines.push(`Findings: ${input.totalFindings} total, ${input.fixableFindings} fixable`);
  lines.push(
    `Results: ${input.applied.length} applied, ${input.planned.length} planned, ${input.skipped.length} skipped`,
  );

  if (input.migrationFiles.length > 0) {
    lines.push("Migration scripts:");
    for (const file of input.migrationFiles) {
      lines.push(`- ${file}`);
    }
  }

  if (input.skipped.length > 0) {
    lines.push("Skipped:");
    for (const item of input.skipped.slice(0, 8)) {
      lines.push(`- ${item.finding.ruleId}: ${item.reason}`);
    }
    if (input.skipped.length > 8) {
      lines.push(`- ...and ${input.skipped.length - 8} more`);
    }
  }

  if (input.persistedIgnore === "persisted") {
    lines.push("Ignored patterns were persisted to config.");
  } else if (input.persistedIgnore === "manual") {
    lines.push("Ignored patterns require manual config update (non-JSON config).");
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

function isFindingFixable(finding: Finding, ruleById: Map<string, ResolvedRule>): boolean {
  const rule = ruleById.get(finding.ruleId);
  return Boolean(rule?.definition.meta.fixable && rule.definition.fix);
}

function shouldRunInteractive(options: FixCommandOptions): boolean {
  if (options.format === "json") {
    return false;
  }

  if (options.interactive === false) {
    return false;
  }

  return Boolean(process.stdin.isTTY && process.stdout.isTTY);
}

function resolveToken(cliToken: string | undefined, configToken: string | undefined): string {
  const token =
    cliToken ?? configToken ?? process.env.STORYBLOK_OAUTH_TOKEN ?? process.env.STORYBLOK_TOKEN;

  if (!token) {
    throw new Error(
      "Missing Storyblok management token. Set --token, config token, or STORYBLOK_OAUTH_TOKEN.",
    );
  }

  return token;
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

async function maybePersistIgnores(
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
