import type { BloktorRuleDefinition } from "../../core/types.js";

const RULE_ID = "config/require-preview-url";

const requirePreviewUrlRule: BloktorRuleDefinition = {
  meta: {
    description: "Warn when a space has no preview URL configured",
    category: "config",
    defaultSeverity: "warn",
    docs: {
      description:
        "Ensures editors can preview unpublished changes by requiring a configured preview URL.",
    },
  },
  requires: ["spaces"],
  async check({ space }) {
    const hasDomain = typeof space.domain === "string" && space.domain.trim().length > 0;
    const hasEnvironmentLocation =
      space.environments?.some(
        (environment) =>
          typeof environment.location === "string" && environment.location.trim().length > 0,
      ) ?? false;

    if (hasDomain || hasEnvironmentLocation) {
      return [];
    }

    return [
      {
        ruleId: RULE_ID,
        severity: "warn",
        message: "No preview URL is configured for this space.",
        target: { type: "space" },
        suggestion: "Set a domain or environment preview URL in Storyblok space settings.",
      },
    ];
  },
};

export default requirePreviewUrlRule;
