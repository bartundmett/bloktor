import type { BloktorPlugin, RuleSetting } from "../core/types.js";

import noEmptyDatasourcesRule from "./config/no-empty-datasources.js";
import noOpenPermissionsRule from "./config/no-open-permissions.js";
import noUnconstrainedAssetsRule from "./config/no-unconstrained-assets.js";
import noUnrestrictedRichtextRule from "./config/no-unrestricted-richtext.js";
import requireDatasourceDimensionRule from "./config/require-datasource-dimension.js";
import requireLanguagesRule from "./config/require-languages.js";
import requirePreviewUrlRule from "./config/require-preview-url.js";
import requireRichtextToolbarRule from "./config/require-richtext-toolbar.js";
import requireWorkflowRule from "./config/require-workflow.js";
import groupRelatedFieldsRule from "./best-practice/group-related-fields.js";
import noDuplicateDisplayNamesRule from "./best-practice/no-duplicate-display-names.js";
import noEmptyGroupsRule from "./best-practice/no-empty-groups.js";
import noSingleFieldBloksRule from "./best-practice/no-single-field-bloks.js";
import noTextForRichtextRule from "./best-practice/no-text-for-richtext.js";
import preferNestableForReuseRule from "./best-practice/prefer-nestable-for-reuse.js";
import requireBlokGroupRule from "./best-practice/require-blok-group.js";
import requireBlokMinMaxRule from "./best-practice/require-blok-min-max.js";
import requireTabStructureRule from "./best-practice/require-tab-structure.js";
import crossSpaceComponentsRule from "./drift/cross-space-components.js";
import crossSpaceDatasourcesRule from "./drift/cross-space-datasources.js";
import crossSpaceRolesRule from "./drift/cross-space-roles.js";
import crossSpaceWorkflowsRule from "./drift/cross-space-workflows.js";
import requireMigrationForBreakingRule from "./drift/require-migration-for-breaking.js";
import schemaGitSyncRule from "./drift/schema-git-sync.js";
import typesSchemaSyncRule from "./drift/types-schema-sync.js";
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
  "naming/require-display-name": requireDisplayNameRule,
  "config/require-preview-url": requirePreviewUrlRule,
  "config/require-workflow": requireWorkflowRule,
  "config/no-open-permissions": noOpenPermissionsRule,
  "config/require-languages": requireLanguagesRule,
  "config/no-empty-datasources": noEmptyDatasourcesRule,
  "config/require-datasource-dimension": requireDatasourceDimensionRule,
  "config/no-unconstrained-assets": noUnconstrainedAssetsRule,
  "config/require-richtext-toolbar": requireRichtextToolbarRule,
  "config/no-unrestricted-richtext": noUnrestrictedRichtextRule,
  "best-practice/require-blok-group": requireBlokGroupRule,
  "best-practice/no-empty-groups": noEmptyGroupsRule,
  "best-practice/no-duplicate-display-names": noDuplicateDisplayNamesRule,
  "best-practice/require-tab-structure": requireTabStructureRule,
  "best-practice/require-blok-min-max": requireBlokMinMaxRule,
  "best-practice/no-single-field-bloks": noSingleFieldBloksRule,
  "best-practice/prefer-nestable-for-reuse": preferNestableForReuseRule,
  "best-practice/no-text-for-richtext": noTextForRichtextRule,
  "best-practice/group-related-fields": groupRelatedFieldsRule,
  "drift/cross-space-components": crossSpaceComponentsRule,
  "drift/cross-space-datasources": crossSpaceDatasourcesRule,
  "drift/cross-space-roles": crossSpaceRolesRule,
  "drift/cross-space-workflows": crossSpaceWorkflowsRule,
  "drift/schema-git-sync": schemaGitSyncRule,
  "drift/types-schema-sync": typesSchemaSyncRule,
  "drift/require-migration-for-breaking": requireMigrationForBreakingRule,
};

const RECOMMENDED_RULES: Record<string, RuleSetting> = {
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
  "naming/require-display-name": "warn",
  "config/require-preview-url": "warn",
  "config/require-workflow": "warn",
  "config/no-open-permissions": "error",
  "config/require-languages": "warn",
  "config/no-empty-datasources": "warn",
  "config/require-datasource-dimension": "warn",
  "config/no-unconstrained-assets": "warn",
  "config/require-richtext-toolbar": "warn",
  "config/no-unrestricted-richtext": "error",
  "best-practice/require-blok-group": "warn",
  "best-practice/no-empty-groups": "warn",
  "best-practice/no-duplicate-display-names": "warn",
  "best-practice/require-tab-structure": ["warn", { minFields: 12 }],
  "best-practice/require-blok-min-max": ["warn", { defaultMin: 0, defaultMax: 10 }],
  "best-practice/no-single-field-bloks": "warn",
  "best-practice/prefer-nestable-for-reuse": ["warn", { minReferences: 2 }],
  "best-practice/no-text-for-richtext": "warn",
  "best-practice/group-related-fields": ["warn", { minPrefixFields: 2 }],
  "drift/cross-space-components": "error",
  "drift/cross-space-datasources": "error",
  "drift/cross-space-roles": "warn",
  "drift/cross-space-workflows": "warn",
  "drift/schema-git-sync": "error",
  "drift/types-schema-sync": "error",
  "drift/require-migration-for-breaking": "error",
};

const STRICT_RULES: Record<string, RuleSetting> = {
  "schema/no-orphan-bloks": "error",
  "schema/no-untyped-bloks": "error",
  "schema/no-deprecated-fields": "error",
  "schema/require-field-description": "error",
  "schema/max-fields": ["error", { max: 20 }],
  "schema/no-redundant-fields": "error",
  "hierarchy/no-circular-refs": "error",
  "hierarchy/max-nesting-depth": ["error", { max: 3 }],
  "hierarchy/require-root": "error",
  "hierarchy/no-isolated-nestables": "error",
  "naming/component-convention": ["error", { convention: "snake_case" }],
  "naming/field-convention": ["error", { convention: "snake_case" }],
  "naming/no-generic-names": "error",
  "naming/require-display-name": "error",
  "config/require-preview-url": "error",
  "config/require-workflow": "error",
  "config/no-open-permissions": "error",
  "config/require-languages": "error",
  "config/no-empty-datasources": "error",
  "config/require-datasource-dimension": "error",
  "config/no-unconstrained-assets": "error",
  "config/require-richtext-toolbar": "error",
  "config/no-unrestricted-richtext": "error",
  "best-practice/require-blok-group": "error",
  "best-practice/no-empty-groups": "error",
  "best-practice/no-duplicate-display-names": "error",
  "best-practice/require-tab-structure": ["error", { minFields: 8 }],
  "best-practice/require-blok-min-max": ["error", { defaultMin: 0, defaultMax: 6 }],
  "best-practice/no-single-field-bloks": "error",
  "best-practice/prefer-nestable-for-reuse": ["error", { minReferences: 2 }],
  "best-practice/no-text-for-richtext": "error",
  "best-practice/group-related-fields": ["error", { minPrefixFields: 2 }],
  "drift/cross-space-components": "error",
  "drift/cross-space-datasources": "error",
  "drift/cross-space-roles": "error",
  "drift/cross-space-workflows": "error",
  "drift/schema-git-sync": "error",
  "drift/types-schema-sync": "error",
  "drift/require-migration-for-breaking": "error",
};

export const builtInPlugin: BloktorPlugin = {
  meta: {
    name: "bloktor",
    version: "0.1.0",
  },
  rules: BUILT_IN_RULES,
  configs: {
    recommended: {
      rules: RECOMMENDED_RULES,
    },
    strict: {
      rules: STRICT_RULES,
    },
  },
};
