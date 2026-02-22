#!/usr/bin/env node

import { Command } from "commander";

import { handleCheckCommand } from "./commands/check.js";
import { handleDiffCommand } from "./commands/diff.js";
import { handleInitCommand } from "./commands/init.js";
import { handleListRulesCommand } from "./commands/list-rules.js";
import { handlePlaceholder } from "./commands/placeholders.js";

const program = new Command();

program
  .name("bloktor")
  .description("Lint Storyblok space setups with rules and plugins")
  .version("0.1.0");

program
  .command("check")
  .description("Prueft Space Setup gegen konfigurierte Rules.")
  .option("--space <id>", "Storyblok space id")
  .option("--config <path>", "Config path")
  .option("--region <region>", "Storyblok region (eu/us/ca/ap)")
  .option("--token <token>", "Storyblok management token")
  .option("--format <format>", "terminal|json|markdown|sarif", "terminal")
  .option(
    "--rule <rule=level>",
    "Inline override, e.g. --rule schema/require-field-description=off",
    collect,
    []
  )
  .action(async (options) => {
    process.exitCode = await handleCheckCommand(options);
  });

program
  .command("fix")
  .description("Interaktive TUI fuer Setup-Fixes.")
  .option("--space <id>", "Storyblok space id")
  .option("--dry-run", "Only preview changes")
  .option("--yes", "Skip confirmations for safe fixes")
  .action(async () => {
    await handlePlaceholder("fix", "Phase 3");
  });

program
  .command("diff")
  .description("Vergleicht Setup zwischen lokal/remote oder zwei Spaces.")
  .option("--space <id>", "Target space id")
  .option("--source <pathOrSpace>", "Source schema path or space id")
  .option("--config <path>", "Config path")
  .option("--region <region>", "Storyblok region (eu/us/ca/ap)")
  .option("--token <token>", "Storyblok management token")
  .option("--format <format>", "terminal|json", "terminal")
  .action(async (options) => {
    process.exitCode = await handleDiffCommand(options);
  });

program
  .command("init")
  .description("Erstellt eine bloktor.config.js")
  .option("--force", "Overwrite existing bloktor.config.js")
  .action(async (options) => {
    await handleInitCommand(options);
  });

program
  .command("list-rules")
  .description("Zeigt alle Rules (built-in + plugins)")
  .option("--config <path>", "Config path")
  .option("--format <format>", "terminal|json", "terminal")
  .action(async (options) => {
    await handleListRulesCommand(options);
  });

program
  .command("create-rule")
  .description("Generator fuer neue Rules")
  .action(async () => {
    await handlePlaceholder("create-rule", "Phase 3");
  });

program.parseAsync(process.argv).catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`bloktor failed: ${message}`);
  process.exitCode = 2;
});

function collect(value: string, previous: string[]): string[] {
  return [...previous, value];
}
