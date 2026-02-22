import { runSnapshot } from "bloktor";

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
    outPath: options.out
  });

  if (options.format === "json") {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(formatTerminalSnapshot(result));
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
