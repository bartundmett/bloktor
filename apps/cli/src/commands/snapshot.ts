import { runSnapshot, runSnapshotInspect, runSnapshotList } from "@bloktor/core";

export interface SnapshotCommandOptions {
  space?: string;
  config?: string;
  region?: string;
  token?: string;
  out?: string;
  format?: "terminal" | "json";
}

export async function handleSnapshotCommand(options: SnapshotCommandOptions): Promise<number> {
  const result = await runSnapshot({
    spaceId: parseOptionalNumber(options.space),
    configPath: options.config,
    region: options.region,
    token: options.token,
    outPath: options.out,
  });

  if (options.format === "json") {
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
  const result = await runSnapshotList({
    cwd: process.cwd(),
    dirPath: options.dir,
  });

  if (options.format === "json") {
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

  const result = await runSnapshotInspect({
    cwd: process.cwd(),
    filePath: options.file,
  });

  if (options.format === "json") {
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
