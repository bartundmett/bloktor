import type { BloktorRuleDefinition, Finding } from "../../core/types.js";
import { toStringArray } from "../utils/storyblok.js";

const RULE_ID = "best-practice/no-text-for-richtext";

const TEXT_CANDIDATE_NAMES = ["body", "content", "description", "text", "copy"];

const noTextForRichtextRule: BloktorRuleDefinition = {
  meta: {
    description: "Detect text fields that likely should be richtext",
    category: "best-practice",
    defaultSeverity: "warn",
    docs: {
      description:
        "Long-form editorial fields often benefit from richtext formatting rather than plain text.",
    },
    schema: [
      {
        type: "object",
        properties: {
          candidates: {
            type: "array",
            items: { type: "string" },
            default: TEXT_CANDIDATE_NAMES,
          },
          ignoreFields: {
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
    const candidates =
      toStringArray(options.candidates).length > 0
        ? toStringArray(options.candidates)
        : TEXT_CANDIDATE_NAMES;
    const ignoreFields = new Set(toStringArray(options.ignoreFields));

    const findings: Finding[] = [];

    for (const component of components) {
      for (const [fieldName, field] of Object.entries(component.schema)) {
        if (field.type !== "text" && field.type !== "textarea") {
          continue;
        }

        const fieldPath = `${component.name}.${fieldName}`;
        if (ignoreFields.has(fieldPath)) {
          continue;
        }

        const lowerFieldName = fieldName.toLowerCase();
        const isCandidate = candidates.some((candidate) =>
          lowerFieldName.includes(candidate.toLowerCase()),
        );
        const isLong = typeof field.max_length !== "number" || field.max_length > 400;

        if (!isCandidate || !isLong) {
          continue;
        }

        findings.push({
          ruleId: RULE_ID,
          severity: "info",
          message: `Field "${fieldPath}" may be better modeled as richtext.`,
          target: { type: "field", component: component.name, field: fieldName },
          suggestion: "Consider switching to richtext for formatting flexibility.",
        });
      }
    }

    return findings;
  },
};

export default noTextForRichtextRule;
