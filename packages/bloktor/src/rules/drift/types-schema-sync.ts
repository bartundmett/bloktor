import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import type { BloktorRuleDefinition, Finding } from "../../core/types.js";

const RULE_ID = "drift/types-schema-sync";

const typesSchemaSyncRule: BloktorRuleDefinition = {
  meta: {
    description: "Detect drift between component schema and generated TypeScript types",
    category: "drift",
    defaultSeverity: "error",
    docs: {
      description: "Checks whether all current components appear in the generated type artifacts.",
    },
    schema: [
      {
        type: "object",
        properties: {
          path: { type: "string" },
          maxFindings: { type: "integer", minimum: 1, maximum: 2000, default: 200 },
        },
        additionalProperties: false,
      },
    ],
  },
  requires: ["components"],
  async check({ components, options, settings }) {
    const maxFindings = typeof options.maxFindings === "number" ? options.maxFindings : 200;
    const path = resolveTypesPath(options, settings);

    if (!path) {
      return [];
    }

    let sourceText: string;
    try {
      sourceText = await readFile(path, "utf8");
    } catch (error) {
      return [
        {
          ruleId: RULE_ID,
          severity: "error",
          message: `Unable to read TypeScript types file at ${path}: ${toErrorMessage(error)}`,
          target: { type: "space" },
          suggestion: "Generate types or configure the correct path for this rule.",
        },
      ];
    }

    const findings: Finding[] = [];

    for (const component of components) {
      if (hasTypeHint(sourceText, component.name)) {
        continue;
      }

      findings.push({
        ruleId: RULE_ID,
        severity: "warn",
        message: `Component "${component.name}" is missing from types file ${path}.`,
        target: { type: "component", component: component.name },
        suggestion: "Regenerate TypeScript component types.",
      });

      if (findings.length >= maxFindings) {
        findings.push({
          ruleId: RULE_ID,
          severity: "warn",
          message: `Type drift output capped at ${maxFindings} findings.`,
          target: { type: "space" },
          suggestion: "Increase maxFindings in rule options to inspect full drift output.",
        });
        break;
      }
    }

    return findings;
  },
};

export default typesSchemaSyncRule;

function hasTypeHint(source: string, componentName: string): boolean {
  const pascalName = toPascalCase(componentName);
  const candidates = [
    `"${componentName}"`,
    `'${componentName}'`,
    `interface ${pascalName}`,
    `type ${pascalName}`,
    `Storyblok${pascalName}`,
  ];

  return candidates.some((candidate) => source.includes(candidate));
}

function toPascalCase(value: string): string {
  return value
    .replace(/[_-]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .split(/\s+/)
    .filter((part) => part.length > 0)
    .map((part) => part[0].toUpperCase() + part.slice(1).toLowerCase())
    .join("");
}

function resolveTypesPath(
  options: Record<string, unknown>,
  settings: Record<string, unknown>,
): string | null {
  const optionPath = asString(options.path);
  if (optionPath) {
    return resolve(process.cwd(), optionPath);
  }

  const driftSettings = asObject(settings.drift);
  const fromDriftSettings = asString(driftSettings?.typesPath);
  if (fromDriftSettings) {
    return resolve(process.cwd(), fromDriftSettings);
  }

  return null;
}

function asString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asObject(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }

  return value as Record<string, unknown>;
}

function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
