import type { BloktorPlugin } from "../core/types.js";

import requireRootRule from "./hierarchy/require-root.js";
import requireDisplayNameRule from "./naming/require-display-name.js";
import requireFieldDescriptionRule from "./schema/require-field-description.js";

export const BUILT_IN_RULES = {
  "schema/require-field-description": requireFieldDescriptionRule,
  "hierarchy/require-root": requireRootRule,
  "naming/require-display-name": requireDisplayNameRule
};

export const builtInPlugin: BloktorPlugin = {
  meta: {
    name: "bloktor",
    version: "0.1.0"
  },
  rules: BUILT_IN_RULES,
  configs: {
    recommended: {
      rules: {
        "schema/require-field-description": "warn",
        "hierarchy/require-root": "error",
        "naming/require-display-name": "warn"
      }
    }
  }
};
