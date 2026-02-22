import type { BloktorRuleDefinition, Finding } from "../../core/types.js";
import { toStringArray } from "../utils/storyblok.js";

const RULE_ID = "schema/no-deprecated-fields";

const DEFAULT_DEPRECATED_TYPES = ["markdown"];
const DEFAULT_REPLACEMENTS: Record<string, string> = {
  markdown: "richtext"
};

const noDeprecatedFieldsRule: BloktorRuleDefinition = {
  meta: {
    description: "Detect deprecated field types",
    category: "schema",
    defaultSeverity: "error",
    fixable: "migration",
    docs: {
      description:
        "Highlights field types that should be migrated to currently supported or preferred Storyblok types."
    },
    schema: [
      {
        type: "object",
        properties: {
          deprecatedTypes: {
            type: "array",
            items: { type: "string" },
            default: DEFAULT_DEPRECATED_TYPES
          },
          replacements: {
            type: "object",
            additionalProperties: { type: "string" },
            default: DEFAULT_REPLACEMENTS
          }
        },
        additionalProperties: false
      }
    ]
  },
  requires: ["components"],
  async check({ components, options }) {
    const deprecatedTypes = new Set(
      toStringArray(options.deprecatedTypes).length > 0
        ? toStringArray(options.deprecatedTypes)
        : DEFAULT_DEPRECATED_TYPES
    );
    const replacements = readReplacementMap(options.replacements);

    const findings: Finding[] = [];

    for (const component of components) {
      for (const [fieldName, field] of Object.entries(component.schema)) {
        if (!deprecatedTypes.has(field.type)) {
          continue;
        }

        const replacement = replacements[field.type];
        const suffix = replacement ? ` Use \"${replacement}\" instead.` : "";

        findings.push({
          ruleId: RULE_ID,
          severity: "error",
          message: `Field \"${component.name}.${fieldName}\" uses deprecated type \"${field.type}\".${suffix}`,
          target: { type: "field", component: component.name, field: fieldName },
          suggestion:
            replacement !== undefined
              ? `Plan a migration from \"${field.type}\" to \"${replacement}\".`
              : "Plan a migration to a supported field type."
        });
      }
    }

    return findings;
  }
};

export default noDeprecatedFieldsRule;

function readReplacementMap(value: unknown): Record<string, string> {
  if (!isPlainObject(value)) {
    return { ...DEFAULT_REPLACEMENTS };
  }

  const replacements: Record<string, string> = {};

  for (const [key, replacement] of Object.entries(value)) {
    if (typeof replacement === "string") {
      replacements[key] = replacement;
    }
  }

  return {
    ...DEFAULT_REPLACEMENTS,
    ...replacements
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
