# Bloktor

Bloktor is a configurable linting and governance toolkit for Storyblok spaces.
It helps teams enforce schema standards, detect drift between environments, and automate quality checks in CI.

## Why Bloktor

- Rule-based checks for schema, naming, hierarchy, config, best practices, and drift
- Built-in presets (`recommended`, `strict`) and shareable config packages
- Plugin API for organization-specific rules
- Snapshot and diff workflows for change tracking
- Machine-readable outputs (`json`, `sarif`) for CI and tooling
- Programmatic API for integrations and future desktop workflows

## Install

```bash
npm install --save-dev bloktor
```

Run the CLI:

```bash
npx bloktor --help
```

## Quick Start

1. Generate config:

```bash
npx bloktor init --preset recommended
```

2. Update `bloktor.config.js` with your `space` and token strategy.

3. Run checks:

```bash
npx bloktor check
```

4. Run consolidated diagnostics (recommended for CI):

```bash
npx bloktor diagnose --fail-on error
```

## Example Config

```js
import { defineConfig } from "bloktor";
import recommended from "bloktor-config-recommended";

export default defineConfig({
  space: 12345,
  region: "eu",
  token: process.env.STORYBLOK_OAUTH_TOKEN,
  extends: [recommended],
  rules: {
    "schema/max-fields": ["warn", { max: 24 }]
  },
  ignore: ["legacy_*"]
});
```

`extends` in `.bloktorrc.json` also supports preset aliases (`recommended`, `strict`) and package names.
Plugin imports are only supported in `bloktor.config.js|ts|mjs|cjs`.

## CLI Overview

- `bloktor check`: run configured rules (`terminal|json|markdown|sarif`)
- `bloktor diagnose`: score + summary + fail policy (`terminal|json`)
- `bloktor fix`: dry-run by default, apply with `--apply`
- `bloktor diff`: compare target schema against source space/file/cache
- `bloktor snapshot`: write/list/inspect local schema snapshots
- `bloktor list-rules`: list built-in and plugin rules
- `bloktor create-rule`: scaffold a local rule
- `bloktor create-plugin`: scaffold a publishable plugin package
- `bloktor create-config`: scaffold a shareable config package

## Operational Caveats

- `bloktor fix --apply` executes operations sequentially against the live space and is not transactional. Before the first write, Bloktor saves a pre-fix snapshot at `.bloktor/snapshots/pre-fix-space-<id>-<timestamp>.json` so partial failures can be diffed and recovered.
- Diff rename detection is heuristic (`field-renamed`) and based on schema similarity/position. Ambiguous changes can produce false rename matches.
- Cross-space drift checks (`compareWith`) use the same management token as the target run. Use a token that has access to all referenced spaces.

## Drift and Snapshots

```bash
# Compare target space against a baseline space and update cache
npx bloktor diff --space 12345 --source space:67890 --write-cache

# Compare target space against cached baseline
npx bloktor diff --space 12345

# Write and inspect snapshots
npx bloktor snapshot --space 12345
npx bloktor snapshot list
npx bloktor snapshot inspect --file .bloktor/snapshots/space-12345.json
```

## CI Usage

Example GitHub Actions step:

```yaml
- name: Run Bloktor diagnose
  run: npx bloktor diagnose --space ${{ secrets.STORYBLOK_SPACE_ID }} --token ${{ secrets.STORYBLOK_OAUTH_TOKEN }} --fail-on warning --format json
```

For SARIF pipelines:

```yaml
- name: Run Bloktor check (SARIF)
  run: npx bloktor check --space ${{ secrets.STORYBLOK_SPACE_ID }} --token ${{ secrets.STORYBLOK_OAUTH_TOKEN }} --format sarif > bloktor.sarif
```

This repository also contains a reusable local GitHub Action at `.github/actions/check-action`.

## Programmatic API

```ts
import { diagnose } from "bloktor/api";

const result = await diagnose({
  spaceId: 12345,
  token: process.env.STORYBLOK_OAUTH_TOKEN,
  configPath: "bloktor.config.js",
  failOn: "error"
});

console.log(result.score);
console.log(result.summary);
```

Output contracts are versioned via `outputSchema` and `outputSchemaVersion`.
See `docs/CONTRACTS.md` for compatibility policy and schema changelog.

## Extension Development

Scaffold a plugin:

```bash
npx bloktor create-plugin --name bloktor-plugin-acme
```

Scaffold a shareable config:

```bash
npx bloktor create-config --name bloktor-config-acme --preset recommended
```

Use in consumer config:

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

Plugins can also provide custom check reporters (`plugins.<ns>.reporters`) and custom fix operation handlers (`plugins.<ns>.fixOperationHandlers`).

## Documentation

- [Docs Index](docs/README.md)
- [Getting Started](docs/getting-started.md)
- [Configuration](docs/configuration.md)
- [Rule Reference](docs/rules.md)
- [Workflows](docs/workflows.md)
- [Extensions](docs/extensions.md)

## Monorepo

This repository is the foundation for the broader Bloktor product family:

- `apps/cli` (`bloktor`): npm CLI package with `npx bloktor`
- `packages/bloktor` (`@bloktor/core`): core engine, APIs, reporters, testing utils
- `packages/config-recommended`: official recommended config package
- `packages/config-strict`: official strict config package

For maintainers:

```bash
npm install
npm run build
npm test
npm run typecheck
```

Release and action runbooks: `docs/RELEASING.md`.

Project governance:

- Contribution guide: `CONTRIBUTING.md`
- Changelog: `CHANGELOG.md`
