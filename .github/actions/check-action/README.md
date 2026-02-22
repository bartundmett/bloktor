# bloktor/check-action

Reusable GitHub Action wrapper for `bloktor check` and `bloktor diagnose`.

The action has selftests at `.github/actions/check-action/test/selftest.sh` and CI coverage via `.github/workflows/check-action-selftest.yml`.

For external consumption from this repository, use a version tag:

```yaml
- uses: <owner>/<repo>/.github/actions/check-action@check-action-v1
```

## Inputs

- `space` (required): Storyblok space id.
- `token` (required): Storyblok management token.
- `mode` (optional, default `check`): `check|diagnose`.
- `config` (optional): config path (uses auto-discovery when omitted).
- `region` (optional): Storyblok region.
- `fail-on` (optional, default `error`): `none|error|warning`.
- `comment` (optional, default `false`): post PR comment summary.
- `package` (optional, default `bloktor@latest`): npm package passed to `npm exec`.
- `json-report` (optional, default `bloktor-report.json`): JSON output path.
- `markdown-report` (optional, default `bloktor-report.md`): Markdown output path. Empty disables.
- `sarif-report` (optional, default empty): SARIF output path. Empty disables.
- `upload-sarif` (optional, default `false`): upload SARIF to code scanning.
- `extra-args` (optional): extra flags appended to the selected command mode.

Mode-specific behavior:
- `check`: generates JSON/Markdown/SARIF by invoking the CLI in each format.
- `diagnose`: runs CLI JSON output once, then derives Markdown/SARIF reports from that JSON.

When `comment: true`, the action upserts one PR comment and uses the generated Markdown report as body content.

## Outputs

- `error-count`
- `warning-count`
- `info-count`
- `total-findings`
- `exit-code`

## Example

```yaml
name: Bloktor Check

on:
  pull_request:

jobs:
  check:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      pull-requests: write
      security-events: write
    steps:
      - uses: actions/checkout@v4
      - name: Bloktor
        uses: ./.github/actions/check-action
        with:
          mode: check
          space: ${{ secrets.STORYBLOK_SPACE_ID }}
          token: ${{ secrets.STORYBLOK_OAUTH_TOKEN }}
          config: bloktor.config.js
          fail-on: error
          comment: true
          sarif-report: bloktor-report.sarif
          upload-sarif: true
```
