import type { BloktorRuleDefinition } from "../../core/types.js";
import {
  buildComponentGraph,
  computeDeepestNestingDepth,
  toStringArray,
} from "../utils/storyblok.js";

const RULE_ID = "hierarchy/max-nesting-depth";

const maxNestingDepthRule: BloktorRuleDefinition = {
  meta: {
    description: "Warn when the component nesting graph is deeper than allowed",
    category: "hierarchy",
    defaultSeverity: "warn",
    docs: {
      description:
        "Controls hierarchy complexity by limiting maximum depth of nested bloks references.",
    },
    schema: [
      {
        type: "object",
        properties: {
          max: {
            type: "number",
            minimum: 1,
            maximum: 50,
            default: 4,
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
    const max = typeof options.max === "number" ? options.max : 4;
    const ignored = new Set(toStringArray(options.ignoreComponents));

    const filteredComponents = components.filter((component) => !ignored.has(component.name));

    if (filteredComponents.length === 0) {
      return [];
    }

    const graph = buildComponentGraph(filteredComponents);
    const roots = filteredComponents
      .filter((component) => component.is_root)
      .map((component) => component.name);

    const deepest = computeDeepestNestingDepth(graph, roots);

    if (deepest <= max) {
      return [];
    }

    return [
      {
        ruleId: RULE_ID,
        severity: "warn",
        message: `Maximum nesting depth is ${deepest}, exceeding configured limit ${max}.`,
        target: { type: "space" },
        suggestion: "Flatten nested structures or split deep branches into separate components.",
      },
    ];
  },
};

export default maxNestingDepthRule;
