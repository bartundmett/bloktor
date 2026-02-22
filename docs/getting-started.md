# Getting Started

## Prerequisites

- Node.js `>=18`
- a Storyblok Management API token
- a target Storyblok space ID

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

## Core commands

- `npx bloktor check`: lint a space and print findings
- `npx bloktor diagnose`: produce a consolidated report with score + fail policy
- `npx bloktor fix`: preview (`dry-run`) or apply fixable findings
- `npx bloktor diff`: compare target schema with baseline space/file/cache
- `npx bloktor snapshot`: write or inspect local schema snapshots
- `npx bloktor list-rules`: show active built-in + plugin rules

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
