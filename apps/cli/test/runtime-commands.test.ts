import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  runCheck: vi.fn(),
  runFix: vi.fn(),
  runSnapshot: vi.fn(),
  runSnapshotList: vi.fn(),
  runSnapshotInspect: vi.fn(),
  listRules: vi.fn(),
  writeInitConfig: vi.fn(),
  createFixOperationHandlerCatalog: vi.fn(),
  applyFixOperationsWithHandlers: vi.fn(),
  formatJsonReport: vi.fn(),
  formatMarkdownReport: vi.fn(),
  formatSarifReport: vi.fn(),
  formatTerminalReport: vi.fn(),
  parseInlineRuleOverride: vi.fn(),
  diagnose: vi.fn(),
  runDiff: vi.fn(),
  sanitizeErrorMessage: vi.fn(),
}));

vi.mock("@bloktor/core", () => ({
  runCheck: mocks.runCheck,
  runFix: mocks.runFix,
  runSnapshot: mocks.runSnapshot,
  runSnapshotList: mocks.runSnapshotList,
  runSnapshotInspect: mocks.runSnapshotInspect,
  listRules: mocks.listRules,
  writeInitConfig: mocks.writeInitConfig,
  createFixOperationHandlerCatalog: mocks.createFixOperationHandlerCatalog,
  applyFixOperationsWithHandlers: mocks.applyFixOperationsWithHandlers,
  formatJsonReport: mocks.formatJsonReport,
  formatMarkdownReport: mocks.formatMarkdownReport,
  formatSarifReport: mocks.formatSarifReport,
  formatTerminalReport: mocks.formatTerminalReport,
  parseInlineRuleOverride: mocks.parseInlineRuleOverride,
  diagnose: mocks.diagnose,
  runDiff: mocks.runDiff,
  sanitizeErrorMessage: mocks.sanitizeErrorMessage,
  StoryblokManagementApiClient: class StoryblokManagementApiClientMock {},
}));

import { handleCheckCommand } from "../src/commands/check.js";
import { handleInitCommand } from "../src/commands/init.js";
import { handleListRulesCommand } from "../src/commands/list-rules.js";
import { handleDiagnoseCommand } from "../src/commands/diagnose.js";
import { handleDiffCommand } from "../src/commands/diff.js";
import { handleFixCommand } from "../src/commands/fix.js";
import {
  handleSnapshotCommand,
  handleSnapshotInspectCommand,
  handleSnapshotListCommand,
} from "../src/commands/snapshot.js";

let logSpy: ReturnType<typeof vi.spyOn> | undefined;

beforeEach(() => {
  vi.clearAllMocks();
  logSpy = vi.spyOn(console, "log").mockImplementation(() => undefined);

  mocks.parseInlineRuleOverride.mockImplementation((value: string) => {
    const [ruleId, rawSetting] = value.split("=");
    if (!ruleId || !rawSetting) {
      throw new Error(`Invalid inline override: ${value}`);
    }

    return { [ruleId]: rawSetting };
  });

  mocks.formatTerminalReport.mockReturnValue("terminal report");
  mocks.formatJsonReport.mockReturnValue('{"format":"json"}');
  mocks.formatMarkdownReport.mockReturnValue("# Report");
  mocks.formatSarifReport.mockReturnValue('{"version":"2.1.0"}');
  mocks.sanitizeErrorMessage.mockImplementation((error: unknown) =>
    error instanceof Error ? error.message : String(error),
  );
  mocks.createFixOperationHandlerCatalog.mockReturnValue(new Map());
  mocks.writeInitConfig.mockResolvedValue("/tmp/bloktor.config.js");
  mocks.listRules.mockResolvedValue([]);
});

afterEach(() => {
  logSpy?.mockRestore();
  logSpy = undefined;
});

describe("check command runtime", () => {
  it("passes normalized options to runCheck and returns 0 when clean", async () => {
    mocks.runCheck.mockResolvedValue({
      counts: { error: 0, warn: 0, info: 0 },
    });

    const exitCode = await handleCheckCommand({
      space: "123",
      config: "bloktor.config.js",
      region: "eu",
      token: "token",
      rule: ["schema/max-fields=off"],
    });

    expect(exitCode).toBe(0);
    expect(mocks.runCheck).toHaveBeenCalledWith({
      configPath: "bloktor.config.js",
      spaceId: 123,
      region: "eu",
      token: "token",
      ruleOverrides: { "schema/max-fields": "off" },
    });
    expect(mocks.formatTerminalReport).toHaveBeenCalledTimes(1);
    expect(logSpy).toHaveBeenCalledWith("terminal report");
  });

  it("normalizes region values before passing to runCheck", async () => {
    mocks.runCheck.mockResolvedValue({
      counts: { error: 0, warn: 0, info: 0 },
    });

    const exitCode = await handleCheckCommand({
      region: "US",
    });

    expect(exitCode).toBe(0);
    expect(mocks.runCheck).toHaveBeenCalledWith({
      configPath: undefined,
      spaceId: undefined,
      region: "us",
      token: undefined,
      ruleOverrides: {},
    });
  });

  it("returns 1 when errors exist and prints json format", async () => {
    mocks.runCheck.mockResolvedValue({
      counts: { error: 2, warn: 0, info: 0 },
    });

    const exitCode = await handleCheckCommand({
      format: "json",
    });

    expect(exitCode).toBe(1);
    expect(mocks.formatJsonReport).toHaveBeenCalledTimes(1);
    expect(logSpy).toHaveBeenCalledWith('{"format":"json"}');
  });

  it("returns 2 in strict mode when warnings exist", async () => {
    mocks.runCheck.mockResolvedValue({
      counts: { error: 0, warn: 1, info: 0 },
    });

    const exitCode = await handleCheckCommand({
      strict: true,
    });

    expect(exitCode).toBe(2);
  });

  it("rejects invalid --space values", async () => {
    await expect(
      handleCheckCommand({
        space: "abc",
      }),
    ).rejects.toThrow("--space must be a positive integer");
  });

  it("rejects invalid --region values", async () => {
    await expect(
      handleCheckCommand({
        region: "moon",
      }),
    ).rejects.toThrow("--region must be one of: eu|us|ca|ap");
  });

  it("supports plugin-defined reporters via --format", async () => {
    const reporter = vi.fn().mockReturnValue("plugin reporter output");
    mocks.runCheck.mockResolvedValue({
      configPath: "bloktor.config.js",
      config: {
        plugins: {
          acme: {
            reporters: {
              custom: reporter,
            },
          },
        },
      },
      space: { id: 7, name: "Demo" },
      findings: [],
      counts: { error: 0, warn: 0, info: 0 },
      activeRules: [],
    });

    const exitCode = await handleCheckCommand({
      format: "acme/custom",
    });

    expect(exitCode).toBe(0);
    expect(reporter).toHaveBeenCalledWith(
      expect.objectContaining({
        configPath: "bloktor.config.js",
        space: { id: 7, name: "Demo" },
        counts: { error: 0, warn: 0, info: 0 },
      }),
    );
    expect(logSpy).toHaveBeenCalledWith("plugin reporter output");
  });
});

describe("diagnose command runtime", () => {
  it("prints terminal summary with finding limit and returns diagnose exit code", async () => {
    mocks.diagnose.mockResolvedValue({
      space: { id: 77, name: "Demo Space" },
      score: { score: 82, label: "Good" },
      summary: { errors: 0, warnings: 2, info: 1, total: 3, activeRules: 39 },
      failOn: "warning",
      exitCode: 2,
      baselineCache: { path: ".bloktor/snapshots/space-77.json", exists: true },
      findings: [
        {
          ruleId: "config/require-workflow",
          severity: "warn",
          message: "Workflow should be configured.",
          target: { type: "space" },
        },
        {
          ruleId: "schema/require-field-description",
          severity: "warn",
          message: "Field missing description.",
          target: { type: "field", component: "page", field: "body" },
        },
        {
          ruleId: "best-practice/no-empty-groups",
          severity: "info",
          message: "Group is empty.",
          target: { type: "group", group: "SEO" },
        },
      ],
    });

    const exitCode = await handleDiagnoseCommand({
      space: "77",
      failOn: "warning",
      limit: "2",
      rule: ["schema/max-fields=off"],
    });

    expect(exitCode).toBe(2);
    expect(mocks.diagnose).toHaveBeenCalledWith({
      configPath: undefined,
      spaceId: 77,
      region: undefined,
      token: undefined,
      ruleOverrides: { "schema/max-fields": "off" },
      failOn: "warning",
    });

    const printed = String(logSpy?.mock.calls[0]?.[0] ?? "");
    expect(printed).toContain("Bloktor diagnose for Demo Space (77)");
    expect(printed).toContain("Top findings (2/3):");
    expect(printed).toContain("- ... 1 more");
  });

  it("prints JSON report when requested", async () => {
    const payload = {
      space: { id: 1, name: "Space" },
      score: { score: 100, label: "Excellent" },
      summary: { errors: 0, warnings: 0, info: 0, total: 0, activeRules: 39 },
      failOn: "error",
      exitCode: 0,
      baselineCache: { path: ".bloktor/snapshots/space-1.json", exists: false },
      findings: [],
    };
    mocks.diagnose.mockResolvedValue(payload);

    const exitCode = await handleDiagnoseCommand({
      format: "json",
    });

    expect(exitCode).toBe(0);
    expect(logSpy).toHaveBeenCalledWith(JSON.stringify(payload, null, 2));
  });

  it("rejects invalid fail policies", async () => {
    await expect(
      handleDiagnoseCommand({
        failOn: "fatal",
      }),
    ).rejects.toThrow("--fail-on must be one of: none|error|warning");
  });

  it("rejects invalid format values", async () => {
    await expect(
      handleDiagnoseCommand({
        format: "xml" as unknown as "terminal",
      }),
    ).rejects.toThrow('Unknown --format "xml". Available: terminal, json');
    expect(mocks.diagnose).not.toHaveBeenCalled();
  });
});

describe("diff command runtime", () => {
  it("prints terminal diff and returns 1 for breaking changes", async () => {
    mocks.runDiff.mockResolvedValue({
      source: { kind: "space", label: "space:11", spaceId: 11 },
      target: { spaceId: 99, name: "Prod", region: "eu" },
      cache: {
        path: ".bloktor/snapshots/space-99.json",
        usedAsSource: true,
        written: true,
      },
      counts: {
        breaking: 1,
        "probably-breaking": 0,
        warning: 1,
        safe: 0,
      },
      changes: [
        {
          classification: "warning",
          kind: "field-added",
          component: "article",
          field: "subtitle",
          message: "Field added.",
        },
        {
          classification: "breaking",
          kind: "field-removed",
          component: "page",
          field: "body",
          message: "Field removed.",
        },
      ],
    });

    const exitCode = await handleDiffCommand({
      space: "99",
      source: "space:11",
      cacheFile: ".bloktor/snapshots/space-99.json",
      writeCache: true,
    });

    expect(exitCode).toBe(1);
    expect(mocks.runDiff).toHaveBeenCalledWith({
      spaceId: 99,
      source: "space:11",
      configPath: undefined,
      region: undefined,
      token: undefined,
      cachePath: ".bloktor/snapshots/space-99.json",
      writeCache: true,
    });

    const printed = String(logSpy?.mock.calls[0]?.[0] ?? "");
    expect(printed).toContain("Source cache: .bloktor/snapshots/space-99.json");
    expect(printed).toContain("Updated cache: .bloktor/snapshots/space-99.json");

    const breakingIndex = printed.indexOf("[breaking]");
    const warningIndex = printed.indexOf("[warning]");
    expect(breakingIndex).toBeGreaterThanOrEqual(0);
    expect(warningIndex).toBeGreaterThanOrEqual(0);
    expect(breakingIndex).toBeLessThan(warningIndex);
  });

  it("prints json and returns 0 when no breaking changes exist", async () => {
    const payload = {
      source: { kind: "file", label: "snapshot.json" },
      target: { spaceId: 99, name: "Prod", region: "eu" },
      counts: {
        breaking: 0,
        "probably-breaking": 0,
        warning: 0,
        safe: 1,
      },
      changes: [
        {
          classification: "safe",
          kind: "field-added",
          component: "page",
          field: "headline",
          message: "Safe addition.",
        },
      ],
    };
    mocks.runDiff.mockResolvedValue(payload);

    const exitCode = await handleDiffCommand({
      format: "json",
    });

    expect(exitCode).toBe(0);
    expect(logSpy).toHaveBeenCalledWith(JSON.stringify(payload, null, 2));
  });

  it("rejects invalid --space values", async () => {
    await expect(
      handleDiffCommand({
        space: "-5",
      }),
    ).rejects.toThrow("--space must be a positive integer");
  });

  it("rejects invalid format values", async () => {
    await expect(
      handleDiffCommand({
        format: "xml" as unknown as "terminal",
      }),
    ).rejects.toThrow('Unknown --format "xml". Available: terminal, json');
    expect(mocks.runDiff).not.toHaveBeenCalled();
  });
});

describe("fix command runtime", () => {
  it("disables interactive mode when CI is set even if stdin/stdout are TTY", async () => {
    mocks.runFix.mockResolvedValue({
      dryRun: true,
      skippedCount: 0,
    });

    const originalCi = process.env.CI;
    const originalStdinTTY = process.stdin.isTTY;
    const originalStdoutTTY = process.stdout.isTTY;

    process.env.CI = "1";
    Object.defineProperty(process.stdin, "isTTY", { configurable: true, value: true });
    Object.defineProperty(process.stdout, "isTTY", { configurable: true, value: true });

    try {
      const exitCode = await handleFixCommand({
        format: "json",
      });

      expect(exitCode).toBe(0);
      expect(mocks.runFix).toHaveBeenCalledTimes(1);
      expect(mocks.runCheck).not.toHaveBeenCalled();
    } finally {
      if (originalCi === undefined) {
        delete process.env.CI;
      } else {
        process.env.CI = originalCi;
      }
      Object.defineProperty(process.stdin, "isTTY", {
        configurable: true,
        value: originalStdinTTY,
      });
      Object.defineProperty(process.stdout, "isTTY", {
        configurable: true,
        value: originalStdoutTTY,
      });
    }
  });

  it("prints terminal output and returns 2 when apply mode has skipped items", async () => {
    mocks.runFix.mockResolvedValue({
      dryRun: false,
      skippedCount: 1,
      space: { id: 99, name: "Space 99" },
      preFixSnapshot: {
        path: ".bloktor/snapshots/pre-fix-space-99-2026.json",
      },
      totalFindings: 4,
      fixableFindings: 3,
      plannedCount: 2,
      appliedCount: 1,
      migrationFiles: [],
      planned: [
        {
          status: "applied",
          fixKind: "safe",
          finding: { ruleId: "schema/no-untyped-bloks" },
          result: { description: "Updated component" },
        },
      ],
      skipped: [
        {
          fixKind: "confirm",
          finding: { ruleId: "config/require-richtext-toolbar" },
          reason: "Confirmation required",
          result: { description: "Skipped", operations: [] },
        },
      ],
    });

    const exitCode = await handleFixCommand({
      apply: true,
      interactive: false,
    });

    expect(exitCode).toBe(2);
    const printed = String(logSpy?.mock.calls[0]?.[0] ?? "");
    expect(printed).toContain("Mode: apply");
    expect(printed).toContain("Pre-fix snapshot: .bloktor/snapshots/pre-fix-space-99-2026.json");
    expect(printed).toContain("[applied] safe schema/no-untyped-bloks");
    expect(printed).toContain("Skipped:");
  });

  it("returns 0 in dry-run mode even when skipped findings exist", async () => {
    mocks.runFix.mockResolvedValue({
      dryRun: true,
      skippedCount: 2,
      space: { id: 1, name: "Space 1" },
      preFixSnapshot: null,
      totalFindings: 2,
      fixableFindings: 2,
      plannedCount: 0,
      appliedCount: 0,
      migrationFiles: [],
      planned: [],
      skipped: [],
    });

    const exitCode = await handleFixCommand({
      dryRun: true,
      interactive: false,
    });

    expect(exitCode).toBe(0);
  });

  it("rejects invalid format values", async () => {
    await expect(
      handleFixCommand({
        format: "xml" as unknown as "terminal",
      }),
    ).rejects.toThrow('Unknown --format "xml". Available: terminal, json');
    expect(mocks.runFix).not.toHaveBeenCalled();
  });
});

describe("init command runtime", () => {
  it("writes config using requested preset", async () => {
    const cwd = process.cwd();
    const tempDir = await mkdtemp(join(tmpdir(), "bloktor-cli-init-"));
    try {
      process.chdir(tempDir);
      mocks.writeInitConfig.mockResolvedValue(join(tempDir, "bloktor.config.js"));

      await handleInitCommand({
        preset: "strict",
      });

      expect(mocks.writeInitConfig).toHaveBeenCalledWith(
        expect.stringContaining(tempDir),
        "strict",
      );
      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('using built-in preset "strict"'),
      );
    } finally {
      process.chdir(cwd);
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  it("fails when config exists and --force is not set", async () => {
    const cwd = process.cwd();
    const tempDir = await mkdtemp(join(tmpdir(), "bloktor-cli-init-exists-"));
    try {
      process.chdir(tempDir);
      await writeFile(join(tempDir, "bloktor.config.js"), "export default {};\n", "utf8");

      await expect(
        handleInitCommand({
          force: false,
        }),
      ).rejects.toThrow("already exists");
    } finally {
      process.chdir(cwd);
      await rm(tempDir, { recursive: true, force: true });
    }
  });
});

describe("list-rules command runtime", () => {
  it("prints json when requested", async () => {
    const rules = [
      {
        id: "schema/no-untyped-bloks",
        source: "built-in",
      },
    ];
    mocks.listRules.mockResolvedValue(rules);

    await handleListRulesCommand({
      config: "bloktor.config.js",
      format: "json",
    });

    expect(mocks.listRules).toHaveBeenCalledWith({
      configPath: "bloktor.config.js",
    });
    expect(logSpy).toHaveBeenCalledWith(JSON.stringify(rules, null, 2));
  });

  it("prints friendly message when no rules are discovered", async () => {
    mocks.listRules.mockResolvedValue([]);

    await handleListRulesCommand({});

    expect(logSpy).toHaveBeenCalledWith("No rules discovered.");
  });

  it("prints terminal rows with plugin and configured metadata", async () => {
    mocks.listRules.mockResolvedValue([
      {
        id: "acme/custom-rule",
        category: "schema",
        defaultSeverity: "warn",
        fixable: "safe",
        source: "plugin",
        pluginName: "bloktor-plugin-acme",
        configured: ["error", { mode: "strict" }],
      },
    ]);

    await handleListRulesCommand({});

    const printed = String(logSpy?.mock.calls[0]?.[0] ?? "");
    expect(printed).toContain("Available rules:");
    expect(printed).toContain("fixable=safe");
    expect(printed).toContain("plugin=bloktor-plugin-acme");
    expect(printed).toContain('configured=["error",{"mode":"strict"}]');
  });

  it("rejects invalid format values", async () => {
    await expect(
      handleListRulesCommand({
        format: "xml" as unknown as "terminal",
      }),
    ).rejects.toThrow('Unknown --format "xml". Available: terminal, json');
    expect(mocks.listRules).not.toHaveBeenCalled();
  });
});

describe("snapshot command runtime", () => {
  it("runs snapshot and prints terminal output", async () => {
    mocks.runSnapshot.mockResolvedValue({
      snapshotPath: ".bloktor/snapshots/space-3.json",
      generatedAt: "2026-02-22T00:00:00.000Z",
      componentCount: 7,
      space: {
        id: 3,
        name: "Demo Space",
        region: "us",
      },
    });

    const exitCode = await handleSnapshotCommand({
      space: "3",
      region: "US",
      token: "token",
    });

    expect(exitCode).toBe(0);
    expect(mocks.runSnapshot).toHaveBeenCalledWith({
      spaceId: 3,
      configPath: undefined,
      region: "us",
      token: "token",
      outPath: undefined,
    });
    const printed = String(logSpy?.mock.calls[0]?.[0] ?? "");
    expect(printed).toContain("Bloktor snapshot saved");
    expect(printed).toContain("Region: us");
  });

  it("prints snapshot list warnings and truncates long warning lists", async () => {
    mocks.runSnapshotList.mockResolvedValue({
      directory: "/tmp/snaps",
      snapshots: [
        {
          name: "space-3.json",
          path: "/tmp/snaps/space-3.json",
          componentCount: 3,
          generatedAt: "2026-02-22T00:00:00.000Z",
          space: { id: 3, name: "Demo", region: "eu" },
        },
      ],
      warnings: [
        { name: "a.json", error: "bad json" },
        { name: "b.json", error: "bad json" },
        { name: "c.json", error: "bad json" },
        { name: "d.json", error: "bad json" },
        { name: "e.json", error: "bad json" },
        { name: "f.json", error: "bad json" },
      ],
    });

    const exitCode = await handleSnapshotListCommand({});

    expect(exitCode).toBe(0);
    const printed = String(logSpy?.mock.calls[0]?.[0] ?? "");
    expect(printed).toContain("Found snapshots: 1");
    expect(printed).toContain("Skipped invalid snapshots: 6");
    expect(printed).toContain("...and 1 more");
  });

  it("requires --file for snapshot inspect", async () => {
    await expect(handleSnapshotInspectCommand({})).rejects.toThrow("--file is required.");
  });

  it("rejects invalid format values for snapshot write", async () => {
    await expect(
      handleSnapshotCommand({
        format: "xml" as unknown as "terminal",
      }),
    ).rejects.toThrow('Unknown --format "xml". Available: terminal, json');
    expect(mocks.runSnapshot).not.toHaveBeenCalled();
  });

  it("rejects invalid format values for snapshot list", async () => {
    await expect(
      handleSnapshotListCommand({
        format: "xml" as unknown as "terminal",
      }),
    ).rejects.toThrow('Unknown --format "xml". Available: terminal, json');
    expect(mocks.runSnapshotList).not.toHaveBeenCalled();
  });

  it("rejects invalid format values for snapshot inspect", async () => {
    await expect(
      handleSnapshotInspectCommand({
        file: "/tmp/snaps/space-3.json",
        format: "xml" as unknown as "terminal",
      }),
    ).rejects.toThrow('Unknown --format "xml". Available: terminal, json');
    expect(mocks.runSnapshotInspect).not.toHaveBeenCalled();
  });

  it("prints terminal snapshot inspect output", async () => {
    mocks.runSnapshotInspect.mockResolvedValue({
      path: "/tmp/snaps/space-3.json",
      componentCount: 1,
      generatedAt: "2026-02-22T00:00:00.000Z",
      space: { id: 3, name: "Demo", region: "eu" },
      components: [
        {
          name: "page",
          fieldCount: 4,
          isRoot: true,
          isNestable: false,
        },
      ],
    });

    const exitCode = await handleSnapshotInspectCommand({
      file: "/tmp/snaps/space-3.json",
    });

    expect(exitCode).toBe(0);
    expect(mocks.runSnapshotInspect).toHaveBeenCalledWith({
      cwd: process.cwd(),
      filePath: "/tmp/snaps/space-3.json",
    });
    const printed = String(logSpy?.mock.calls[0]?.[0] ?? "");
    expect(printed).toContain("Component overview:");
    expect(printed).toContain("- page | fields: 4 | root: yes | nestable: no");
  });
});
