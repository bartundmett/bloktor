# Getting Started

## Prerequisites

- Node.js `>=18`
- a Storyblok Management API token (see [Authentication](#authentication) below)
- a target Storyblok space ID

## Authentication

Bloktor connects to Storyblok via the Management API. You need a personal access token.

### Create a token

1. Open **Storyblok** → **My Account** → **Personal access tokens**
2. Click **Generate new token**
3. Give it a descriptive name (e.g. `bloktor-ci`)
4. Copy the token — it is only shown once

### Token resolution order

Bloktor resolves the API token in this order (first match wins):

1. `--token` CLI flag
2. `token` field in config file
3. `STORYBLOK_OAUTH_TOKEN` environment variable
4. `STORYBLOK_TOKEN` environment variable

For CI, set the token as a repository secret and pass it via environment variable.

For cross-space drift checks (`compareWith`, `drift/*` rules, `diff --source space:<id>`), the same token is used for both spaces. Ensure that token can access all referenced spaces.

### Find your space ID

Your space ID is the number in the Storyblok URL:

```
https://app.storyblok.com/#/me/spaces/12345/dashboard
                                       ^^^^^
```

You can also find it in **Settings** → **General** → **Space ID**.

### Regions

Storyblok hosts spaces in multiple regions. Pass `--region` or set `region` in your config:

| Region | Code | API host |
|---|---|---|
| Europe (default) | `eu` | `api.storyblok.com` |
| United States | `us` | `api-us.storyblok.com` |
| Canada | `ca` | `api-ca.storyblok.com` |
| Asia-Pacific | `ap` | `api-ap.storyblok.com` |

If omitted, Bloktor defaults to `eu`.

## Install and run

For a project consuming Bloktor:

```bash
npm install --save-dev bloktor
```

Check the CLI:

```bash
npx bloktor --help
```

## Initialize config

Generate a starter config in your project:

```bash
npx bloktor init --preset recommended
```

Or strict:

```bash
npx bloktor init --preset strict
```

This creates `bloktor.config.js` with built-in preset rules.

## First quality check

Use the config defaults:

```bash
npx bloktor check
```

Override directly from CLI when needed:

```bash
npx bloktor check --space 12345 --region eu --token "$STORYBLOK_OAUTH_TOKEN"
```

## What to expect on first run

If you are running Bloktor against an existing Storyblok space, many findings are normal — most spaces accumulate schema debt over time. A few tips:

- **Start with `recommended`, not `strict`.** The recommended preset uses `warn` for advisory rules and `error` only for structural issues. Strict elevates everything to `error` and tightens thresholds.
- **Use `ignore` for legacy components.** If certain components are known technical debt, add them to `ignore` in your config so you can focus on actionable findings.
- **Review findings by category.** Schema and hierarchy errors are usually the most impactful to fix first.

See the [Rule Reference](./rules.md) for what each rule checks and how to configure it.

## Core commands

- `npx bloktor check`: lint a space and print findings
- `npx bloktor diagnose`: produce a consolidated report with score + fail policy
- `npx bloktor fix`: preview (`dry-run`) or apply fixable findings
- `npx bloktor diff`: compare target schema with baseline space/file/cache
- `npx bloktor snapshot`: write or inspect local schema snapshots
- `npx bloktor list-rules`: show active built-in + plugin rules

When you run `npx bloktor fix --apply`, Bloktor writes a pre-fix snapshot to `.bloktor/snapshots/pre-fix-space-<id>-<timestamp>.json` before the first live change.

## Exit code behavior

- `check`: `1` when errors exist, `2` when `--strict` and warnings exist
- `diagnose`: controlled by `--fail-on none|error|warning`
- `diff`: `1` when breaking changes are detected
- `fix`: `2` when applying fixes and some items are skipped

## Monorepo development

From this monorepo:

```bash
npm install
npm run build
npm test
```

Run local CLI without publishing:

```bash
npm run -w bloktor dev -- check --space 12345 --token "$STORYBLOK_OAUTH_TOKEN"
```

See also:

- [Configuration](./configuration.md)
- [Extensions](./extensions.md)
- [Workflows](./workflows.md)
