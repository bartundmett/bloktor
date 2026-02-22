# Releasing

## NPM packages

Manual publish workflow: `.github/workflows/release-npm.yml`.

Required repository secret:

- `NPM_TOKEN`

Process:

1. Bump package versions in git (`package.json` + lockfile) and merge to `main`.
2. Run **Release NPM Package** workflow.
3. Select workspace package:
   - `bloktor`
   - `@bloktor/core`
   - `bloktor-config-recommended`
   - `bloktor-config-strict`
4. Start with `dry_run=true`, then re-run with `dry_run=false`.

Notes:

- `dry_run=true` no longer requires `NPM_TOKEN` and is safe for rehearsal.
- `dry_run=false` requires `NPM_TOKEN` and publishes with provenance.

Local package rehearsal (optional, before workflow dispatch):

```bash
npm run build
npm test
npm run typecheck
npm publish -w bloktor --dry-run --tag next
npm publish -w @bloktor/core --dry-run --tag next --access public
npm publish -w bloktor-config-recommended --dry-run --tag next
npm publish -w bloktor-config-strict --dry-run --tag next
```

## check-action tags

Manual tag workflow: `.github/workflows/release-check-action.yml`.

Tag strategy:

- Immutable tag: `check-action-v<major>.<minor>.<patch>` (example: `check-action-v1.2.0`)
- Moving major tag: `check-action-v<major>` (example: `check-action-v1`)

Consumer usage:

```yaml
- uses: <owner>/<repo>/.github/actions/check-action@check-action-v1
  with:
    space: ${{ secrets.STORYBLOK_SPACE_ID }}
    token: ${{ secrets.STORYBLOK_OAUTH_TOKEN }}
```

Release flow:

1. Run workflow with `dry_run=true` first to validate tags and selftests.
2. Re-run with the same `version_tag`/`major_tag` and `dry_run=false` to push tags.

## Machine output contracts

Contract definitions live in:

- `packages/bloktor/src/core/contracts.ts`
- `docs/CONTRACTS.md`

Release checklist for machine-readable contract changes:

1. Classify change type (breaking/additive/non-structural) using `docs/CONTRACTS.md` policy.
2. Bump `OUTPUT_SCHEMA_VERSION` accordingly (SemVer).
3. Add a changelog entry in `docs/CONTRACTS.md` with date and change summary.
4. Keep existing schema IDs stable unless intentionally introducing a new schema.
5. Ensure tests pass (`npm test`) before publishing.
