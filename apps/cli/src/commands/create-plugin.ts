import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const PACKAGE_NAME_PATTERN = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/;
const SEGMENT_PATTERN = /^[a-z0-9-]+$/;
const PLUGIN_PACKAGE_PREFIX = "bloktor-plugin-";

export interface CreatePluginCommandOptions {
  name?: string;
  namespace?: string;
  ruleName?: string;
  outDir?: string;
  force?: boolean;
}

export async function handleCreatePluginCommand(
  options: CreatePluginCommandOptions,
): Promise<void> {
  if (!options.name) {
    throw new Error(
      "--name is required. Example: --name bloktor-plugin-example or --name @scope/bloktor-plugin-example",
    );
  }

  const parsedName = parsePluginPackageName(options.name);
  const namespace = options.namespace
    ? normalizeSegment(options.namespace, "--namespace")
    : parsedName.defaultNamespace;
  const ruleName = options.ruleName
    ? normalizeSegment(options.ruleName, "--rule-name")
    : "example-rule";
  const outDir = resolve(process.cwd(), options.outDir ?? parsedName.defaultDirectory);

  const files = [
    resolve(outDir, "package.json"),
    resolve(outDir, "README.md"),
    resolve(outDir, "tsconfig.json"),
    resolve(outDir, "index.ts"),
    resolve(outDir, "rules", `${ruleName}.ts`),
    resolve(outDir, "tests", `${ruleName}.test.ts`),
  ];

  if (!options.force) {
    const existing = files.find((filePath) => existsSync(filePath));
    if (existing) {
      throw new Error(
        `Refusing to overwrite existing file: ${existing}. Use --force to overwrite.`,
      );
    }
  }

  const importName = `${toCamelCase(ruleName)}Rule`;
  const ruleId = `${namespace}/${ruleName}`;

  await mkdir(resolve(outDir, "rules"), { recursive: true });
  await mkdir(resolve(outDir, "tests"), { recursive: true });

  await Promise.all([
    writeFile(
      resolve(outDir, "package.json"),
      renderPackageJson(parsedName.packageName, namespace),
      "utf8",
    ),
    writeFile(
      resolve(outDir, "README.md"),
      renderReadme(parsedName.packageName, namespace, ruleName),
      "utf8",
    ),
    writeFile(resolve(outDir, "tsconfig.json"), renderTsconfig(), "utf8"),
    writeFile(
      resolve(outDir, "index.ts"),
      renderIndexTemplate(parsedName.packageName, namespace, ruleName, importName),
      "utf8",
    ),
    writeFile(resolve(outDir, "rules", `${ruleName}.ts`), renderRuleTemplate(ruleId), "utf8"),
    writeFile(
      resolve(outDir, "tests", `${ruleName}.test.ts`),
      renderTestTemplate(ruleName, ruleId),
      "utf8",
    ),
  ]);

  console.log(`Created plugin scaffold in ${outDir}`);
  console.log(`Rule id: ${ruleId}`);
  console.log("Next steps:");
  console.log(`  1. cd ${outDir}`);
  console.log("  2. npm install");
  console.log("  3. npm test");
}

interface ParsedPluginPackageName {
  packageName: string;
  defaultDirectory: string;
  defaultNamespace: string;
}

function parsePluginPackageName(input: string): ParsedPluginPackageName {
  const packageName = input.trim();
  if (!packageName) {
    throw new Error("Plugin package name cannot be empty.");
  }

  if (!PACKAGE_NAME_PATTERN.test(packageName)) {
    throw new Error(
      "Invalid plugin package name. Use lowercase npm package syntax, e.g. bloktor-plugin-example.",
    );
  }

  const unscoped = packageName.startsWith("@") ? packageName.split("/")[1] : packageName;
  if (!unscoped) {
    throw new Error(`Invalid scoped package name: ${packageName}`);
  }

  if (!unscoped.startsWith(PLUGIN_PACKAGE_PREFIX)) {
    throw new Error(
      `Package name must start with "${PLUGIN_PACKAGE_PREFIX}" (or "@scope/${PLUGIN_PACKAGE_PREFIX}...").`,
    );
  }

  const namespace = unscoped.slice(PLUGIN_PACKAGE_PREFIX.length);
  if (!namespace || !SEGMENT_PATTERN.test(namespace)) {
    throw new Error(
      `Package suffix after "${PLUGIN_PACKAGE_PREFIX}" must use lowercase letters, numbers, and dashes.`,
    );
  }

  return {
    packageName,
    defaultDirectory: unscoped,
    defaultNamespace: namespace,
  };
}

function normalizeSegment(value: string, optionName: string): string {
  const normalized = value.trim();
  if (!normalized) {
    throw new Error(`${optionName} cannot be empty.`);
  }

  if (!SEGMENT_PATTERN.test(normalized)) {
    throw new Error(`${optionName} must use lowercase letters, numbers, and dashes.`);
  }

  return normalized;
}

function toCamelCase(input: string): string {
  const parts = input.split("-");
  const [head, ...tail] = parts;
  return [head, ...tail.map((part) => part.charAt(0).toUpperCase() + part.slice(1))].join("");
}

function renderPackageJson(packageName: string, namespace: string): string {
  const content = {
    name: packageName,
    version: "0.1.0",
    description: `Bloktor plugin for ${namespace} conventions.`,
    type: "module",
    main: "dist/index.js",
    types: "dist/index.d.ts",
    files: ["dist"],
    scripts: {
      build: "tsc -p tsconfig.json",
      test: "vitest run",
      typecheck: "tsc -p tsconfig.json --noEmit",
      clean: "rm -rf dist tsconfig.tsbuildinfo",
    },
    keywords: ["bloktor", "bloktorplugin", namespace],
    peerDependencies: {
      bloktor: ">=0.1.0",
    },
    devDependencies: {
      bloktor: "^0.1.0",
      typescript: "^5.8.3",
      vitest: "^3.2.4",
    },
  };

  return `${JSON.stringify(content, null, 2)}\n`;
}

function renderTsconfig(): string {
  const content = {
    compilerOptions: {
      target: "ES2022",
      module: "NodeNext",
      moduleResolution: "NodeNext",
      declaration: true,
      outDir: "dist",
      strict: true,
      skipLibCheck: true,
    },
    include: ["index.ts", "rules/**/*.ts", "tests/**/*.ts"],
  };

  return `${JSON.stringify(content, null, 2)}\n`;
}

function renderIndexTemplate(
  packageName: string,
  namespace: string,
  ruleName: string,
  importName: string,
): string {
  return `import type { BloktorPlugin } from "bloktor";

import ${importName} from "./rules/${ruleName}.js";

const namespace = "${namespace}";
const ruleName = "${ruleName}";
const ruleId = \`\${namespace}/\${ruleName}\`;

const plugin: BloktorPlugin = {
  meta: {
    name: "${packageName}",
    version: "0.1.0"
  },
  rules: {
    [ruleName]: ${importName}
  },
  configs: {}
};

Object.assign(plugin.configs, {
  recommended: {
    plugins: {
      [namespace]: plugin
    },
    rules: {
      [ruleId]: "warn"
    }
  },
  strict: {
    plugins: {
      [namespace]: plugin
    },
    rules: {
      [ruleId]: "error"
    }
  }
});

export default plugin;
`;
}

function renderRuleTemplate(ruleId: string): string {
  return `import type { BloktorRuleDefinition } from "bloktor";

const ruleId = "${ruleId}";

const rule: BloktorRuleDefinition = {
  meta: {
    description: "Ensures a required component exists in the target space.",
    category: "schema",
    defaultSeverity: "warn",
    docs: {
      description: "Starter rule generated by bloktor create-plugin."
    },
    schema: [
      {
        type: "object",
        properties: {
          componentName: {
            type: "string",
            default: "page"
          }
        },
        additionalProperties: false
      }
    ]
  },
  requires: ["components"],
  async check({ components, options }) {
    const componentName =
      typeof options.componentName === "string" && options.componentName.trim().length > 0
        ? options.componentName.trim()
        : "page";

    if (components.some((component) => component.name === componentName)) {
      return [];
    }

    return [
      {
        ruleId,
        severity: "warn",
        message: \`Expected component "\${componentName}" to exist.\`,
        target: { type: "space" },
        suggestion: \`Create a component named "\${componentName}".\`
      }
    ];
  }
};

export default rule;
`;
}

function renderTestTemplate(ruleName: string, ruleId: string): string {
  return `import { describe } from "vitest";

import { RuleTester } from "bloktor/testing";
import rule from "../rules/${ruleName}.js";

const tester = new RuleTester(rule, "${ruleId}");

describe("${ruleId}", () => {
  tester.valid([
    {
      name: "passes when required component exists",
      components: [{ name: "page" }]
    }
  ]);

  tester.invalid([
    {
      name: "fails when required component is missing",
      components: [{ name: "article" }],
      expectedFindings: [
        {
          ruleId: "${ruleId}",
          severity: "warn",
          message: /Expected component "page" to exist/
        }
      ]
    }
  ]);
});
`;
}

function renderReadme(packageName: string, namespace: string, ruleName: string): string {
  return `# ${packageName}

Plugin scaffold generated by \`bloktor create-plugin\`.

## Development

\`\`\`bash
npm install
npm run typecheck
npm test
npm run build
\`\`\`

## Usage

\`\`\`js
import { defineConfig } from "bloktor";
import plugin from "${packageName}";

export default defineConfig({
  plugins: {
    ${namespace}: plugin
  },
  rules: {
    "${namespace}/${ruleName}": "warn"
  }
});
\`\`\`
`;
}
