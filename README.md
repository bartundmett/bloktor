# bloktor monorepo

Foundation for the Bloktor product family:

- `packages/bloktor`: core engine, plugin API, built-in rules, reporters, testing utilities.
- `apps/cli`: CLI (`bloktor`) built on top of the core package.
- `apps/macos`: reserved for a future native macOS app.
- `.github/actions/check-action`: reusable CI action for `bloktor check`.
- `.github/workflows/bloktor-check.yml`: example CI workflow with SARIF upload.

## Quick start

```bash
npm install
npm run build
npm test
```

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
