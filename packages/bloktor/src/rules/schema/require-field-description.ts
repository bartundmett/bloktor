import type { BloktorRuleDefinition, Finding } from "../../core/types.js";

const RULE_ID = "schema/require-field-description";

const requireFieldDescriptionRule: BloktorRuleDefinition = {
  meta: {
    description: "Require a description on every field",
    category: "schema",
    defaultSeverity: "warn",
    fixable: "safe",
    docs: {
      description:
        "Ensures editors get enough context by requiring field descriptions for component fields.",
    },
    schema: [
      {
        type: "object",
        properties: {
          ignoreFieldTypes: {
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
    const ignoreFieldTypes = toStringArray(options.ignoreFieldTypes);
    const findings: Finding[] = [];

    for (const component of components) {
      for (const [fieldName, field] of Object.entries(component.schema)) {
        if (ignoreFieldTypes.includes(field.type)) {
          continue;
        }

        if (typeof field.description === "string" && field.description.trim().length > 0) {
          continue;
        }

        findings.push({
          ruleId: RULE_ID,
          severity: "warn",
          message: `Field \"${fieldName}\" on component \"${component.name}\" is missing a description.`,
          target: { type: "field", component: component.name, field: fieldName },
          suggestion: `Add a concise description for \"${fieldName}\" to improve editor guidance.`,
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

    const description = `TODO: Describe ${humanizeFieldName(finding.target.field)}.`;

    return {
      applied: false,
      description: `Add field description for "${finding.target.component}.${finding.target.field}".`,
      operations: [
        {
          type: "update-field",
          component: finding.target.component,
          field: finding.target.field,
          changes: {
            description,
          },
        },
      ],
    };
  },
};

export default requireFieldDescriptionRule;

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((item): item is string => typeof item === "string");
}

function humanizeFieldName(field: string): string {
  return field
    .replace(/[_-]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}
