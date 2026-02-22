# Rule Reference

Bloktor ships 39 built-in rules across six categories:

| Category | Count | Focus |
|---|---|---|
| [Schema](#schema) | 6 | Field types, component structure, descriptions |
| [Hierarchy](#hierarchy) | 4 | Nesting, references, root components |
| [Naming](#naming) | 4 | Component and field key conventions |
| [Config](#config) | 9 | Space settings, permissions, assets, richtext |
| [Best Practice](#best-practice) | 9 | Grouping, tabs, editorial UX |
| [Drift](#drift) | 7 | Cross-space and snapshot comparison |

## How to read this reference

Each rule entry includes:

- **Description** — what the rule checks and why it matters
- **Severity** — default severity when no preset is used
- **Fixable** — whether `bloktor fix` can resolve findings: `safe` (automatic), `confirm` (requires confirmation), `migration` (generates migration script), or not fixable
- **Recommended / Strict** — severity and options in each built-in preset
- **Options** — configurable parameters with types and defaults

Override any rule in your config:

```js
rules: {
  "schema/max-fields": ["warn", { max: 30 }],
  "naming/component-convention": "off"
}
```

---

## Schema

Rules that validate component field types, structure, and metadata.

### `schema/no-orphan-bloks`

Detect components that are neither root nor referenced by any bloks field. Orphan components clutter the schema and cannot be inserted by editors.

| Property | Value |
|---|---|
| Default severity | `error` |
| Fixable | `confirm` |
| Recommended | `error` |
| Strict | `error` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `ignoreComponents` | `string[]` | `[]` | Components to exclude from check |

---

### `schema/no-untyped-bloks`

Require explicit component whitelists on bloks fields. Unconstrained bloks fields allow any component, which breaks frontend assumptions and makes the editor harder to use.

| Property | Value |
|---|---|
| Default severity | `error` |
| Fixable | `confirm` |
| Recommended | `error` |
| Strict | `error` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `ignoreComponents` | `string[]` | `[]` | Components to exclude |
| `ignoreFields` | `string[]` | `[]` | Field patterns to exclude (supports glob) |

---

### `schema/no-deprecated-fields`

Detect deprecated field types that should be migrated to current Storyblok equivalents.

| Property | Value |
|---|---|
| Default severity | `error` |
| Fixable | `migration` |
| Recommended | `error` |
| Strict | `error` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `deprecatedTypes` | `string[]` | `["markdown"]` | Types to flag as deprecated |
| `replacements` | `object` | `{"markdown": "richtext"}` | Suggested replacements map |

---

### `schema/require-field-description`

Require a description on every field. Descriptions give editors context about what a field is for and how to fill it in.

| Property | Value |
|---|---|
| Default severity | `warn` |
| Fixable | `safe` |
| Recommended | `warn` |
| Strict | `error` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `ignoreFieldTypes` | `string[]` | `[]` | Field types to exclude from check |

---

### `schema/max-fields`

Warn when a component defines too many fields. Large components are harder for editors to work with and often signal missing abstractions.

| Property | Value |
|---|---|
| Default severity | `warn` |
| Fixable | — |
| Recommended | `warn` · `max: 25` |
| Strict | `error` · `max: 20` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `max` | `number` (1–500) | `25` | Maximum allowed fields per component |
| `ignoreComponents` | `string[]` | `[]` | Components to exclude |

---

### `schema/no-redundant-fields`

Detect field keys duplicated across many components. Widespread duplication may indicate missing shared abstractions.

| Property | Value |
|---|---|
| Default severity | `warn` |
| Fixable | — |
| Recommended | `warn` |
| Strict | `error` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `minOccurrences` | `number` (2–100) | `3` | Minimum components with same field to flag |
| `ignoreFields` | `string[]` | `[]` | Fields to exclude |
| `ignoreComponents` | `string[]` | `[]` | Components to exclude |

---

## Hierarchy

Rules that validate component nesting, references, and root structure.

### `hierarchy/no-circular-refs`

Detect circular component references through bloks fields. Reference cycles can break editor UX and frontend rendering assumptions.

| Property | Value |
|---|---|
| Default severity | `error` |
| Fixable | — |
| Recommended | `error` |
| Strict | `error` |

No options.

---

### `hierarchy/max-nesting-depth`

Warn when the component nesting graph exceeds the allowed depth. Deep nesting increases complexity for editors and frontends.

| Property | Value |
|---|---|
| Default severity | `warn` |
| Fixable | — |
| Recommended | `warn` · `max: 4` |
| Strict | `error` · `max: 3` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `max` | `number` (1–50) | `4` | Maximum nesting depth |
| `ignoreComponents` | `string[]` | `[]` | Components to exclude |

---

### `hierarchy/require-root`

Require at least one root component. Without a root component, stories have no valid entry schema to start from.

| Property | Value |
|---|---|
| Default severity | `error` |
| Fixable | — |
| Recommended | `error` |
| Strict | `error` |

No options.

---

### `hierarchy/no-isolated-nestables`

Detect nestable components that are not referenced by any parent. Isolated nestables cannot be inserted by editors because no bloks field includes them.

| Property | Value |
|---|---|
| Default severity | `error` |
| Fixable | `confirm` |
| Recommended | `error` |
| Strict | `error` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `ignoreComponents` | `string[]` | `[]` | Components to exclude |

---

## Naming

Rules that enforce consistent naming conventions for components and fields.

### `naming/component-convention`

Enforce a naming convention for component keys. Consistent naming improves readability and reduces integration mistakes.

| Property | Value |
|---|---|
| Default severity | `warn` |
| Fixable | `migration` |
| Recommended | `warn` · `convention: "snake_case"` |
| Strict | `error` · `convention: "snake_case"` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `convention` | `"snake_case"` \| `"kebab-case"` \| `"camelCase"` \| `"PascalCase"` | `"snake_case"` | Naming convention to enforce |
| `ignoreComponents` | `string[]` | `[]` | Components to exclude |

---

### `naming/field-convention`

Enforce a naming convention for field keys. Consistent field keys simplify frontend integration and reduce mapping bugs.

| Property | Value |
|---|---|
| Default severity | `warn` |
| Fixable | `migration` |
| Recommended | `warn` · `convention: "snake_case"` |
| Strict | `error` · `convention: "snake_case"` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `convention` | `"snake_case"` \| `"kebab-case"` \| `"camelCase"` \| `"PascalCase"` | `"snake_case"` | Naming convention to enforce |
| `ignoreComponents` | `string[]` | `[]` | Components to exclude |
| `ignoreFields` | `string[]` | `[]` | Field patterns to exclude (supports glob) |

---

### `naming/no-generic-names`

Warn on generic component names that lack clear intent. Names like "content" or "item" make schemas harder to navigate and maintain.

| Property | Value |
|---|---|
| Default severity | `warn` |
| Fixable | — |
| Recommended | `warn` |
| Strict | `error` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `blocked` | `string[]` | `["content", "item", "data", "module", "block", "test", "tmp"]` | Generic names to flag |
| `ignoreComponents` | `string[]` | `[]` | Components to exclude |

---

### `naming/require-display-name`

Require display names on components. Without a display name, editors see raw technical keys instead of human-readable labels.

| Property | Value |
|---|---|
| Default severity | `warn` |
| Fixable | `safe` |
| Recommended | `warn` |
| Strict | `error` |

No options.

---

## Config

Rules that validate space settings, permissions, assets, and richtext configuration.

### `config/require-preview-url`

Warn when a space has no preview URL configured. Without a preview URL, editors cannot preview unpublished changes.

| Property | Value |
|---|---|
| Default severity | `warn` |
| Fixable | — |
| Recommended | `warn` |
| Strict | `error` |

No options.

---

### `config/require-workflow`

Warn when no custom workflow is configured. Explicit workflows improve review and publishing quality control.

| Property | Value |
|---|---|
| Default severity | `warn` |
| Fixable | — |
| Recommended | `warn` |
| Strict | `error` |

No options.

---

### `config/no-open-permissions`

Detect roles with overly broad permissions. Globally open permissions increase the risk of accidental changes by editors.

| Property | Value |
|---|---|
| Default severity | `error` |
| Fixable | — |
| Recommended | `error` |
| Strict | `error` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `ignoreRoles` | `string[]` | `[]` | Role names to exclude |

---

### `config/require-languages`

Require translatable text fields when a space has multiple languages. In multilingual spaces, textual fields should usually be marked translatable.

| Property | Value |
|---|---|
| Default severity | `warn` |
| Fixable | `safe` |
| Recommended | `warn` |
| Strict | `error` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `fieldTypes` | `string[]` | `["text", "textarea", "richtext", "markdown"]` | Field types to check |
| `ignoreFields` | `string[]` | `[]` | Fields to exclude |

---

### `config/no-empty-datasources`

Warn when datasources contain no entries. Empty datasources usually indicate incomplete setup and produce broken editor choices.

| Property | Value |
|---|---|
| Default severity | `warn` |
| Fixable | `confirm` |
| Recommended | `warn` |
| Strict | `error` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `ignoreDatasources` | `string[]` | `[]` | Datasources to exclude by name or slug |

---

### `config/require-datasource-dimension`

Require dimensions on datasources in multi-language spaces. Datasources should declare dimensions so entries can be localized.

| Property | Value |
|---|---|
| Default severity | `warn` |
| Fixable | — |
| Recommended | `warn` |
| Strict | `error` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `ignoreDatasources` | `string[]` | `[]` | Datasources to exclude by name or slug |

---

### `config/no-unconstrained-assets`

Warn when asset fields have no file type or source restrictions. Unrestricted asset fields allow incompatible media uploads.

| Property | Value |
|---|---|
| Default severity | `warn` |
| Fixable | `confirm` |
| Recommended | `warn` |
| Strict | `error` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `ignoreFields` | `string[]` | `[]` | Field patterns to exclude (supports glob) |

---

### `config/require-richtext-toolbar`

Warn when richtext fields have no curated toolbar configuration. Unrestricted toolbars give editors too many formatting options.

| Property | Value |
|---|---|
| Default severity | `warn` |
| Fixable | `confirm` |
| Recommended | `warn` |
| Strict | `error` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `ignoreFields` | `string[]` | `[]` | Field patterns to exclude (supports glob) |

---

### `config/no-unrestricted-richtext`

Disallow richtext fields with unrestricted embedded component access. Richtext fields should explicitly restrict which components can be embedded.

| Property | Value |
|---|---|
| Default severity | `error` |
| Fixable | `confirm` |
| Recommended | `error` |
| Strict | `error` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `ignoreFields` | `string[]` | `[]` | Field patterns to exclude (supports glob) |

---

## Best Practice

Rules that enforce editorial UX patterns, grouping, and component design.

### `best-practice/require-blok-group`

Warn when components are not assigned to a component group. Grouping improves editor navigation and long-term schema maintainability.

| Property | Value |
|---|---|
| Default severity | `warn` |
| Fixable | `safe` |
| Recommended | `warn` |
| Strict | `error` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `ignoreComponents` | `string[]` | `[]` | Components to exclude |
| `defaultGroup` | `string` | `"General"` | Group name to assign when fixing |

---

### `best-practice/no-empty-groups`

Warn when component groups have no assigned components. Empty groups clutter the editor sidebar.

| Property | Value |
|---|---|
| Default severity | `warn` |
| Fixable | `confirm` |
| Recommended | `warn` |
| Strict | `error` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `ignoreGroups` | `string[]` | `[]` | Groups to exclude by name or UUID |

---

### `best-practice/no-duplicate-display-names`

Warn when multiple components share the same display name. Duplicate display names confuse editors because different components look identical in UI pickers.

| Property | Value |
|---|---|
| Default severity | `warn` |
| Fixable | `safe` |
| Recommended | `warn` |
| Strict | `error` |

No options.

---

### `best-practice/require-tab-structure`

Warn when large components do not use tab structure. Tabs keep the editor interface manageable for components with many fields.

| Property | Value |
|---|---|
| Default severity | `warn` |
| Fixable | — |
| Recommended | `warn` · `minFields: 12` |
| Strict | `error` · `minFields: 8` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `minFields` | `number` (1–200) | `12` | Field count threshold for requiring tabs |
| `ignoreComponents` | `string[]` | `[]` | Components to exclude |

---

### `best-practice/require-blok-min-max`

Warn when bloks fields do not define minimum and maximum limits. Unconstrained bloks fields can lead to uncontrolled content structures.

| Property | Value |
|---|---|
| Default severity | `warn` |
| Fixable | `confirm` |
| Recommended | `warn` · `defaultMax: 10` |
| Strict | `error` · `defaultMax: 6` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `defaultMin` | `number` (0–100) | `0` | Default minimum value |
| `defaultMax` | `number` (1–100) | `10` | Default maximum value |
| `ignoreFields` | `string[]` | `[]` | Field patterns to exclude (supports glob) |

---

### `best-practice/no-single-field-bloks`

Detect wrapper components that contain only one meaningful field. Single-field wrappers often add nesting complexity without clear editorial value.

| Property | Value |
|---|---|
| Default severity | `warn` |
| Fixable | — |
| Recommended | `warn` |
| Strict | `error` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `ignoreComponents` | `string[]` | `[]` | Components to exclude |

---

### `best-practice/prefer-nestable-for-reuse`

Suggest making frequently referenced components nestable. Components referenced from multiple parents are often better modeled as explicit nestables.

| Property | Value |
|---|---|
| Default severity | `warn` |
| Fixable | — |
| Recommended | `warn` · `minReferences: 2` |
| Strict | `error` · `minReferences: 2` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `minReferences` | `number` (2–50) | `2` | Minimum parent references to suggest nestable |
| `ignoreComponents` | `string[]` | `[]` | Components to exclude |

---

### `best-practice/no-text-for-richtext`

Detect text fields that likely should be richtext. Long-form editorial fields benefit from richtext formatting rather than plain text.

| Property | Value |
|---|---|
| Default severity | `warn` |
| Fixable | — |
| Recommended | `warn` |
| Strict | `error` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `candidates` | `string[]` | `["body", "content", "description", "text", "copy"]` | Field name patterns to check |
| `ignoreFields` | `string[]` | `[]` | Fields to exclude |

---

### `best-practice/group-related-fields`

Detect components with related field clusters that lack grouping structure. Repeated field prefixes often indicate a conceptual group that should be organized with tabs.

| Property | Value |
|---|---|
| Default severity | `warn` |
| Fixable | — |
| Recommended | `warn` · `minPrefixFields: 2` |
| Strict | `error` · `minPrefixFields: 2` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `minPrefixFields` | `number` (2–20) | `2` | Minimum fields sharing a prefix to flag |
| `ignoreComponents` | `string[]` | `[]` | Components to exclude |

---

## Drift

Rules that compare schemas across spaces, snapshots, and generated artifacts. Drift rules require a `compareWith` configuration or explicit `source`/`target` options.

Important behavior notes:

- Drift checks run with one token per command execution. The configured token must be authorized for both the target and reference spaces.
- `field-renamed` findings are heuristic and can be ambiguous when multiple candidate fields share similar structure.

### `drift/cross-space-components`

Detect component schema drift between the current space and a reference space. Finds added, removed, and modified components.

| Property | Value |
|---|---|
| Default severity | `error` |
| Fixable | — |
| Recommended | `error` |
| Strict | `error` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `target` | `string` | — | Reference label (from `compareWith` config) |
| `space` | `integer` | — | Reference space ID (overrides `compareWith`) |
| `includeSafe` | `boolean` | `false` | Include non-breaking changes |
| `maxFindings` | `integer` (1–2000) | `200` | Maximum findings to report |

---

### `drift/cross-space-datasources`

Detect datasource drift between the current space and a reference space. Compares datasource definitions and entry sets.

| Property | Value |
|---|---|
| Default severity | `error` |
| Fixable | — |
| Recommended | `error` |
| Strict | `error` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `target` | `string` | — | Reference label (from `compareWith` config) |
| `space` | `integer` | — | Reference space ID (overrides `compareWith`) |
| `maxFindings` | `integer` (1–2000) | `200` | Maximum findings to report |

---

### `drift/cross-space-roles`

Detect role drift between the current space and a reference space. Compares role names and permission structures.

| Property | Value |
|---|---|
| Default severity | `warn` |
| Fixable | — |
| Recommended | `warn` |
| Strict | `error` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `target` | `string` | — | Reference label (from `compareWith` config) |
| `space` | `integer` | — | Reference space ID (overrides `compareWith`) |
| `maxFindings` | `integer` (1–2000) | `200` | Maximum findings to report |

---

### `drift/cross-space-workflows`

Detect workflow drift between the current space and a reference space. Compares workflow names and assigned content types.

| Property | Value |
|---|---|
| Default severity | `warn` |
| Fixable | — |
| Recommended | `warn` |
| Strict | `error` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `target` | `string` | — | Reference label (from `compareWith` config) |
| `space` | `integer` | — | Reference space ID (overrides `compareWith`) |
| `maxFindings` | `integer` (1–2000) | `200` | Maximum findings to report |

---

### `drift/schema-git-sync`

Detect drift between the current space schema and a git-tracked schema snapshot. Useful for enforcing that live spaces match checked-in definitions.

| Property | Value |
|---|---|
| Default severity | `error` |
| Fixable | — |
| Recommended | `error` |
| Strict | `error` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `source` | `string` | — | File path or `"space:<id>"` to use as baseline |
| `target` | `string` | — | Reference label (from `compareWith` config) |
| `space` | `integer` | — | Reference space ID (overrides `compareWith`) |
| `includeSafe` | `boolean` | `false` | Include non-breaking changes |
| `maxFindings` | `integer` (1–2000) | `200` | Maximum findings to report |

---

### `drift/types-schema-sync`

Detect drift between the component schema and generated TypeScript types. Ensures all current components appear in generated type artifacts.

| Property | Value |
|---|---|
| Default severity | `error` |
| Fixable | — |
| Recommended | `error` |
| Strict | `error` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `path` | `string` | — | Path to TypeScript types file |
| `maxFindings` | `integer` (1–2000) | `200` | Maximum findings to report |

---

### `drift/require-migration-for-breaking`

Require migration artifacts when breaking schema drift is detected. Prevents deploying breaking changes without corresponding migration scripts.

| Property | Value |
|---|---|
| Default severity | `error` |
| Fixable | — |
| Recommended | `error` |
| Strict | `error` |

**Options**

| Option | Type | Default | Description |
|---|---|---|---|
| `source` | `string` | — | File path or `"space:<id>"` to use as baseline |
| `target` | `string` | — | Reference label (from `compareWith` config) |
| `space` | `integer` | — | Reference space ID (overrides `compareWith`) |
| `migrationsDir` | `string` | `"bloktor-migrations"` | Directory containing migration scripts |
| `includeProbablyBreaking` | `boolean` | `true` | Treat "probably-breaking" as breaking |
