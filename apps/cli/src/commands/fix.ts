import { runFix } from "bloktor";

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
}

export async function handleFixCommand(options: FixCommandOptions): Promise<number> {
  const dryRun = options.dryRun === true ? true : !options.apply;

  const result = await runFix({
    configPath: options.config,
    spaceId: parseOptionalNumber(options.space),
    region: options.region,
    token: options.token,
    dryRun,
    yes: options.yes,
    migrationsDir: options.migrationsDir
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

function formatTerminalFix(result: Awaited<ReturnType<typeof runFix>>): string {
  const lines: string[] = [];

  lines.push(`Bloktor fix for space ${result.space.name} (${result.space.id})`);
  lines.push(`Mode: ${result.dryRun ? "dry-run" : "apply"}`);
  lines.push(
    `Findings: ${result.totalFindings} total, ${result.fixableFindings} fixable | planned ${result.plannedCount}, applied ${result.appliedCount}, skipped ${result.skippedCount}`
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
        `- [${item.status}] ${item.fixKind} ${item.finding.ruleId}: ${item.result.description}`
      );
    }
  }

  if (result.skipped.length > 0) {
    lines.push("");
    lines.push("Skipped:");

    for (const item of result.skipped) {
      lines.push(
        `- ${item.fixKind} ${item.finding.ruleId}: ${item.reason ?? item.result.description}`
      );
    }
  }

  if (result.planned.length === 0 && result.skipped.length === 0) {
    lines.push("");
    lines.push("No fixable findings.");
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
