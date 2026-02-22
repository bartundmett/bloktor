import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const PACKAGE_NAME_PATTERN = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/;
const CONFIG_PACKAGE_PREFIX = "bloktor-config-";

export interface CreateConfigCommandOptions {
  name?: string;
  preset?: "recommended" | "strict";
  outDir?: string;
  force?: boolean;
}

export async function handleCreateConfigCommand(
  options: CreateConfigCommandOptions,
): Promise<void> {
  if (!options.name) {
    throw new Error(
      "--name is required. Example: --name bloktor-config-acme or --name @scope/bloktor-config-acme",
    );
  }

  const parsedName = parseConfigPackageName(options.name);
  const preset = normalizePreset(options.preset);
  const outDir = resolve(process.cwd(), options.outDir ?? parsedName.defaultDirectory);
  const basePackage = preset === "strict" ? "bloktor-config-strict" : "bloktor-config-recommended";
  const baseImport = preset === "strict" ? "strict" : "recommended";

  const files = [
    resolve(outDir, "package.json"),
    resolve(outDir, "README.md"),
    resolve(outDir, "index.js"),
    resolve(outDir, "index.d.ts"),
  ];

  if (!options.force) {
    const existing = files.find((filePath) => existsSync(filePath));
    if (existing) {
      throw new Error(
        `Refusing to overwrite existing file: ${existing}. Use --force to overwrite.`,
      );
    }
  }

  await mkdir(outDir, { recursive: true });

  await Promise.all([
    writeFile(
      resolve(outDir, "package.json"),
      renderPackageJson(parsedName.packageName, parsedName.profileName, basePackage),
      "utf8",
    ),
    writeFile(resolve(outDir, "README.md"), renderReadme(parsedName.packageName, preset), "utf8"),
    writeFile(resolve(outDir, "index.js"), renderIndexTemplate(basePackage, baseImport), "utf8"),
    writeFile(resolve(outDir, "index.d.ts"), renderTypeDefinitions(), "utf8"),
  ]);

  console.log(`Created config scaffold in ${outDir}`);
  console.log(`Base preset: ${basePackage}`);
  console.log("Next steps:");
  console.log(`  1. cd ${outDir}`);
  console.log("  2. npm install");
  console.log("  3. Edit index.js to tune rules for your organization");
}

interface ParsedConfigPackageName {
  packageName: string;
  defaultDirectory: string;
  profileName: string;
}

function parseConfigPackageName(input: string): ParsedConfigPackageName {
  const packageName = input.trim();
  if (!packageName) {
    throw new Error("Config package name cannot be empty.");
  }

  if (!PACKAGE_NAME_PATTERN.test(packageName)) {
    throw new Error(
      "Invalid config package name. Use lowercase npm package syntax, e.g. bloktor-config-acme.",
    );
  }

  const unscoped = packageName.startsWith("@") ? packageName.split("/")[1] : packageName;
  if (!unscoped) {
    throw new Error(`Invalid scoped package name: ${packageName}`);
  }

  if (!unscoped.startsWith(CONFIG_PACKAGE_PREFIX)) {
    throw new Error(
      `Package name must start with "${CONFIG_PACKAGE_PREFIX}" (or "@scope/${CONFIG_PACKAGE_PREFIX}...").`,
    );
  }

  const profileName = unscoped.slice(CONFIG_PACKAGE_PREFIX.length);
  if (!profileName || !/^[a-z0-9-]+$/.test(profileName)) {
    throw new Error(
      `Package suffix after "${CONFIG_PACKAGE_PREFIX}" must use lowercase letters, numbers, and dashes.`,
    );
  }

  return {
    packageName,
    defaultDirectory: unscoped,
    profileName,
  };
}

function normalizePreset(value: string | undefined): "recommended" | "strict" {
  if (!value || value === "recommended") {
    return "recommended";
  }

  if (value === "strict") {
    return "strict";
  }

  throw new Error('Invalid --preset value. Use "recommended" or "strict".');
}

function renderPackageJson(packageName: string, profileName: string, basePackage: string): string {
  const content = {
    name: packageName,
    version: "0.1.0",
    description: `Shareable Bloktor config for ${profileName}.`,
    type: "module",
    main: "index.js",
    exports: {
      ".": "./index.js",
    },
    files: ["index.js", "index.d.ts", "README.md"],
    keywords: ["bloktor", "bloktorconfig", profileName],
    peerDependencies: {
      bloktor: ">=0.1.0",
    },
    dependencies: {
      [basePackage]: "^0.1.0",
    },
  };

  return `${JSON.stringify(content, null, 2)}\n`;
}

function renderIndexTemplate(basePackage: string, baseImport: string): string {
  return `import ${baseImport} from "${basePackage}";

export default [
  ${baseImport},
  {
    rules: {
      // "schema/max-fields": ["warn", { max: 24 }]
      // "naming/component-convention": ["error", { convention: "snake_case" }]
    }
  }
];
`;
}

function renderTypeDefinitions(): string {
  return `import type { BloktorConfig } from "bloktor";

declare const config: BloktorConfig | BloktorConfig[];

export default config;
`;
}

function renderReadme(packageName: string, preset: "recommended" | "strict"): string {
  const basePackage = preset === "strict" ? "bloktor-config-strict" : "bloktor-config-recommended";

  return `# ${packageName}

Shareable Bloktor config scaffold generated by \`bloktor create-config\`.

Base preset: \`${basePackage}\`

## Usage

\`\`\`js
import { defineConfig } from "bloktor";
import teamConfig from "${packageName}";

export default defineConfig({
  space: 12345,
  extends: [teamConfig]
});
\`\`\`
`;
}
