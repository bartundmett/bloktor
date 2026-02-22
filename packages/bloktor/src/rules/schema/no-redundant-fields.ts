import type { BloktorRuleDefinition, Finding } from "../../core/types.js";
import { toStringArray } from "../utils/storyblok.js";

const RULE_ID = "schema/no-redundant-fields";

const noRedundantFieldsRule: BloktorRuleDefinition = {
  meta: {
    description: "Detect field keys duplicated across many components",
    category: "schema",
    defaultSeverity: "warn",
    docs: {
      description:
        "Highlights widespread field duplication that may indicate missing shared abstractions.",
    },
    schema: [
      {
        type: "object",
        properties: {
          minOccurrences: {
            type: "number",
            minimum: 2,
            maximum: 100,
            default: 3,
          },
          ignoreFields: {
            type: "array",
            items: { type: "string" },
            default: [],
          },
          ignoreComponents: {
            type: "array",
            items: { type: "string" },
            default: [],
          },
        },
        additionalProperties: false,
      },
    ],
  },
  requires: ["components"],
  async check({ components, options }) {
    const minOccurrences =
      typeof options.minOccurrences === "number" ? Math.max(2, options.minOccurrences) : 3;
    const ignoredFields = new Set(toStringArray(options.ignoreFields));
    const ignoredComponents = new Set(toStringArray(options.ignoreComponents));

    const usage = new Map<string, Set<string>>();

    for (const component of components) {
      if (ignoredComponents.has(component.name)) {
        continue;
      }

      for (const fieldName of Object.keys(component.schema)) {
        if (ignoredFields.has(fieldName)) {
          continue;
        }

        if (!usage.has(fieldName)) {
          usage.set(fieldName, new Set());
        }

        usage.get(fieldName)?.add(component.name);
      }
    }

    const findings: Finding[] = [];

    for (const [fieldName, componentNames] of usage) {
      if (componentNames.size < minOccurrences) {
        continue;
      }

      const sorted = [...componentNames].sort();

      findings.push({
        ruleId: RULE_ID,
        severity: "info",
        message: `Field key \"${fieldName}\" is duplicated in ${sorted.length} components: ${sorted.join(", ")}.`,
        target: { type: "space" },
        suggestion:
          "Review whether these fields should be extracted into a shared component or documented as an intentional pattern.",
      });
    }

    return findings;
  },
};

export default noRedundantFieldsRule;
