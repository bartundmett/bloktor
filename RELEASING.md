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
   - `@bloktor/cli`
   - `bloktor-config-recommended`
   - `bloktor-config-strict`
4. Start with `dry_run=true`, then re-run with `dry_run=false`.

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
