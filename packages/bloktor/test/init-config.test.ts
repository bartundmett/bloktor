import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { writeInitConfig } from "../src/core/runner.js";

describe("writeInitConfig", () => {
  it("writes recommended preset by default", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-init-recommended-"));

    const path = await writeInitConfig(cwd);
    const content = await readFile(path, "utf8");

    expect(content).toMatch(/builtInPlugin\.configs\.recommended/);
  });

  it("writes strict preset when requested", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-init-strict-"));

    const path = await writeInitConfig(cwd, "strict");
    const content = await readFile(path, "utf8");

    expect(content).toMatch(/builtInPlugin\.configs\.strict/);
  });

  it("throws for unknown preset", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "bloktor-init-unknown-"));

    await expect(
      writeInitConfig(cwd, "custom" as unknown as "recommended" | "strict")
    ).rejects.toThrow(
      /unknown built-in preset/i
    );
  });
});
