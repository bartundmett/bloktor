import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { handleCreateRuleCommand } from "../src/commands/create-rule.js";

const tempDirs: string[] = [];
let logSpy: ReturnType<typeof vi.spyOn> | undefined;

beforeEach(() => {
  logSpy = vi.spyOn(console, "log").mockImplementation(() => undefined);
});

afterEach(async () => {
  logSpy?.mockRestore();
  logSpy = undefined;

  await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true })));
  tempDirs.length = 0;
});

describe("create-rule command", () => {
  it("generates scaffold and prefixes local namespace when omitted", async () => {
    const tempDir = await createTempDir();
    const outDir = join(tempDir, "rules");

    await handleCreateRuleCommand({
      name: "require-seo-fields",
      category: "config",
      outDir,
    });

    const ruleSource = await readFile(join(outDir, "require-seo-fields.ts"), "utf8");
    const testSource = await readFile(join(outDir, "require-seo-fields.test.ts"), "utf8");

    expect(ruleSource).toContain('export const ruleId = "local/require-seo-fields"');
    expect(ruleSource).toContain('category: "config"');
    expect(testSource).toContain('describe("require-seo-fields"');
    expect(logSpy?.mock.calls).toHaveLength(3);
  });

  it("validates rule names", async () => {
    await expect(
      handleCreateRuleCommand({
        name: "local/Bad_Name",
      }),
    ).rejects.toThrow("Rule name must use lowercase letters, numbers, and dashes.");
  });

  it("requires --force when target files already exist", async () => {
    const tempDir = await createTempDir();
    const outDir = join(tempDir, "rules");
    await mkdir(outDir, { recursive: true });
    await writeFile(join(outDir, "require-seo-fields.ts"), "// existing\n", "utf8");

    await expect(
      handleCreateRuleCommand({
        name: "local/require-seo-fields",
        outDir,
      }),
    ).rejects.toThrow("Rule files already exist");

    await expect(
      handleCreateRuleCommand({
        name: "local/require-seo-fields",
        outDir,
        force: true,
      }),
    ).resolves.toBeUndefined();
  });
});

async function createTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "bloktor-cli-create-rule-"));
  tempDirs.push(dir);
  return dir;
}
