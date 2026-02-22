import { listRules } from "@bloktor/core";

import { parseTerminalOrJsonFormat } from "./options.js";

export interface ListRulesCommandOptions {
  config?: string;
  format?: "terminal" | "json";
}

export async function handleListRulesCommand(options: ListRulesCommandOptions): Promise<void> {
  const format = parseTerminalOrJsonFormat(options.format);
  const rules = await listRules({ configPath: options.config });

  if (format === "json") {
    console.log(JSON.stringify(rules, null, 2));
    return;
  }

  if (rules.length === 0) {
    console.log("No rules discovered.");
    return;
  }

  const lines: string[] = [];
  lines.push("Available rules:");

  for (const rule of rules) {
    const configured = rule.configured ? ` configured=${JSON.stringify(rule.configured)}` : "";
    const plugin = rule.source === "plugin" ? ` plugin=${rule.pluginName}` : "";

    lines.push(
      `- ${rule.id} [${rule.category}] default=${rule.defaultSeverity}${
        rule.fixable ? ` fixable=${rule.fixable}` : ""
      } source=${rule.source}${plugin}${configured}`,
    );
  }

  console.log(lines.join("\n"));
}
