import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { handleCreateConfigCommand } from "../src/commands/create-config.js";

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

describe("create-config command", () => {
  it("generates scaffold from recommended preset by default", async () => {
    const tempDir = await createTempDir();
    const outDir = join(tempDir, "config");

    await handleCreateConfigCommand({
      name: "bloktor-config-acme",
      outDir,
    });

    await expectFile(outDir, "package.json");
    await expectFile(outDir, "README.md");
    await expectFile(outDir, "index.js");
    await expectFile(outDir, "index.d.ts");

    const packageJson = await readFile(join(outDir, "package.json"), "utf8");
    expect(packageJson).toContain('"name": "bloktor-config-acme"');
    expect(packageJson).toContain('"bloktor-config-recommended": "^0.1.0"');

    const configSource = await readFile(join(outDir, "index.js"), "utf8");
    expect(configSource).toContain('import recommended from "bloktor-config-recommended";');
  });

  it("supports strict preset scaffolding", async () => {
    const tempDir = await createTempDir();
    const outDir = join(tempDir, "config");

    await handleCreateConfigCommand({
      name: "bloktor-config-acme",
      preset: "strict",
      outDir,
    });

    const packageJson = await readFile(join(outDir, "package.json"), "utf8");
    expect(packageJson).toContain('"bloktor-config-strict": "^0.1.0"');

    const configSource = await readFile(join(outDir, "index.js"), "utf8");
    expect(configSource).toContain('import strict from "bloktor-config-strict";');
  });

  it("requires --force when target files already exist", async () => {
    const tempDir = await createTempDir();
    const outDir = join(tempDir, "config");
    await seedFile(outDir, "package.json", "{}\n");

    await expect(
      handleCreateConfigCommand({
        name: "bloktor-config-acme",
        outDir,
      }),
    ).rejects.toThrow("Refusing to overwrite existing file");

    await expect(
      handleCreateConfigCommand({
        name: "bloktor-config-acme",
        outDir,
        force: true,
      }),
    ).resolves.toBeUndefined();
  });
});

async function createTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "bloktor-cli-create-config-"));
  tempDirs.push(dir);
  return dir;
}

async function expectFile(baseDir: string, filePath: string): Promise<void> {
  const content = await readFile(join(baseDir, filePath), "utf8");
  expect(content.length).toBeGreaterThan(0);
}

async function seedFile(baseDir: string, filePath: string, content: string): Promise<void> {
  const absoluteFile = join(baseDir, filePath);
  await mkdir(dirname(absoluteFile), { recursive: true });
  await writeFile(absoluteFile, content, "utf8");
}
