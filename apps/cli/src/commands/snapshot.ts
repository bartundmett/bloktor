import { runSnapshot, runSnapshotInspect, runSnapshotList } from "@bloktor/core";

import { parseOptionalRegion, parseOptionalSpace, parseTerminalOrJsonFormat } from "./options.js";

export interface SnapshotCommandOptions {
  space?: string;
  config?: string;
  region?: string;
  token?: string;
  out?: string;
  format?: "terminal" | "json";
}

export async function handleSnapshotCommand(options: SnapshotCommandOptions): Promise<number> {
  const format = parseTerminalOrJsonFormat(options.format);
  const result = await runSnapshot({
    spaceId: parseOptionalSpace(options.space),
    configPath: options.config,
    region: parseOptionalRegion(options.region),
    token: options.token,
    outPath: options.out,
  });

  if (format === "json") {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(formatTerminalSnapshot(result));
  }

  return 0;
}

export interface SnapshotListCommandOptions {
  dir?: string;
  format?: "terminal" | "json";
}

export async function handleSnapshotListCommand(
  options: SnapshotListCommandOptions,
): Promise<number> {
  const format = parseTerminalOrJsonFormat(options.format);
  const result = await runSnapshotList({
    cwd: process.cwd(),
    dirPath: options.dir,
  });

  if (format === "json") {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(formatTerminalSnapshotList(result));
  }

  return 0;
}

export interface SnapshotInspectCommandOptions {
  file?: string;
  format?: "terminal" | "json";
}

export async function handleSnapshotInspectCommand(
  options: SnapshotInspectCommandOptions,
): Promise<number> {
  if (!options.file) {
    throw new Error("--file is required.");
  }
  const format = parseTerminalOrJsonFormat(options.format);

  const result = await runSnapshotInspect({
    cwd: process.cwd(),
    filePath: options.file,
  });

  if (format === "json") {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(formatTerminalSnapshotInspect(result));
  }

  return 0;
}

function formatTerminalSnapshot(result: Awaited<ReturnType<typeof runSnapshot>>): string {
  const lines: string[] = [];
  lines.push("Bloktor snapshot saved");
  lines.push(`Space: ${result.space.name} (${result.space.id})`);
  lines.push(`Region: ${result.space.region}`);
  lines.push(`Components: ${result.componentCount}`);
  lines.push(`Path: ${result.snapshotPath}`);
  lines.push(`Generated: ${result.generatedAt}`);
  return lines.join("\n");
}

function formatTerminalSnapshotList(result: Awaited<ReturnType<typeof runSnapshotList>>): string {
  const lines: string[] = [];
  lines.push(`Snapshot directory: ${result.directory}`);
  lines.push(`Found snapshots: ${result.snapshots.length}`);

  if (result.snapshots.length === 0) {
    return lines.join("\n");
  }

  lines.push("");
  for (const snapshot of result.snapshots) {
    const header = snapshot.space
      ? `${snapshot.name} (${snapshot.space.name} #${snapshot.space.id})`
      : snapshot.name;
    lines.push(`- ${header}`);
    lines.push(`  components: ${snapshot.componentCount}`);
    lines.push(`  path: ${snapshot.path}`);
    if (snapshot.generatedAt) {
      lines.push(`  generated: ${snapshot.generatedAt}`);
    }
  }

  if (result.warnings.length > 0) {
    lines.push("");
    lines.push(`Skipped invalid snapshots: ${result.warnings.length}`);
    for (const warning of result.warnings.slice(0, 5)) {
      lines.push(`- ${warning.name}: ${warning.error}`);
    }
    if (result.warnings.length > 5) {
      lines.push(`- ...and ${result.warnings.length - 5} more`);
    }
  }

  return lines.join("\n");
}

function formatTerminalSnapshotInspect(
  result: Awaited<ReturnType<typeof runSnapshotInspect>>,
): string {
  const lines: string[] = [];
  lines.push(`Snapshot: ${result.path}`);
  if (result.space) {
    lines.push(`Space: ${result.space.name} (${result.space.id})`);
    lines.push(`Region: ${result.space.region}`);
  }
  if (result.generatedAt) {
    lines.push(`Generated: ${result.generatedAt}`);
  }
  lines.push(`Components: ${result.componentCount}`);

  if (result.components.length > 0) {
    lines.push("");
    lines.push("Component overview:");
    for (const component of result.components) {
      lines.push(
        `- ${component.name} | fields: ${component.fieldCount} | root: ${component.isRoot ? "yes" : "no"} | nestable: ${component.isNestable ? "yes" : "no"}`,
      );
    }
  }

  return lines.join("\n");
}
