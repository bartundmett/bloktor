# bloktor monorepo

Foundation for the Bloktor product family:

- `packages/bloktor` (`@bloktor/core`): core engine, plugin API, built-in rules, reporters, testing utilities.
- `packages/config-recommended`: official shareable recommended config package.
- `packages/config-strict`: official shareable strict config package.
- `apps/cli` (`bloktor`): npm CLI package with `npx bloktor` command and re-exported core API.
- `apps/macos`: reserved for a future native macOS app.
- `.github/actions/check-action`: reusable CI action for `bloktor check`.
- `.github/workflows/bloktor-check.yml`: example CI workflow with SARIF upload.
- `.github/workflows/ci.yml`: baseline CI for build, tests, and typecheck across Node 18/20.
- `RELEASING.md`: package + action release runbooks.

## Quick start

```bash
npm install
npm run build
npm test
```

## Programmatic API

Use the diagnostics API for MCP servers, automation, or a future desktop app:

```ts
import { diagnose } from "bloktor/api";

const result = await diagnose({
  spaceId: 12345,
  token: process.env.STORYBLOK_OAUTH_TOKEN,
  configPath: "bloktor.config.js"
});

console.log(result.score); // { score: 72, label: "Needs work" }
console.log(result.summary); // { errors, warnings, info, total, activeRules }
```

`bloktor check --format json` now includes the same `score` and `summary` fields,
plus `outputSchema` and `outputSchemaVersion` for stable machine parsing.
Compatibility policy and schema changelog live in `CONTRACTS.md`.
`bloktor diff --format json` includes the same contract metadata fields.
Use `bloktor diagnose --format json` for one consolidated report payload
including `failOn` and computed `exitCode`.
For CI gating, use `bloktor diagnose --fail-on none|error|warning`.

## Diff Snapshot Cache

`bloktor diff` can use and maintain local snapshots in `.bloktor/snapshots/`:

```bash
# Create/update target-space cache
bloktor diff --space 12345 --source space:67890 --write-cache

# Compare current target space against cached baseline
bloktor diff --space 12345

# Write a snapshot directly (without running a diff)
bloktor snapshot --space 12345

# List snapshots
bloktor snapshot list

# Inspect one snapshot
bloktor snapshot inspect --file .bloktor/snapshots/space-12345.json
```

The drift checks (`drift/schema-git-sync` and `drift/require-migration-for-breaking`)
automatically use `.bloktor/snapshots/space-<spaceId>.json` when available.

## CI Action

Use the local reusable action:

```yaml
- uses: ./.github/actions/check-action
  with:
    space: ${{ secrets.STORYBLOK_SPACE_ID }}
    token: ${{ secrets.STORYBLOK_OAUTH_TOKEN }}
    config: bloktor.config.js
    fail-on: error
    comment: true
    sarif-report: bloktor-report.sarif
    upload-sarif: true
```

See `.github/actions/check-action/README.md` for full inputs and outputs.

## Releasing

Release workflows and tag strategy are documented in `RELEASING.md`.

## Shareable Configs

Use official config packages in `bloktor.config.js`:

```js
import { defineConfig } from "bloktor";
import recommended from "bloktor-config-recommended";
import strict from "bloktor-config-strict";

export default defineConfig({
  space: 12345,
  region: "eu",
  extends: [recommended]
});
```

JSON fallback config also supports `extends` without plugin imports:

```json
{
  "space": 12345,
  "extends": ["recommended", "bloktor-config-recommended"],
  "rules": {
    "schema/max-fields": "off"
  }
}
```

## Plugin Scaffolding

Bootstrap a publishable plugin package:

```bash
npm run -w bloktor dev -- create-plugin --name bloktor-plugin-example
```

This generates:
- `package.json` + `tsconfig.json` for a standalone TypeScript plugin package
- `index.ts` with `meta`, `rules`, and preset `configs`
- `rules/example-rule.ts` starter rule
- `tests/example-rule.test.ts` using `RuleTester`

## Config Scaffolding

Bootstrap a shareable config package:

```bash
npm run -w bloktor dev -- create-config --name bloktor-config-acme
```

Optional `--preset strict` scaffolds from `bloktor-config-strict` instead of `bloktor-config-recommended`.

## Scaffold To Publish

Plugin package journey:

```bash
# 1) scaffold
npm run -w bloktor dev -- create-plugin --name bloktor-plugin-acme

# 2) implement + validate inside generated package
cd bloktor-plugin-acme
npm install
npm run typecheck
npm test
npm run build

# 3) publish rehearsal
npm publish --dry-run --tag next
```

Shareable config package journey:

```bash
# 1) scaffold
npm run -w bloktor dev -- create-config --name bloktor-config-acme --preset recommended

# 2) tune rules + validate package shape
cd bloktor-config-acme
npm install
npm publish --dry-run --tag next
```

Consumer config example:

```js
import { defineConfig } from "bloktor";
import acmePlugin from "bloktor-plugin-acme";
import acmeConfig from "bloktor-config-acme";

export default defineConfig({
  extends: [acmeConfig],
  plugins: {
    acme: acmePlugin
  },
  rules: {
    "acme/example-rule": "warn"
  }
});
```
