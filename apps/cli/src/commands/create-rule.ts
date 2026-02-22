import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

import type { RuleCategory } from "@bloktor/core";

const RULE_CATEGORIES: RuleCategory[] = [
  "schema",
  "hierarchy",
  "naming",
  "config",
  "best-practice",
  "drift",
];

export interface CreateRuleCommandOptions {
  name?: string;
  category?: RuleCategory;
  outDir?: string;
  force?: boolean;
}

export async function handleCreateRuleCommand(options: CreateRuleCommandOptions): Promise<void> {
  if (!options.name) {
    throw new Error("--name is required. Example: --name local/require-seo-fields");
  }

  const { ruleId, ruleName } = parseRuleId(options.name);
  const category = normalizeCategory(options.category);
  const outDir = resolve(process.cwd(), options.outDir ?? "bloktor-rules");

  const ruleFile = resolve(outDir, `${ruleName}.ts`);
  const testFile = resolve(outDir, `${ruleName}.test.ts`);

  if (!options.force && (existsSync(ruleFile) || existsSync(testFile))) {
    throw new Error(
      `Rule files already exist (${ruleFile} or ${testFile}). Use --force to overwrite.`,
    );
  }

  await mkdir(outDir, { recursive: true });

  await writeFile(ruleFile, renderRuleTemplate(ruleId, category), "utf8");
  await writeFile(testFile, renderTestTemplate(ruleName), "utf8");

  console.log(`Created ${ruleFile}`);
  console.log(`Created ${testFile}`);
  console.log(`Add \"${ruleId}\" under plugins/rules in your bloktor.config.js.`);
}

function parseRuleId(input: string): { ruleId: string; ruleName: string } {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error("Rule name cannot be empty.");
  }

  const ruleId = trimmed.includes("/") ? trimmed : `local/${trimmed}`;
  const [, ruleName] = ruleId.split("/");

  if (!ruleName || !/^[a-z0-9-]+$/.test(ruleName)) {
    throw new Error("Rule name must use lowercase letters, numbers, and dashes.");
  }

  return { ruleId, ruleName };
}

function normalizeCategory(value: RuleCategory | undefined): RuleCategory {
  if (value && RULE_CATEGORIES.includes(value)) {
    return value;
  }

  return "schema";
}

function renderRuleTemplate(ruleId: string, category: RuleCategory): string {
  return `import type { BloktorRuleDefinition } from "bloktor";

const rule: BloktorRuleDefinition = {
  meta: {
    description: "TODO: describe what this rule checks",
    category: "${category}",
    defaultSeverity: "warn",
    docs: {
      description: "TODO: add docs text"
    },
    schema: [
      {
        type: "object",
        properties: {},
        additionalProperties: false
      }
    ]
  },
  requires: ["components"],
  async check({ components }) {
    // TODO: implement logic
    void components;

    return [];
  }
};

export default rule;

export const ruleId = "${ruleId}";
`;
}

function renderTestTemplate(ruleName: string): string {
  return `import { describe } from "vitest";

import { RuleTester } from "bloktor/testing";
import rule from "./${ruleName}.js";

const tester = new RuleTester(rule);

describe("${ruleName}", () => {
  tester.valid([
    {
      name: "placeholder valid case",
      components: []
    }
  ]);

  tester.invalid([
    {
      name: "placeholder invalid case",
      components: [],
      expectedFindings: [
        { message: /replace me/ }
      ]
    }
  ]);
});
`;
}
