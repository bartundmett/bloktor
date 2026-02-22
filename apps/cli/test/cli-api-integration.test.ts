import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, beforeAll, describe, expect, it } from "vitest";

const __dirname = dirname(fileURLToPath(import.meta.url));
const cliRoot = resolve(__dirname, "..");
const cliEntrypoint = resolve(cliRoot, "src/index.ts");
const workspaceRoot = resolve(cliRoot, "..", "..");
const require = createRequire(import.meta.url);
const tsxCliPath = require.resolve("tsx/cli");

interface MockComponent {
  id: number;
  name: string;
  display_name: string;
  schema: Record<string, unknown>;
  is_root: boolean;
  is_nestable: boolean;
  component_group_uuid: string | null;
  component_group_name: string | null;
  preset_ids: number[];
  created_at: string;
  updated_at: string;
}

interface MockSpaceState {
  id: number;
  name: string;
  region: string;
  components: MockComponent[];
}

interface RecordedApiCall {
  method: string;
  pathname: string;
  query: string;
  body?: unknown;
}

interface MockApiServer {
  baseUrl: string;
  calls: RecordedApiCall[];
  close(): Promise<void>;
}

interface CliResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

const tempDirs: string[] = [];
const servers: MockApiServer[] = [];

afterEach(async () => {
  await Promise.all(
    servers.map(async (server) => {
      await server.close();
    }),
  );
  servers.length = 0;

  await Promise.all(
    tempDirs.map(async (dir) => {
      await rm(dir, { recursive: true, force: true });
    }),
  );
  tempDirs.length = 0;
});

beforeAll(() => {
  const result = spawnSync("npm", ["run", "-w", "@bloktor/core", "build"], {
    cwd: workspaceRoot,
    encoding: "utf8",
  });

  if (result.status !== 0) {
    throw new Error(
      `Failed to build @bloktor/core for CLI integration tests.\nstdout:\n${result.stdout}\nstderr:\n${result.stderr}`,
    );
  }
});

describe("CLI API integration (no core mocks)", () => {
  it("runs check end-to-end and returns check-report JSON", async () => {
    const dir = await createTempDir();
    const server = await createMockApiServer([
      {
        id: 1,
        name: "Integration Space",
        region: "eu",
        components: [
          component("page", {
            id: 10,
            is_root: false,
          }),
        ],
      },
    ]);

    await writeJsonConfig(dir, {
      space: 1,
      region: "eu",
      rules: {
        "hierarchy/require-root": "error",
      },
    });

    const result = await runCli(
      ["check", "--config", ".bloktorrc.json", "--token", "token", "--format", "json"],
      {
        cwd: dir,
        env: {
          STORYBLOK_MAPI_BASE_URL: `${server.baseUrl}/v1`,
        },
      },
    );

    expect(result.code).toBe(1);
    expect(result.stderr).toBe("");

    const payload = JSON.parse(result.stdout) as {
      outputSchema: string;
      findings: Array<{ ruleId: string }>;
      counts: { error: number };
    };

    expect(payload.outputSchema).toBe("bloktor/check-report");
    expect(payload.counts.error).toBe(1);
    expect(payload.findings.some((finding) => finding.ruleId === "hierarchy/require-root")).toBe(
      true,
    );
    expect(server.calls.some((call) => call.pathname === "/v1/spaces/1/components")).toBe(true);
  });

  it("runs diagnose end-to-end and enforces fail-on warning", async () => {
    const dir = await createTempDir();
    const server = await createMockApiServer([
      {
        id: 1,
        name: "Integration Space",
        region: "eu",
        components: [
          component("hero_banner", {
            id: 10,
            display_name: "",
            is_root: true,
          }),
        ],
      },
    ]);

    await writeJsonConfig(dir, {
      space: 1,
      region: "eu",
      rules: {
        "naming/require-display-name": "warn",
      },
    });

    const result = await runCli(
      [
        "diagnose",
        "--config",
        ".bloktorrc.json",
        "--token",
        "token",
        "--format",
        "json",
        "--fail-on",
        "warning",
      ],
      {
        cwd: dir,
        env: {
          STORYBLOK_MAPI_BASE_URL: `${server.baseUrl}/v1`,
        },
      },
    );

    expect(result.code).toBe(1);
    expect(result.stderr).toBe("");

    const payload = JSON.parse(result.stdout) as {
      outputSchema: string;
      failOn: string;
      summary: { warnings: number };
      activeRuleIds: string[];
    };

    expect(payload.outputSchema).toBe("bloktor/diagnose-report");
    expect(payload.failOn).toBe("warning");
    expect(payload.summary.warnings).toBe(1);
    expect(payload.activeRuleIds).toContain("naming/require-display-name");
  });

  it("runs diff end-to-end between two spaces", async () => {
    const dir = await createTempDir();
    const server = await createMockApiServer([
      {
        id: 1,
        name: "Target Space",
        region: "eu",
        components: [
          component("page", {
            id: 10,
            is_root: true,
            schema: {
              title: {
                type: "richtext",
                pos: 0,
              },
            },
          }),
        ],
      },
      {
        id: 2,
        name: "Source Space",
        region: "eu",
        components: [
          component("page", {
            id: 11,
            is_root: true,
            schema: {
              title: {
                type: "text",
                pos: 0,
              },
            },
          }),
        ],
      },
    ]);

    const result = await runCli(
      ["diff", "--space", "1", "--source", "space:2", "--token", "token", "--format", "json"],
      {
        cwd: dir,
        env: {
          STORYBLOK_MAPI_BASE_URL: `${server.baseUrl}/v1`,
        },
      },
    );

    expect(result.code).toBe(1);
    expect(result.stderr).toBe("");

    const payload = JSON.parse(result.stdout) as {
      outputSchema: string;
      source: { kind: string; spaceId?: number };
      counts: { breaking: number };
      changes: Array<{ kind: string; classification: string }>;
    };

    expect(payload.outputSchema).toBe("bloktor/diff-report");
    expect(payload.source.kind).toBe("space");
    expect(payload.source.spaceId).toBe(2);
    expect(payload.counts.breaking).toBeGreaterThanOrEqual(1);
    expect(
      payload.changes.some(
        (change) => change.kind === "field-type-changed" && change.classification === "breaking",
      ),
    ).toBe(true);
  });

  it("runs fix --apply end-to-end and writes component updates", async () => {
    const dir = await createTempDir();
    const server = await createMockApiServer([
      {
        id: 1,
        name: "Integration Space",
        region: "eu",
        components: [
          component("hero_banner", {
            id: 10,
            display_name: "",
            is_root: true,
          }),
        ],
      },
    ]);

    await writeJsonConfig(dir, {
      space: 1,
      region: "eu",
      rules: {
        "naming/require-display-name": "warn",
      },
    });

    const result = await runCli(
      [
        "fix",
        "--config",
        ".bloktorrc.json",
        "--token",
        "token",
        "--apply",
        "--yes",
        "--no-interactive",
        "--format",
        "json",
      ],
      {
        cwd: dir,
        env: {
          STORYBLOK_MAPI_BASE_URL: `${server.baseUrl}/v1`,
        },
      },
    );

    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");

    const payload = JSON.parse(result.stdout) as {
      dryRun: boolean;
      appliedCount: number;
      skippedCount: number;
      planned: Array<{ status: string }>;
    };

    expect(payload.dryRun).toBe(false);
    expect(payload.appliedCount).toBe(1);
    expect(payload.skippedCount).toBe(0);
    expect(payload.planned.some((item) => item.status === "applied")).toBe(true);

    const updateCall = server.calls.find(
      (call) => call.method === "PUT" && call.pathname === "/v1/spaces/1/components/10",
    );
    expect(updateCall).toBeDefined();
    const body = updateCall?.body as { component?: { display_name?: string } };
    expect(body.component?.display_name).toBe("Hero Banner");
  });
});

async function createTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "bloktor-cli-api-"));
  tempDirs.push(dir);
  return dir;
}

async function writeJsonConfig(cwd: string, config: Record<string, unknown>): Promise<void> {
  await writeFile(join(cwd, ".bloktorrc.json"), JSON.stringify(config, null, 2), "utf8");
  const fileStat = await stat(join(cwd, ".bloktorrc.json"));
  expect(fileStat.isFile()).toBe(true);
}

async function runCli(
  args: string[],
  options: {
    cwd: string;
    env?: Record<string, string | undefined>;
  },
): Promise<CliResult> {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(process.execPath, [tsxCliPath, cliEntrypoint, ...args], {
      cwd: options.cwd,
      env: {
        ...process.env,
        ...options.env,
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

async function createMockApiServer(spaces: MockSpaceState[]): Promise<MockApiServer> {
  const calls: RecordedApiCall[] = [];
  const spaceState = new Map<number, MockSpaceState>(
    spaces.map((space) => [space.id, cloneSpace(space)]),
  );

  const server = createServer(async (req, res) => {
    const method = (req.method ?? "GET").toUpperCase();
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const pathname = url.pathname;
    const body = await readRequestBody(req);

    calls.push({
      method,
      pathname,
      query: url.search,
      body,
    });

    try {
      if (method === "GET" && /^\/v1\/spaces\/\d+$/.test(pathname)) {
        const id = Number(pathname.split("/").at(-1));
        const space = requireSpace(spaceState, id);
        return sendJson(res, {
          space: normalizeSpacePayload(space),
        });
      }

      if (method === "GET" && /^\/v1\/spaces\/\d+\/components$/.test(pathname)) {
        const id = Number(pathname.split("/")[3]);
        const space = requireSpace(spaceState, id);
        return sendJson(res, {
          components: space.components,
        });
      }

      if (method === "GET" && /^\/v1\/spaces\/\d+\/component_groups$/.test(pathname)) {
        return sendJson(res, {
          component_groups: [],
        });
      }

      if (method === "GET" && /^\/v1\/spaces\/\d+\/datasources$/.test(pathname)) {
        return sendJson(res, {
          datasources: [],
        });
      }

      if (method === "PUT" && /^\/v1\/spaces\/\d+\/components\/\d+$/.test(pathname)) {
        const spaceId = Number(pathname.split("/")[3]);
        const componentId = Number(pathname.split("/").at(-1));
        const space = requireSpace(spaceState, spaceId);
        const payload = asObject(body);
        const componentPatch = asObject(payload.component);

        const component = space.components.find((entry) => entry.id === componentId);
        if (!component) {
          return sendJson(res, { error: "component not found" }, 404);
        }

        Object.assign(component, componentPatch);
        return sendJson(res, { component });
      }

      return sendJson(
        res,
        {
          error: `Unhandled mock API route: ${method} ${pathname}`,
        },
        404,
      );
    } catch (error) {
      return sendJson(
        res,
        {
          error: error instanceof Error ? error.message : String(error),
        },
        500,
      );
    }
  });

  await new Promise<void>((resolvePromise, rejectPromise) => {
    server.listen(0, "127.0.0.1", (error?: Error) => {
      if (error) {
        rejectPromise(error);
        return;
      }

      resolvePromise();
    });
  });

  const address = server.address() as AddressInfo;
  const mockServer: MockApiServer = {
    baseUrl: `http://127.0.0.1:${address.port}`,
    calls,
    async close() {
      await new Promise<void>((resolvePromise, rejectPromise) => {
        server.close((error) => {
          if (error) {
            rejectPromise(error);
            return;
          }

          resolvePromise();
        });
      });
    },
  };
  servers.push(mockServer);

  return mockServer;
}

function normalizeSpacePayload(space: MockSpaceState): Record<string, unknown> {
  return {
    id: space.id,
    name: space.name,
    region: space.region,
    language_codes: ["en"],
    default_lang: "en",
    plan: "enterprise",
  };
}

function requireSpace(state: Map<number, MockSpaceState>, id: number): MockSpaceState {
  const space = state.get(id);
  if (!space) {
    throw new Error(`Space ${id} not found in mock server`);
  }

  return space;
}

function component(name: string, overrides: Partial<MockComponent> = {}): MockComponent {
  return {
    id: overrides.id ?? 1,
    name,
    display_name: overrides.display_name ?? name,
    schema: overrides.schema ?? {},
    is_root: overrides.is_root ?? false,
    is_nestable: overrides.is_nestable ?? true,
    component_group_uuid: overrides.component_group_uuid ?? null,
    component_group_name: overrides.component_group_name ?? null,
    preset_ids: overrides.preset_ids ?? [],
    created_at: overrides.created_at ?? "",
    updated_at: overrides.updated_at ?? "",
  };
}

function cloneSpace(space: MockSpaceState): MockSpaceState {
  return {
    id: space.id,
    name: space.name,
    region: space.region,
    components: space.components.map((entry) => ({
      ...entry,
      schema: structuredClone(entry.schema),
    })),
  };
}

function sendJson(
  res: Parameters<typeof createServer>[0] extends (req: infer _Req, res: infer Res) => unknown
    ? Res
    : never,
  payload: unknown,
  statusCode = 200,
): void {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(payload));
}

async function readRequestBody(
  req: Parameters<typeof createServer>[0] extends (req: infer Req, res: infer _Res) => unknown
    ? Req
    : never,
): Promise<unknown> {
  const chunks: Buffer[] = [];

  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  if (chunks.length === 0) {
    return undefined;
  }

  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) {
    return undefined;
  }

  return JSON.parse(raw) as unknown;
}

function asObject(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {};
  }

  return value as Record<string, unknown>;
}
