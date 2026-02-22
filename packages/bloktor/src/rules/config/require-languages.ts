import type { BloktorRuleDefinition, Finding } from "../../core/types.js";
import { toStringArray } from "../utils/storyblok.js";

const RULE_ID = "config/require-languages";

const DEFAULT_TEXTUAL_TYPES = ["text", "textarea", "richtext", "markdown"];

const requireLanguagesRule: BloktorRuleDefinition = {
  meta: {
    description: "Require translatable text fields when space has multiple languages",
    category: "config",
    defaultSeverity: "warn",
    fixable: "safe",
    docs: {
      description:
        "In multilingual spaces, textual fields should usually be marked translatable for localization.",
    },
    schema: [
      {
        type: "object",
        properties: {
          fieldTypes: {
            type: "array",
            items: { type: "string" },
            default: DEFAULT_TEXTUAL_TYPES,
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
  requires: ["spaces", "components"],
  async check({ space, components, options }) {
    if (!space.hasMultiLanguage) {
      return [];
    }

    const fieldTypes = new Set(
      toStringArray(options.fieldTypes).length > 0
        ? toStringArray(options.fieldTypes)
        : DEFAULT_TEXTUAL_TYPES,
    );
    const ignoreFields = new Set(toStringArray(options.ignoreFields));

    const findings: Finding[] = [];

    for (const component of components) {
      for (const [fieldName, field] of Object.entries(component.schema)) {
        if (!fieldTypes.has(field.type)) {
          continue;
        }

        const fieldPath = `${component.name}.${fieldName}`;
        if (ignoreFields.has(fieldPath)) {
          continue;
        }

        if (field.translatable === true) {
          continue;
        }

        findings.push({
          ruleId: RULE_ID,
          severity: "warn",
          message: `Field \"${fieldPath}\" is not translatable in a multi-language space.`,
          target: { type: "field", component: component.name, field: fieldName },
          suggestion:
            "Set translatable=true or ignore the field explicitly if localization is not required.",
        });
      }
    }

    return findings;
  },
  async fix(finding) {
    if (finding.target.type !== "field") {
      return {
        applied: false,
        description: "Finding target is not a field.",
        operations: [],
      };
    }

    return {
      applied: false,
      description: `Mark field "${finding.target.component}.${finding.target.field}" as translatable.`,
      operations: [
        {
          type: "update-field",
          component: finding.target.component,
          field: finding.target.field,
          changes: {
            translatable: true,
          },
        },
      ],
    };
  },
};

export default requireLanguagesRule;
