# Contributing

Thanks for contributing to Bloktor.

## Prerequisites

- Node.js `>=18`
- npm (workspace-aware)

## Setup

```bash
npm install
```

## Development workflow

```bash
npm run build
npm run lint
npm run format:check
npm test
npm run test:coverage
npm run typecheck
```

Local CLI execution without publish:

```bash
npm run -w bloktor dev -- --help
```

## Pull requests

- Keep changes scoped and cohesive.
- Add or update tests for behavior changes.
- Keep coverage gates green:
  - `@bloktor/core`: lines/statements `>=80`, branches `>=70`, functions `>=85`
  - `bloktor` CLI: lines/statements `>=55`, branches `>=70`, functions `>=75`
- Update docs when CLI/API/config behavior changes.
- Keep CI green (`build`, `lint`, `format:check`, `test`, `typecheck`).

## Commit style

Conventional-style prefixes are preferred, for example:

- `feat: ...`
- `fix: ...`
- `docs: ...`
- `refactor: ...`
- `chore: ...`

## Release notes

When a change is user-visible, add a concise entry under `## [Unreleased]` in `CHANGELOG.md`.
