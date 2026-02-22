import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it } from "vitest";

const __dirname = dirname(fileURLToPath(import.meta.url));
const cliRoot = resolve(__dirname, "..");
const cliEntrypoint = resolve(cliRoot, "src/index.ts");
const require = createRequire(import.meta.url);
const tsxCliPath = require.resolve("tsx/cli");

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(
    tempDirs.map(async (dir) => {
      await rm(dir, { recursive: true, force: true });
    }),
  );
  tempDirs.length = 0;
});

describe("cli process smoke", () => {
  it("prints help with scaffold commands", async () => {
    const result = await runCli(["--help"]);

    expect(result.code).toBe(0);
    expect(result.stdout).toContain("Check a space against configured rules.");
    expect(result.stdout).not.toContain("Prueft Space Setup");
    expect(result.stdout).toContain("create-plugin");
    expect(result.stdout).toContain("create-config");
  });

  it("runs create-plugin end-to-end via CLI process", async () => {
    const tempDir = await createTempDir();
    const outDir = join(tempDir, "plugin");

    const result = await runCli([
      "create-plugin",
      "--name",
      "bloktor-plugin-smoke",
      "--namespace",
      "smoke",
      "--rule-name",
      "require-page",
      "--out-dir",
      outDir,
    ]);

    expect(result.code).toBe(0);
    expect(result.stdout).toContain("Rule id: smoke/require-page");

    await expectFile(outDir, "package.json");
    await expectFile(outDir, "index.ts");
    await expectFile(outDir, "rules/require-page.ts");
    await expectFile(outDir, "tests/require-page.test.ts");

    const ruleSource = await readFile(join(outDir, "rules/require-page.ts"), "utf8");
    expect(ruleSource).toContain('const ruleId = "smoke/require-page"');
  });

  it("runs create-config end-to-end via CLI process", async () => {
    const tempDir = await createTempDir();
    const outDir = join(tempDir, "config");

    const result = await runCli([
      "create-config",
      "--name",
      "bloktor-config-smoke",
      "--preset",
      "strict",
      "--out-dir",
      outDir,
    ]);

    expect(result.code).toBe(0);
    expect(result.stdout).toContain("Base preset: bloktor-config-strict");

    await expectFile(outDir, "package.json");
    await expectFile(outDir, "index.js");
    await expectFile(outDir, "index.d.ts");

    const packageJson = await readFile(join(outDir, "package.json"), "utf8");
    expect(packageJson).toContain('"bloktor-config-strict": "^0.1.0"');
  });

  it("returns non-zero and prints error for invalid create-plugin package", async () => {
    const result = await runCli(["create-plugin", "--name", "invalid-package-name"]);

    expect(result.code).toBe(2);
    expect(result.stderr).toContain("bloktor failed:");
    expect(result.stderr).toContain('Package name must start with "bloktor-plugin-"');
  });

  it("returns non-zero and prints error for invalid region option", async () => {
    const result = await runCli(["check", "--region", "moon"]);

    expect(result.code).toBe(2);
    expect(result.stderr).toContain("bloktor failed:");
    expect(result.stderr).toContain("--region must be one of: eu|us|ca|ap");
  });

  it("returns non-zero and prints error for invalid snapshot list format", async () => {
    const result = await runCli(["snapshot", "list", "--format", "xml"]);

    expect(result.code).toBe(2);
    expect(result.stderr).toContain("bloktor failed:");
    expect(result.stderr).toContain('Unknown --format "xml". Available: terminal, json');
  });

  it("prints json for snapshot list when --format json is provided", async () => {
    const tempDir = await createTempDir();
    const result = await runCli(["snapshot", "list", "--dir", tempDir, "--format", "json"]);

    expect(result.code).toBe(0);
    expect(() => JSON.parse(result.stdout)).not.toThrow();

    const parsed = JSON.parse(result.stdout) as {
      directory: string;
      snapshots: unknown[];
      warnings: unknown[];
    };
    expect(parsed.directory).toBe(tempDir);
    expect(Array.isArray(parsed.snapshots)).toBe(true);
    expect(Array.isArray(parsed.warnings)).toBe(true);
  });
});

interface CliResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

async function createTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "bloktor-cli-process-smoke-"));
  tempDirs.push(dir);
  return dir;
}

async function expectFile(baseDir: string, filePath: string): Promise<void> {
  const absolutePath = join(baseDir, filePath);
  const fileStat = await stat(absolutePath);
  expect(fileStat.isFile()).toBe(true);
}

async function runCli(args: string[]): Promise<CliResult> {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(process.execPath, [tsxCliPath, cliEntrypoint, ...args], {
      cwd: cliRoot,
      env: {
        ...process.env,
        FORCE_COLOR: "0",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk: Buffer | string) => {
      stdout += chunk.toString();
    });

    child.stderr.on("data", (chunk: Buffer | string) => {
      stderr += chunk.toString();
    });

    child.on("error", (error) => {
      rejectPromise(error);
    });

    child.on("close", (code) => {
      resolvePromise({ code, stdout, stderr });
    });
  });
}
