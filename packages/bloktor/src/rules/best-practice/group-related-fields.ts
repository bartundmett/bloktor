import type { BloktorRuleDefinition, Finding } from "../../core/types.js";
import { toStringArray } from "../utils/storyblok.js";

const RULE_ID = "best-practice/group-related-fields";

const groupRelatedFieldsRule: BloktorRuleDefinition = {
  meta: {
    description: "Detect components with related field clusters lacking grouping structure",
    category: "best-practice",
    defaultSeverity: "warn",
    docs: {
      description:
        "Repeated field prefixes often indicate a conceptual group that should be organized in tabs.",
    },
    schema: [
      {
        type: "object",
        properties: {
          minPrefixFields: {
            type: "number",
            minimum: 2,
            maximum: 20,
            default: 2,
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
    const minPrefixFields =
      typeof options.minPrefixFields === "number" ? options.minPrefixFields : 2;
    const ignored = new Set(toStringArray(options.ignoreComponents));

    const findings: Finding[] = [];

    for (const component of components) {
      if (ignored.has(component.name)) {
        continue;
      }

      const hasTabs = Object.values(component.schema).some((field) => field.type === "tab");
      if (hasTabs) {
        continue;
      }

      const prefixCounts = new Map<string, number>();

      for (const fieldName of Object.keys(component.schema)) {
        const [prefix] = fieldName.split("_");
        if (!prefix || prefix.length < 3 || !fieldName.includes("_")) {
          continue;
        }

        prefixCounts.set(prefix, (prefixCounts.get(prefix) ?? 0) + 1);
      }

      const relatedPrefixes = [...prefixCounts.entries()]
        .filter(([, count]) => count >= minPrefixFields)
        .map(([prefix]) => prefix);

      if (relatedPrefixes.length === 0) {
        continue;
      }

      findings.push({
        ruleId: RULE_ID,
        severity: "info",
        message: `Component "${component.name}" has related field clusters (${relatedPrefixes.join(", ")}) without tab grouping.`,
        target: { type: "component", component: component.name },
        suggestion: "Group related fields into tabs for improved editor usability.",
      });
    }

    return findings;
  },
};

export default groupRelatedFieldsRule;
