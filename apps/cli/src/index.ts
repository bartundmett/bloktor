#!/usr/bin/env node

import { Command } from "commander";
import { sanitizeErrorMessage } from "@bloktor/core";

import { handleCheckCommand } from "./commands/check.js";
import { handleCreateConfigCommand } from "./commands/create-config.js";
import { handleCreatePluginCommand } from "./commands/create-plugin.js";
import { handleCreateRuleCommand } from "./commands/create-rule.js";
import { handleDiagnoseCommand } from "./commands/diagnose.js";
import { handleDiffCommand } from "./commands/diff.js";
import { handleFixCommand } from "./commands/fix.js";
import { handleInitCommand } from "./commands/init.js";
import { handleListRulesCommand } from "./commands/list-rules.js";
import {
  handleSnapshotCommand,
  handleSnapshotInspectCommand,
  handleSnapshotListCommand,
} from "./commands/snapshot.js";
import { parseOptionalRegion } from "./commands/options.js";

const program = new Command();

program
  .name("bloktor")
  .description("Lint Storyblok space setups with rules and plugins")
  .version("0.1.0");

program
  .command("check")
  .description("Check a space against configured rules.")
  .option("--space <id>", "Storyblok space id")
  .option("--config <path>", "Config path")
  .option("--region <region>", "Storyblok region (eu/us/ca/ap)", parseRegionOption)
  .option("--token <token>", "Storyblok management token")
  .option(
    "--format <format>",
    "terminal|json|markdown|sarif or plugin reporter id (<namespace>/<name>)",
    "terminal",
  )
  .option(
    "--rule <rule=level>",
    "Inline override, e.g. --rule schema/require-field-description=off",
    collect,
    [],
  )
  .option("--strict", "Exit with code 2 when warnings are present")
  .action(async (options) => {
    process.exitCode = await handleCheckCommand(options);
  });

program
  .command("diagnose")
  .description("Generate a consolidated diagnostics report for CI and automation.")
  .option("--space <id>", "Storyblok space id")
  .option("--config <path>", "Config path")
  .option("--region <region>", "Storyblok region (eu/us/ca/ap)", parseRegionOption)
  .option("--token <token>", "Storyblok management token")
  .option(
    "--rule <rule=level>",
    "Inline override, e.g. --rule schema/require-field-description=off",
    collect,
    [],
  )
  .option("--fail-on <policy>", "none|error|warning", "error")
  .option("--limit <number>", "Number of findings to show in terminal format", "12")
  .option("--format <format>", "terminal|json", "terminal")
  .action(async (options) => {
    process.exitCode = await handleDiagnoseCommand(options);
  });

program
  .command("fix")
  .description("Run fixable rules (dry-run by default).")
  .option("--space <id>", "Storyblok space id")
  .option("--config <path>", "Config path")
  .option("--region <region>", "Storyblok region (eu/us/ca/ap)", parseRegionOption)
  .option("--token <token>", "Storyblok management token")
  .option("--apply", "Apply fix operations (dry-run is default)")
  .option("--dry-run", "Only preview changes")
  .option("--yes", "Skip confirmations for confirm fixes")
  .option("--no-interactive", "Disable interactive fix prompts")
  .option("--format <format>", "terminal|json", "terminal")
  .option(
    "--migrations-dir <path>",
    "Directory for generated migration scripts",
    "bloktor-migrations",
  )
  .action(async (options) => {
    process.exitCode = await handleFixCommand(options);
  });

program
  .command("diff")
  .description("Compare schemas between local/remote sources or two spaces.")
  .option("--space <id>", "Target space id")
  .option(
    "--source <pathOrSpace>",
    "Source schema path or source space id. If omitted, uses cached snapshot.",
  )
  .option("--config <path>", "Config path")
  .option("--region <region>", "Storyblok region (eu/us/ca/ap)", parseRegionOption)
  .option("--token <token>", "Storyblok management token")
  .option(
    "--cache-file <path>",
    "Local snapshot cache path (default: .bloktor/snapshots/space-<target>.json)",
  )
  .option("--write-cache", "Write current target schema snapshot to cache")
  .option("--format <format>", "terminal|json", "terminal")
  .action(async (options) => {
    process.exitCode = await handleDiffCommand(options);
  });

const snapshotCommand = program
  .command("snapshot")
  .description("Write a local schema snapshot to .bloktor/snapshots.")
  .option("--space <id>", "Storyblok space id")
  .option("--config <path>", "Config path")
  .option("--region <region>", "Storyblok region (eu/us/ca/ap)", parseRegionOption)
  .option("--token <token>", "Storyblok management token")
  .option("--out <path>", "Output snapshot path (default: .bloktor/snapshots/space-<id>.json)")
  .option("--format <format>", "terminal|json", "terminal")
  .action(async (options) => {
    process.exitCode = await handleSnapshotCommand(options);
  });

snapshotCommand
  .command("list")
  .description("List local snapshots from .bloktor/snapshots.")
  .option("--dir <path>", "Snapshot directory (default: .bloktor/snapshots)")
  .option("--format <format>", "terminal|json", "terminal")
  .action(async (options, command) => {
    const format = command.parent?.opts()?.format;
    process.exitCode = await handleSnapshotListCommand({ ...options, format });
  });

snapshotCommand
  .command("inspect")
  .description("Show snapshot details for a file.")
  .requiredOption("--file <path>", "Snapshot file path")
  .option("--format <format>", "terminal|json", "terminal")
  .action(async (options, command) => {
    const format = command.parent?.opts()?.format;
    process.exitCode = await handleSnapshotInspectCommand({ ...options, format });
  });

program
  .command("init")
  .description("Create a bloktor.config.js")
  .option("--force", "Overwrite existing bloktor.config.js")
  .option("--preset <preset>", "recommended|strict", "recommended")
  .action(async (options) => {
    await handleInitCommand(options);
  });

program
  .command("list-rules")
  .description("List all rules (built-in + plugins)")
  .option("--config <path>", "Config path")
  .option("--format <format>", "terminal|json", "terminal")
  .action(async (options) => {
    await handleListRulesCommand(options);
  });

program
  .command("create-rule")
  .description("Generate a new rule scaffold")
  .requiredOption("--name <namespace/rule-name>", "Rule id, e.g. local/require-seo-fields")
  .option("--category <category>", "schema|hierarchy|naming|config|best-practice|drift", "schema")
  .option("--out-dir <path>", "Output directory", "bloktor-rules")
  .option("--force", "Overwrite existing files")
  .action(async (options) => {
    await handleCreateRuleCommand(options);
  });

program
  .command("create-plugin")
  .description("Generate a new Bloktor plugin package")
  .requiredOption(
    "--name <package>",
    "Plugin package name, e.g. bloktor-plugin-example or @scope/bloktor-plugin-example",
  )
  .option("--namespace <name>", "Rule namespace (default: package suffix after bloktor-plugin-)")
  .option("--rule-name <name>", "Starter rule name", "example-rule")
  .option("--out-dir <path>", "Output directory (default: package folder)")
  .option("--force", "Overwrite existing generated files")
  .action(async (options) => {
    await handleCreatePluginCommand(options);
  });

program
  .command("create-config")
  .description("Generate a new shareable config package")
  .requiredOption(
    "--name <package>",
    "Config package name, e.g. bloktor-config-acme or @scope/bloktor-config-acme",
  )
  .option("--preset <preset>", "recommended|strict", "recommended")
  .option("--out-dir <path>", "Output directory (default: package folder)")
  .option("--force", "Overwrite existing generated files")
  .action(async (options) => {
    await handleCreateConfigCommand(options);
  });

program.parseAsync(process.argv).catch((error: unknown) => {
  const message = sanitizeErrorMessage(error, [
    process.env.STORYBLOK_OAUTH_TOKEN,
    process.env.STORYBLOK_TOKEN,
  ]);
  console.error(`bloktor failed: ${message}`);
  process.exitCode = 2;
});

function collect(value: string, previous: string[]): string[] {
  return [...previous, value];
}

function parseRegionOption(value: string): string {
  const region = parseOptionalRegion(value);
  if (!region) {
    throw new Error("--region must not be empty.");
  }

  return region;
}
