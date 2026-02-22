import { runDiff } from "@bloktor/core";
import type { DiffClassification } from "@bloktor/core";

export interface DiffCommandOptions {
  space?: string;
  source?: string;
  config?: string;
  region?: string;
  token?: string;
  cacheFile?: string;
  writeCache?: boolean;
  format?: "terminal" | "json";
}

export async function handleDiffCommand(options: DiffCommandOptions): Promise<number> {
  const result = await runDiff({
    spaceId: parseOptionalNumber(options.space),
    source: options.source,
    configPath: options.config,
    region: options.region,
    token: options.token,
    cachePath: options.cacheFile,
    writeCache: options.writeCache,
  });

  if (options.format === "json") {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(formatTerminalDiff(result));
  }

  return result.counts.breaking > 0 ? 1 : 0;
}

function formatTerminalDiff(result: Awaited<ReturnType<typeof runDiff>>): string {
  const lines: string[] = [];

  lines.push(`Bloktor diff: ${result.source.label} -> space:${result.target.spaceId}`);
  lines.push(`Target space: ${result.target.name} (${result.target.region})`);
  if (result.cache?.usedAsSource) {
    lines.push(`Source cache: ${result.cache.path}`);
  }
  if (result.cache?.written) {
    lines.push(`Updated cache: ${result.cache.path}`);
  }
  lines.push("");
  lines.push(
    `Summary: ${result.counts.breaking} breaking, ${result.counts["probably-breaking"]} probably-breaking, ${result.counts.warning} warning, ${result.counts.safe} safe`,
  );

  if (result.changes.length === 0) {
    lines.push("");
    lines.push("No schema differences.");
    return lines.join("\n");
  }

  lines.push("");

  const ordered = [...result.changes].sort(
    (a, b) => severityRank(a.classification) - severityRank(b.classification),
  );

  for (const change of ordered) {
    const target = change.field
      ? `${change.component}.${change.field}`
      : change.component
        ? change.component
        : "space";

    lines.push(`[${change.classification}] ${change.kind} @ ${target}: ${change.message}`);
  }

  return lines.join("\n");
}

function severityRank(classification: DiffClassification): number {
  switch (classification) {
    case "breaking":
      return 0;
    case "probably-breaking":
      return 1;
    case "warning":
      return 2;
    case "safe":
      return 3;
    default:
      return 4;
  }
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
