import { describe, expect, it } from "vitest";

import { resolveDriftTarget, severityFromClassification } from "../src/rules/drift/utils.js";

describe("drift utils", () => {
  it("prefers explicit space option", () => {
    const result = resolveDriftTarget({}, { space: 11 });

    expect(result).toEqual({
      kind: "target",
      target: {
        label: "space:11",
        reference: { space: 11 },
      },
    });
  });

  it("resolves alias from compareWith map", () => {
    const result = resolveDriftTarget(
      {
        staging: { space: 2, region: "eu" },
      },
      {
        target: "staging",
      },
    );

    expect(result).toEqual({
      kind: "target",
      target: {
        label: "staging",
        reference: { space: 2, region: "eu" },
      },
    });
  });

  it("returns an error when alias does not exist", () => {
    const result = resolveDriftTarget(
      {
        production: { space: 3 },
      },
      {
        target: "qa",
      },
    );

    expect(result.kind).toBe("error");
    if (result.kind !== "error") {
      return;
    }

    expect(result.message).toMatch(/unknown compareWith target/i);
  });

  it("uses production by default when available", () => {
    const result = resolveDriftTarget(
      {
        staging: { space: 2 },
        production: { space: 3 },
      },
      {},
    );

    expect(result).toEqual({
      kind: "target",
      target: {
        label: "production",
        reference: { space: 3 },
      },
    });
  });

  it("falls back to first alphabetical compare target", () => {
    const result = resolveDriftTarget(
      {
        beta: { space: 4 },
        alpha: { space: 5 },
      },
      {},
    );

    expect(result).toEqual({
      kind: "target",
      target: {
        label: "alpha",
        reference: { space: 5 },
      },
    });
  });

  it("maps diff classification to finding severity", () => {
    expect(severityFromClassification("breaking")).toBe("error");
    expect(severityFromClassification("probably-breaking")).toBe("warn");
    expect(severityFromClassification("warning")).toBe("warn");
    expect(severityFromClassification("safe")).toBe("info");
  });
});
