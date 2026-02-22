import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const promptMocks = vi.hoisted(() => ({
  intro: vi.fn(),
  note: vi.fn(),
  outro: vi.fn(),
}));

const coreMocks = vi.hoisted(() => ({
  runCheck: vi.fn(),
  runFix: vi.fn(),
  runSnapshot: vi.fn(),
  sanitizeErrorMessage: vi.fn(),
  createFixOperationHandlerCatalog: vi.fn(),
}));

const helperMocks = vi.hoisted(() => ({
  createInteractiveFixState: vi.fn(),
  isFindingFixable: vi.fn(),
  maybePersistIgnores: vi.fn(),
  processInteractiveFinding: vi.fn(),
  resolveToken: vi.fn(),
}));

vi.mock("@clack/prompts", () => ({
  intro: promptMocks.intro,
  note: promptMocks.note,
  outro: promptMocks.outro,
}));

vi.mock("@bloktor/core", () => ({
  runCheck: coreMocks.runCheck,
  runFix: coreMocks.runFix,
  runSnapshot: coreMocks.runSnapshot,
  sanitizeErrorMessage: coreMocks.sanitizeErrorMessage,
  createFixOperationHandlerCatalog: coreMocks.createFixOperationHandlerCatalog,
  StoryblokManagementApiClient: class StoryblokManagementApiClientMock {},
}));

vi.mock("../src/commands/fix-interactive-helpers.js", () => ({
  createInteractiveFixState: helperMocks.createInteractiveFixState,
  isFindingFixable: helperMocks.isFindingFixable,
  maybePersistIgnores: helperMocks.maybePersistIgnores,
  processInteractiveFinding: helperMocks.processInteractiveFinding,
  resolveToken: helperMocks.resolveToken,
}));

import { handleFixCommand } from "../src/commands/fix.js";

describe("fix command interactive flow", () => {
  const originalCi = process.env.CI;
  const originalStdinTTY = process.stdin.isTTY;
  const originalStdoutTTY = process.stdout.isTTY;

  beforeEach(() => {
    vi.clearAllMocks();

    helperMocks.createInteractiveFixState.mockReturnValue({
      planned: [],
      applied: [],
      skipped: [],
      ignoredPatterns: new Set<string>(),
      migrationFiles: [],
    });
    helperMocks.isFindingFixable.mockReturnValue(true);
    helperMocks.maybePersistIgnores.mockResolvedValue("none");
    helperMocks.resolveToken.mockReturnValue("token");
    coreMocks.createFixOperationHandlerCatalog.mockReturnValue(new Map());
    coreMocks.sanitizeErrorMessage.mockImplementation((error: unknown) =>
      error instanceof Error ? error.message : String(error),
    );
    coreMocks.runSnapshot.mockResolvedValue({
      snapshotPath: ".bloktor/snapshots/pre-fix-space-1.json",
    });

    coreMocks.runCheck.mockResolvedValue({
      configPath: "bloktor.config.js",
      config: {
        token: "config-token",
        region: "eu",
      },
      space: { id: 1, name: "Demo Space", region: "eu" },
      findings: [
        {
          ruleId: "schema/no-untyped-bloks",
          severity: "warn",
          message: "Missing field type",
          target: { type: "space" },
        },
      ],
      activeRules: [
        {
          id: "schema/no-untyped-bloks",
          definition: {
            meta: { fixable: "safe" },
            fix: async () => ({ applied: false, description: "fix", operations: [] }),
          },
        },
      ],
    });

    helperMocks.processInteractiveFinding.mockResolvedValue({
      kind: "skipped",
      item: {
        finding: {
          ruleId: "schema/no-untyped-bloks",
          severity: "warn",
          message: "Missing field type",
          target: { type: "space" },
        },
        fixKind: "safe",
        reason: "Skipped by user.",
      },
    });

    delete process.env.CI;
    Object.defineProperty(process.stdin, "isTTY", { configurable: true, value: true });
    Object.defineProperty(process.stdout, "isTTY", { configurable: true, value: true });
  });

  afterEach(() => {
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
  });

  it("runs interactive dry-run and prints summary", async () => {
    const exitCode = await handleFixCommand({
      interactive: true,
    });

    expect(exitCode).toBe(0);
    expect(coreMocks.runCheck).toHaveBeenCalledTimes(1);
    expect(helperMocks.processInteractiveFinding).toHaveBeenCalledTimes(1);
    expect(promptMocks.note).toHaveBeenCalledWith(
      expect.stringContaining("Mode: dry-run"),
      "Fix Summary",
    );
    expect(promptMocks.outro).toHaveBeenCalledWith("Fix session completed.");
  });

  it("returns 2 in interactive apply mode when skipped findings exist", async () => {
    const exitCode = await handleFixCommand({
      apply: true,
      interactive: true,
    });

    expect(exitCode).toBe(2);
    expect(coreMocks.runSnapshot).toHaveBeenCalledTimes(1);
    expect(promptMocks.note).toHaveBeenCalledWith(
      expect.stringContaining("Pre-fix snapshot: .bloktor/snapshots/pre-fix-space-1.json"),
      "Fix Summary",
    );
  });

  it("short-circuits when no fixable findings are available", async () => {
    helperMocks.isFindingFixable.mockReturnValue(false);

    const exitCode = await handleFixCommand({
      interactive: true,
    });

    expect(exitCode).toBe(0);
    expect(helperMocks.processInteractiveFinding).not.toHaveBeenCalled();
    expect(promptMocks.outro).toHaveBeenCalledWith("No fixable findings.");
  });
});
