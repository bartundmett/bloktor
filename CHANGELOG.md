# Changelog

All notable changes to this project will be documented in this file.

The format is inspired by [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-02-22

### Added

- Initial monorepo foundation with `bloktor` CLI and `@bloktor/core`
- Built-in rule catalog and `recommended` / `strict` presets
- Structured reporters (`terminal`, `json`, `markdown`, `sarif`)
- Snapshot, diff, diagnose, and fix command flows
- CI workflows, packaging docs, and release runbooks
- Plugin extension points for custom check reporters and custom fix operation handlers.

### Changed

- `fix` interactive mode now auto-disables when `CI` is set.
- `fix --apply` now writes a timestamped pre-fix snapshot before the first live write and reports that path in terminal output.
- `snapshot list` now skips corrupted snapshot files and reports warnings instead of failing the whole command.
- Coverage quality gates were tightened for both core and CLI packages; CLI runtime coverage was expanded across `init`, `list-rules`, `snapshot`, `create-rule`, and interactive fix flows.

### Fixed

- API client now throws structured errors for invalid JSON `200` responses (for example HTML proxy pages).
- Rule execution is isolated in the engine so one throwing rule does not abort all analysis.
- Storyblok region handling now validates unsupported region values instead of silently defaulting to EU.
- Added request timeout handling in Storyblok API client (`fetchTimeoutMs`, default `15000`).
