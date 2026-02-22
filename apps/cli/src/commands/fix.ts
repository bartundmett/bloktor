import { intro, note, outro } from "@clack/prompts";

import {
  createFixOperationHandlerCatalog,
  runCheck,
  runFix,
  runSnapshot,
  sanitizeErrorMessage,
  StoryblokManagementApiClient,
} from "@bloktor/core";
import type { Finding } from "@bloktor/core";

import {
  createInteractiveFixState,
  isFindingFixable,
  maybePersistIgnores,
  processInteractiveFinding,
  resolveToken,
  type InteractiveFixItem,
  type InteractiveSkipItem,
} from "./fix-interactive-helpers.js";
import {
  parseOptionalRegion,
  parseOptionalSpace,
  parseTerminalOrJsonFormat,
  type StoryblokRegion,
} from "./options.js";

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
  const spaceId = parseOptionalSpace(options.space);
  const region = parseOptionalRegion(options.region);
  const format = parseTerminalOrJsonFormat(options.format);
  const interactive = shouldRunInteractive(options, format);

  if (interactive) {
    return runInteractiveFix(options, dryRun, spaceId, region);
  }

  const result = await runFix({
    configPath: options.config,
    spaceId,
    region,
    token: options.token,
    dryRun,
    yes: options.yes,
    migrationsDir: options.migrationsDir,
  });

  if (format === "json") {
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
  region: StoryblokRegion | undefined,
): Promise<number> {
  intro(`Bloktor fix (${dryRun ? "dry-run" : "apply"})`);

  const checkResult = await runCheck({
    configPath: options.config,
    spaceId,
    region,
    token: options.token,
  });

  const token = resolveToken(options.token, checkResult.config.token);
  const writeClient = new StoryblokManagementApiClient({
    token,
    region: region ?? checkResult.config.region,
  });

  const ruleById = new Map(checkResult.activeRules.map((rule) => [rule.id, rule]));
  const fixOperationHandlers = createFixOperationHandlerCatalog(checkResult.config);
  const fixable = checkResult.findings.filter((finding) => isFindingFixable(finding, ruleById));

  if (fixable.length === 0) {
    outro("No fixable findings.");
    return 0;
  }

  const state = createInteractiveFixState();
  const preFixSnapshotPath = !dryRun
    ? await createInteractivePreFixSnapshot({
        options,
        spaceId: checkResult.space.id,
        region,
        writeClient,
      })
    : null;

  for (const finding of fixable) {
    const rule = ruleById.get(finding.ruleId);
    if (!rule?.definition.meta.fixable || !rule.definition.fix) {
      continue;
    }

    const ignorePattern = toIgnorePattern(finding);
    if (state.ignoredPatterns.has(ignorePattern)) {
      state.skipped.push({
        finding,
        fixKind: rule.definition.meta.fixable,
        reason: `Ignored in this session (${ignorePattern}).`,
      });
      continue;
    }

    const outcome = await processInteractiveFinding({
      finding,
      rule,
      dryRun,
      yes: options.yes,
      writeClient,
      space: checkResult.space,
      spaceId: checkResult.space.id,
      migrationsDir: options.migrationsDir ?? "bloktor-migrations",
      fixOperationHandlers,
    });

    if (outcome.kind === "canceled") {
      outro("Fix session canceled.");
      return 130;
    }

    if (outcome.kind === "ignored") {
      state.ignoredPatterns.add(outcome.pattern);
      state.skipped.push(outcome.item);
      continue;
    }

    if (outcome.kind === "skipped") {
      state.skipped.push(outcome.item);
      continue;
    }

    if (outcome.kind === "planned") {
      state.planned.push(outcome.item);
      if (outcome.migrationFile) {
        state.migrationFiles.push(outcome.migrationFile);
      }
      continue;
    }

    if (outcome.kind === "applied") {
      state.applied.push(outcome.item);
      continue;
    }
  }

  const persistedIgnore = await maybePersistIgnores(checkResult.configPath, [
    ...state.ignoredPatterns,
  ]);

  const summary = formatInteractiveSummary({
    spaceName: checkResult.space.name,
    spaceId: checkResult.space.id,
    dryRun,
    preFixSnapshotPath,
    totalFindings: checkResult.findings.length,
    fixableFindings: fixable.length,
    planned: state.planned,
    applied: state.applied,
    skipped: state.skipped,
    migrationFiles: state.migrationFiles,
    persistedIgnore,
  });

  note(summary, "Fix Summary");
  outro("Fix session completed.");

  if (!dryRun && state.skipped.length > 0) {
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
    if (result.preFixSnapshot) {
      lines.push(`Pre-fix snapshot: ${result.preFixSnapshot.path}`);
    }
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
  preFixSnapshotPath: string | null;
  totalFindings: number;
  fixableFindings: number;
  planned: InteractiveFixItem[];
  applied: InteractiveFixItem[];
  skipped: InteractiveSkipItem[];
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
    if (input.preFixSnapshotPath) {
      lines.push(`Pre-fix snapshot: ${input.preFixSnapshotPath}`);
    }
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

function shouldRunInteractive(options: FixCommandOptions, format: "terminal" | "json"): boolean {
  if (format === "json") {
    return false;
  }

  if (options.interactive === false) {
    return false;
  }

  if (isCiEnvironment()) {
    return false;
  }

  return Boolean(process.stdin.isTTY && process.stdout.isTTY);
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

function isCiEnvironment(): boolean {
  const raw = process.env.CI;
  if (!raw) {
    return false;
  }

  const normalized = raw.trim().toLowerCase();
  return normalized !== "0" && normalized !== "false";
}

async function createInteractivePreFixSnapshot(input: {
  options: FixCommandOptions;
  spaceId: number;
  region: StoryblokRegion | undefined;
  writeClient: StoryblokManagementApiClient;
}): Promise<string> {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outPath = `.bloktor/snapshots/pre-fix-space-${input.spaceId}-${timestamp}.json`;

  try {
    const snapshot = await runSnapshot({
      configPath: input.options.config,
      spaceId: input.spaceId,
      region: input.region,
      token: input.options.token,
      outPath,
      apiClient: input.writeClient,
    });

    return snapshot.snapshotPath;
  } catch (error) {
    throw new Error(
      `Failed to create pre-fix snapshot before apply: ${sanitizeErrorMessage(error)}`,
    );
  }
}
