# Configuration

Bloktor resolves config from one of these files (in order):

1. `bloktor.config.ts`
2. `bloktor.config.mjs`
3. `bloktor.config.js`
4. `bloktor.config.cjs`
5. `.bloktorrc.json`

Use JavaScript/TypeScript config for full features (especially plugins).

## Recommended JS config

```js
import { defineConfig } from "bloktor";
import recommended from "bloktor-config-recommended";

export default defineConfig({
  space: 12345,
  region: "eu",
  token: process.env.STORYBLOK_OAUTH_TOKEN,
  extends: [recommended],
  rules: {
    "schema/max-fields": ["warn", { max: 20 }],
    "naming/component-convention": ["error", { convention: "snake_case" }]
  },
  settings: {
    acme: {
      requiredLocales: ["en", "de"]
    }
  },
  ignore: [
    "legacy_*",
    "legacy_page.*"
  ],
  compareWith: {
    prod: { space: 67890, region: "eu" }
  }
});
```

## JSON fallback config

`.bloktorrc.json` is supported for simple setups and `extends`, but it cannot import plugins.

```json
{
  "space": 12345,
  "extends": ["recommended", "bloktor-config-recommended"],
  "rules": {
    "schema/max-fields": "off"
  }
}
```

If a JSON config chain includes plugin objects, Bloktor fails with an explicit error.

## Config fields

| Field | Type | Default | Description |
|---|---|---|---|
| `space` | `number` | — | Target Storyblok space ID |
| `region` | `"eu" \| "us" \| "ca" \| "ap"` | `"eu"` | API region for space requests |
| `token` | `string` | env lookup | Management API token (CLI/config/env resolution still applies) |
| `extends` | `BloktorConfigInput[]` | `[]` | Presets or config modules to merge |
| `plugins` | `Record<string, BloktorPlugin>` | `{}` | Plugin map by namespace (`rules`, optional `configs`, optional `reporters`, optional `fixOperationHandlers`) |
| `rules` | `Record<string, RuleSetting>` | `{}` | Rule severity/options map |
| `settings` | `Record<string, unknown>` | `{}` | Global plugin/rule settings |
| `ignore` | `string[]` | `[]` | Target patterns to suppress findings |
| `compareWith` | `Record<string, { space: number; region?: string }>` | `{}` | Named reference spaces for drift rules |

`compareWith` references are used by drift rules as source targets. Bloktor currently uses one management token per run, so that token must have access to every referenced space.

CLI-only inputs such as `--config`, `--rule`, and `--strict` are runtime flags and are not persisted config fields.

## Rule settings

Each rule supports:

- severity only: `"off" | "warn" | "error"` or `0 | 1 | 2`
- severity + options: `["warn", { ...options }]`

Example:

```js
rules: {
  "schema/no-untyped-bloks": "error",
  "hierarchy/max-nesting-depth": ["warn", { max: 3 }]
}
```

Inline override from CLI:

```bash
npx bloktor check --rule schema/no-untyped-bloks=off
```

See the [Rule Reference](./rules.md) for all available rules, options, and preset defaults.

## Extends behavior

`extends` accepts:

- built-in aliases: `"recommended"`, `"strict"`, `"bloktor:recommended"`, `"bloktor:strict"`
- npm packages exporting config objects/arrays
- local config modules
- inline config objects

Merge behavior is deterministic:

- scalar fields (`space`, `region`, `token`): later value wins
- `plugins`, `rules`, `compareWith`: shallow merged, later keys win
- `settings`: deep merged per nested object key
- `ignore`: concatenated and deduplicated

## Ignore matching behavior

`ignore` patterns are matched against finding targets, not rule IDs.

Candidates used for matching:

- space finding: `space`
- component finding: `<component>`
- field finding: `<component>.<field>` and `<component>`
- group finding: `<group>`
- datasource finding: `<datasource>`

Patterns use `minimatch` syntax.

## Built-in presets

In JS config:

```js
import { builtInPlugin, defineConfig } from "bloktor";

export default defineConfig({
  extends: [builtInPlugin.configs.recommended]
});
```

In JSON config:

- `"extends": ["recommended"]`
- `"extends": ["strict"]`

`strict` is intentionally fail-fast: it elevates all rules to `error` and tightens selected thresholds (`schema/max-fields`, `hierarchy/max-nesting-depth`, `best-practice/require-tab-structure`, `best-practice/require-blok-min-max`).

See the [Rule Reference](./rules.md) for what each preset includes. See also [Extensions](./extensions.md) for plugin and custom rule wiring.
