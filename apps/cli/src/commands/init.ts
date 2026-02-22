import { existsSync } from "node:fs";

import { writeInitConfig } from "bloktor";

export interface InitCommandOptions {
  force?: boolean;
}

export async function handleInitCommand(options: InitCommandOptions): Promise<void> {
  if (existsSync("bloktor.config.js") && !options.force) {
    throw new Error("bloktor.config.js already exists. Use --force to overwrite it.");
  }

  const path = await writeInitConfig(process.cwd());
  console.log(`Created ${path}`);
}
