import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { handleCreatePluginCommand } from "../src/commands/create-plugin.js";

const tempDirs: string[] = [];
let logSpy: ReturnType<typeof vi.spyOn> | undefined;

beforeEach(() => {
  logSpy = vi.spyOn(console, "log").mockImplementation(() => undefined);
});

afterEach(async () => {
  logSpy?.mockRestore();
  logSpy = undefined;

  await Promise.all(
    tempDirs.map(async (dir) => {
      await rm(dir, { recursive: true, force: true });
    }),
  );
  tempDirs.length = 0;
});

describe("create-plugin command", () => {
  it("generates plugin scaffold with requested namespace and starter rule", async () => {
    const tempDir = await createTempDir();
    const outDir = join(tempDir, "plugin");

    await handleCreatePluginCommand({
      name: "bloktor-plugin-acme",
      namespace: "acme",
      ruleName: "require-page",
      outDir,
    });

    await expectFile(outDir, "package.json");
    await expectFile(outDir, "README.md");
    await expectFile(outDir, "index.ts");
    await expectFile(outDir, "tsconfig.json");
    await expectFile(outDir, "rules/require-page.ts");
    await expectFile(outDir, "tests/require-page.test.ts");

    const packageJson = await readFile(join(outDir, "package.json"), "utf8");
    expect(packageJson).toContain('"name": "bloktor-plugin-acme"');

    const ruleSource = await readFile(join(outDir, "rules", "require-page.ts"), "utf8");
    expect(ruleSource).toContain('const ruleId = "acme/require-page"');

    const indexSource = await readFile(join(outDir, "index.ts"), "utf8");
    expect(indexSource).toContain('import requirePageRule from "./rules/require-page.js";');
    expect(indexSource).toContain('[ruleId]: "warn"');
    expect(indexSource).toContain('[ruleId]: "error"');
  });

  it("rejects package names outside the bloktor-plugin-* convention", async () => {
    const tempDir = await createTempDir();
    const outDir = join(tempDir, "plugin");

    await expect(
      handleCreatePluginCommand({
        name: "acme-plugin",
        outDir,
      }),
    ).rejects.toThrow('Package name must start with "bloktor-plugin-"');
  });

  it("requires --force when target files already exist", async () => {
    const tempDir = await createTempDir();
    const outDir = join(tempDir, "plugin");
    await expectFileWrite(outDir, "package.json", "{}\n");

    await expect(
      handleCreatePluginCommand({
        name: "bloktor-plugin-acme",
        outDir,
      }),
    ).rejects.toThrow("Refusing to overwrite existing file");

    await expect(
      handleCreatePluginCommand({
        name: "bloktor-plugin-acme",
        outDir,
        force: true,
      }),
    ).resolves.toBeUndefined();
  });
});

async function createTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "bloktor-cli-create-plugin-"));
  tempDirs.push(dir);
  return dir;
}

async function expectFile(baseDir: string, filePath: string): Promise<void> {
  const content = await readFile(join(baseDir, filePath), "utf8");
  expect(content.length).toBeGreaterThan(0);
}

async function expectFileWrite(baseDir: string, filePath: string, content: string): Promise<void> {
  const absoluteFile = join(baseDir, filePath);
  await mkdir(dirname(absoluteFile), { recursive: true });
  await writeFile(absoluteFile, content, "utf8");
}
