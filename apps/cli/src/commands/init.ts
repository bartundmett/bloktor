import { existsSync } from "node:fs";

import { writeInitConfig } from "@bloktor/core";

export interface InitCommandOptions {
  force?: boolean;
  preset?: "recommended" | "strict";
}

export async function handleInitCommand(options: InitCommandOptions): Promise<void> {
  if (existsSync("bloktor.config.js") && !options.force) {
    throw new Error("bloktor.config.js already exists. Use --force to overwrite it.");
  }

  const preset = options.preset ?? "recommended";
  const path = await writeInitConfig(process.cwd(), preset);
  console.log(`Created ${path} using built-in preset "${preset}"`);
}
