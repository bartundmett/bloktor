# Output Contracts

Machine-readable outputs are versioned with:

- `outputSchema`
- `outputSchemaVersion`

These fields appear in:

- `bloktor check --format json`
- `bloktor diagnose --format json`
- `bloktor diff --format json`
- `bloktor snapshot --format json`
- `bloktor snapshot list --format json`
- `bloktor snapshot inspect --format json`

## Compatibility Policy

`outputSchemaVersion` follows SemVer (`MAJOR.MINOR.PATCH`) per schema.

- `MAJOR`: breaking contract change
  - removing/renaming fields
  - changing field types
  - changing semantics in a way that breaks existing parsers
- `MINOR`: backward-compatible additive change
  - adding optional fields
  - adding optional enum values
  - adding new top-level sections without removing old ones
- `PATCH`: non-structural change
  - typo fixes in messages/docs
  - metadata clarifications without shape/typing changes

Compatibility guarantee:

- Consumers pinned to the same major version of a given `outputSchema` should continue to parse outputs safely.
- Breaking changes require a major bump and a changelog entry below.

## Schema Catalog

| outputSchema | Produced by |
| --- | --- |
| `bloktor/check-report` | `bloktor check --format json` |
| `bloktor/diagnose-report` | `bloktor diagnose --format json` |
| `bloktor/diff-report` | `bloktor diff --format json` |
| `bloktor/snapshot-write` | `bloktor snapshot --format json` |
| `bloktor/snapshot-list` | `bloktor snapshot list --format json` |
| `bloktor/snapshot-inspect` | `bloktor snapshot inspect --format json` |

## Changelog

### 1.4.0 (2026-02-22)

- Added `warnings` to `bloktor/snapshot-list` output for skipped/corrupted snapshot files.

### 1.3.0 (2026-02-22)

- Added `failOn` and evaluated `exitCode` to `bloktor/diagnose-report`.
- Diagnose JSON now carries policy outcome directly for CI consumers.

### 1.2.0 (2026-02-22)

- Added new schema `bloktor/diagnose-report`.
- Added `outputSchema` and `outputSchemaVersion` to `diagnose()` output.

### 1.1.0 (2026-02-22)

- Added contract metadata (`outputSchema`, `outputSchemaVersion`) to `bloktor diff --format json` output.
- Added schema ID `bloktor/diff-report`.

### 1.0.0 (2026-02-22)

- Introduced `outputSchema` and `outputSchemaVersion` for all current machine-readable outputs.
- Added score/summary to check JSON report under the stable contract envelope.
