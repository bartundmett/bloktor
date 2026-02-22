import type { BloktorRuleDefinition, Finding } from "../../core/types.js";
import { toStringArray } from "../utils/storyblok.js";

const RULE_ID = "config/no-empty-datasources";

const noEmptyDatasourcesRule: BloktorRuleDefinition = {
  meta: {
    description: "Warn when datasources contain no entries",
    category: "config",
    defaultSeverity: "warn",
    fixable: "confirm",
    docs: {
      description:
        "Datasources without entries often indicate incomplete setup and produce broken editor choices.",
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
  requires: ["datasources"],
  async check({ datasources, options }) {
    const ignored = new Set(toStringArray(options.ignoreDatasources));
    const findings: Finding[] = [];

    for (const datasource of datasources ?? []) {
      if (ignored.has(datasource.name) || ignored.has(datasource.slug)) {
        continue;
      }

      if ((datasource.entries ?? []).length > 0) {
        continue;
      }

      findings.push({
        ruleId: RULE_ID,
        severity: "warn",
        message: `Datasource \"${datasource.name}\" has no entries.`,
        target: { type: "datasource", datasource: datasource.name },
        suggestion: "Add entries or remove the datasource if it is no longer used.",
      });
    }

    return findings;
  },
};

export default noEmptyDatasourcesRule;
