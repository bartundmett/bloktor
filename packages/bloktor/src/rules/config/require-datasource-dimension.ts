import type { BloktorRuleDefinition, Finding } from "../../core/types.js";
import { toStringArray } from "../utils/storyblok.js";

const RULE_ID = "config/require-datasource-dimension";

const requireDatasourceDimensionRule: BloktorRuleDefinition = {
  meta: {
    description: "Require dimensions on datasources for multi-language spaces",
    category: "config",
    defaultSeverity: "warn",
    docs: {
      description:
        "In multilingual spaces, datasources should usually declare dimensions for localized entries.",
    },
    schema: [
      {
        type: "object",
        properties: {
          ignoreDatasources: {
            type: "array",
            items: { type: "string" },
            default: [],
          },
        },
        additionalProperties: false,
      },
    ],
  },
  requires: ["spaces", "datasources"],
  async check({ space, datasources, options }) {
    if (!space.hasMultiLanguage) {
      return [];
    }

    const ignored = new Set(toStringArray(options.ignoreDatasources));
    const findings: Finding[] = [];

    for (const datasource of datasources ?? []) {
      if (ignored.has(datasource.name) || ignored.has(datasource.slug)) {
        continue;
      }

      if ((datasource.dimensions ?? []).length > 0) {
        continue;
      }

      findings.push({
        ruleId: RULE_ID,
        severity: "warn",
        message: `Datasource \"${datasource.name}\" has no dimensions in a multi-language space.`,
        target: { type: "datasource", datasource: datasource.name },
        suggestion: "Configure datasource dimensions for localized values.",
      });
    }

    return findings;
  },
};

export default requireDatasourceDimensionRule;
