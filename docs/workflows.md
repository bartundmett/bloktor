# Workflows

This page shows practical usage patterns for day-to-day engineering and CI.

## Local development loop

1. Create or update config (`bloktor.config.js`).
2. Run lint checks.
3. Triage findings.
4. Preview or apply fixes.
5. Re-run checks.

Example:

```bash
npx bloktor check
npx bloktor fix
npx bloktor fix --apply --yes
npx bloktor check --strict
```

`fix --apply` is not transactional. If an operation fails midway, earlier operations remain applied. Bloktor now writes a pre-fix snapshot before the first live apply operation at `.bloktor/snapshots/pre-fix-space-<id>-<timestamp>.json` so you can inspect and recover from partial applies.

## Baseline drift tracking

Capture a baseline snapshot from a trusted space:

```bash
npx bloktor snapshot --space 12345
```

Compare current target with cached baseline:

```bash
npx bloktor diff --space 12345
```

Compare two spaces directly and update cache:

```bash
npx bloktor diff --space 12345 --source space:67890 --write-cache
```

Notes:

- Rename detection in diff output is heuristic (`field-renamed`) and may be ambiguous when multiple fields share similar type/position characteristics.
- Cross-space checks use the same token for source and target; ensure the token can access both spaces.

Inspect local snapshots:

```bash
npx bloktor snapshot list
npx bloktor snapshot inspect --file .bloktor/snapshots/space-12345.json
```

## CI gating with diagnose

Use a single machine-readable report:

```bash
npx bloktor diagnose --format json --fail-on warning > bloktor-report.json
```

`--fail-on` policies:

- `none`: always exit 0
- `error`: fail only on errors
- `warning`: fail on warnings or errors

## CI gating with check

Use `check` when you need reporter formats like SARIF:

```bash
npx bloktor check --format sarif > bloktor.sarif
```

For warning-sensitive pipelines:

```bash
npx bloktor check --strict
```

## Rule override workflow

Temporarily tune one rule from CLI without changing committed config:

```bash
npx bloktor check --rule schema/no-untyped-bloks=off
```

This is useful for migration windows or targeted experiments.

## Monorepo maintainer workflow

In this repository:

```bash
npm install
npm run build
npm test
npm run typecheck
```

Run CLI entrypoint locally:

```bash
npm run -w bloktor dev -- diagnose --space 12345 --token "$STORYBLOK_OAUTH_TOKEN"
```
