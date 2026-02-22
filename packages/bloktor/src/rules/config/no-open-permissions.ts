import type { BloktorRuleDefinition, Finding } from "../../core/types.js";
import { toStringArray } from "../utils/storyblok.js";

const RULE_ID = "config/no-open-permissions";

const noOpenPermissionsRule: BloktorRuleDefinition = {
  meta: {
    description: "Detect roles with overly broad permissions",
    category: "config",
    defaultSeverity: "error",
    docs: {
      description:
        "Flags role permissions that appear globally open, based on known broad-access permission patterns.",
    },
    schema: [
      {
        type: "object",
        properties: {
          ignoreRoles: {
            type: "array",
            items: { type: "string" },
            default: [],
          },
        },
        additionalProperties: false,
      },
    ],
  },
  requires: ["spaceRoles"],
  async check({ spaceRoles, options }) {
    const ignoredRoles = new Set(
      toStringArray(options.ignoreRoles).map((role) => role.toLowerCase()),
    );
    const findings: Finding[] = [];

    for (const role of spaceRoles ?? []) {
      if (ignoredRoles.has(role.name.toLowerCase())) {
        continue;
      }

      const openKeys = detectOpenPermissionKeys(role.permissions);

      if (openKeys.length === 0) {
        continue;
      }

      findings.push({
        ruleId: RULE_ID,
        severity: "error",
        message: `Role \"${role.name}\" has potentially open permissions: ${openKeys.join(", ")}.`,
        target: { type: "space" },
        suggestion: "Restrict broad permissions to the smallest set of roles possible.",
      });
    }

    return findings;
  },
};

export default noOpenPermissionsRule;

function detectOpenPermissionKeys(permissions: Record<string, unknown>): string[] {
  const broad: string[] = [];

  walkPermissions(permissions, "", (key, value) => {
    if (typeof value !== "boolean") {
      return;
    }

    if (!value) {
      return;
    }

    const lower = key.toLowerCase();

    if (
      lower.includes("all") ||
      lower.includes("manage_users") ||
      lower.includes("manage_spaces") ||
      lower.includes("manage_permissions") ||
      lower.includes("access_everything")
    ) {
      broad.push(key);
    }
  });

  return [...new Set(broad)];
}

function walkPermissions(
  node: Record<string, unknown>,
  path: string,
  visit: (key: string, value: unknown) => void,
): void {
  for (const [key, value] of Object.entries(node)) {
    const fullPath = path ? `${path}.${key}` : key;

    if (isPlainObject(value)) {
      walkPermissions(value, fullPath, visit);
      continue;
    }

    visit(fullPath, value);
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
