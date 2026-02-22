import type { BloktorPlugin } from "../core/types.js";

import maxNestingDepthRule from "./hierarchy/max-nesting-depth.js";
import noCircularRefsRule from "./hierarchy/no-circular-refs.js";
import noIsolatedNestablesRule from "./hierarchy/no-isolated-nestables.js";
import requireRootRule from "./hierarchy/require-root.js";
import componentConventionRule from "./naming/component-convention.js";
import fieldConventionRule from "./naming/field-convention.js";
import noGenericNamesRule from "./naming/no-generic-names.js";
import requireDisplayNameRule from "./naming/require-display-name.js";
import maxFieldsRule from "./schema/max-fields.js";
import noDeprecatedFieldsRule from "./schema/no-deprecated-fields.js";
import noOrphanBloksRule from "./schema/no-orphan-bloks.js";
import noRedundantFieldsRule from "./schema/no-redundant-fields.js";
import noUntypedBloksRule from "./schema/no-untyped-bloks.js";
import requireFieldDescriptionRule from "./schema/require-field-description.js";

export const BUILT_IN_RULES = {
  "schema/no-orphan-bloks": noOrphanBloksRule,
  "schema/no-untyped-bloks": noUntypedBloksRule,
  "schema/no-deprecated-fields": noDeprecatedFieldsRule,
  "schema/require-field-description": requireFieldDescriptionRule,
  "schema/max-fields": maxFieldsRule,
  "schema/no-redundant-fields": noRedundantFieldsRule,
  "hierarchy/no-circular-refs": noCircularRefsRule,
  "hierarchy/max-nesting-depth": maxNestingDepthRule,
  "hierarchy/require-root": requireRootRule,
  "hierarchy/no-isolated-nestables": noIsolatedNestablesRule,
  "naming/component-convention": componentConventionRule,
  "naming/field-convention": fieldConventionRule,
  "naming/no-generic-names": noGenericNamesRule,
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
        "schema/no-orphan-bloks": "error",
        "schema/no-untyped-bloks": "error",
        "schema/no-deprecated-fields": "error",
        "schema/require-field-description": "warn",
        "schema/max-fields": ["warn", { max: 25 }],
        "schema/no-redundant-fields": "warn",
        "hierarchy/no-circular-refs": "error",
        "hierarchy/max-nesting-depth": ["warn", { max: 4 }],
        "hierarchy/require-root": "error",
        "hierarchy/no-isolated-nestables": "error",
        "naming/component-convention": ["warn", { convention: "snake_case" }],
        "naming/field-convention": ["warn", { convention: "snake_case" }],
        "naming/no-generic-names": "warn",
        "naming/require-display-name": "warn"
      }
    }
  }
};
