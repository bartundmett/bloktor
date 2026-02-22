import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  runCheck: vi.fn(),
  runFix: vi.fn(),
  runSnapshot: vi.fn(),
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
import { handleDiagnoseCommand } from "../src/commands/diagnose.js";
import { handleDiffCommand } from "../src/commands/diff.js";
import { handleFixCommand } from "../src/commands/fix.js";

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
});
