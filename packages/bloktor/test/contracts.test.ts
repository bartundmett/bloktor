import { describe, expect, it } from "vitest";

import {
  CHECK_REPORT_OUTPUT_SCHEMA,
  DIAGNOSE_REPORT_OUTPUT_SCHEMA,
  DIFF_REPORT_OUTPUT_SCHEMA,
  OUTPUT_SCHEMA_VERSION,
  SNAPSHOT_INSPECT_OUTPUT_SCHEMA,
  SNAPSHOT_LIST_OUTPUT_SCHEMA,
  SNAPSHOT_WRITE_OUTPUT_SCHEMA,
} from "../src/core/contracts.js";

describe("output contracts", () => {
  it("uses semver for output schema version", () => {
    expect(OUTPUT_SCHEMA_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("uses stable bloktor-prefixed unique schema ids", () => {
    const schemas = [
      CHECK_REPORT_OUTPUT_SCHEMA,
      DIAGNOSE_REPORT_OUTPUT_SCHEMA,
      DIFF_REPORT_OUTPUT_SCHEMA,
      SNAPSHOT_WRITE_OUTPUT_SCHEMA,
      SNAPSHOT_LIST_OUTPUT_SCHEMA,
      SNAPSHOT_INSPECT_OUTPUT_SCHEMA,
    ];

    for (const schema of schemas) {
      expect(schema.startsWith("bloktor/")).toBe(true);
    }

    expect(new Set(schemas).size).toBe(schemas.length);
  });
});
