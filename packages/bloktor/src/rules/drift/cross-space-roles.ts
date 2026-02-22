import type { BloktorRuleDefinition, Finding, SpaceRole } from "../../core/types.js";

import { resolveDriftTarget } from "./utils.js";

const RULE_ID = "drift/cross-space-roles";

const crossSpaceRolesRule: BloktorRuleDefinition = {
  meta: {
    description: "Detect space role drift between the current space and a reference space",
    category: "drift",
    defaultSeverity: "warn",
    docs: {
      description:
        "Compares role names and permission structures to detect authorization divergence.",
    },
    schema: [
      {
        type: "object",
        properties: {
          target: { type: "string" },
          space: { type: "integer", minimum: 1 },
          maxFindings: { type: "integer", minimum: 1, maximum: 2000, default: 200 },
        },
        additionalProperties: false,
      },
    ],
  },
  requires: ["spaceRoles"],
  async check({ spaceRoles, api, options, compareWith }) {
    const maxFindings = typeof options.maxFindings === "number" ? options.maxFindings : 200;
    const targetResult = resolveDriftTarget(compareWith, options);

    if (targetResult.kind === "skip") {
      return [];
    }

    if (targetResult.kind === "error") {
      return [
        {
          ruleId: RULE_ID,
          severity: "warn",
          message: targetResult.message,
          target: { type: "space" },
          suggestion: "Define config.compareWith or pass rule options with a space id.",
        },
      ];
    }

    const target = targetResult.target;

    try {
      const sourceRoles = await api.getSpaceRoles(target.reference.space);
      const findings = compareSpaceRoles(
        sourceRoles,
        spaceRoles ?? [],
        target.label,
        target.reference.space,
      );

      if (findings.length <= maxFindings) {
        return findings;
      }

      return [
        ...findings.slice(0, maxFindings),
        {
          ruleId: RULE_ID,
          severity: "warn",
          message: `Role drift output capped at ${maxFindings} findings.`,
          target: { type: "space" },
          suggestion: "Increase maxFindings in rule options to inspect full drift output.",
        },
      ];
    } catch (error) {
      return [
        {
          ruleId: RULE_ID,
          severity: "warn",
          message: `Unable to compare roles against "${target.label}" (${target.reference.space}): ${toErrorMessage(error)}`,
          target: { type: "space" },
        },
      ];
    }
  },
};

export default crossSpaceRolesRule;

function compareSpaceRoles(
  sourceRoles: SpaceRole[],
  targetRoles: SpaceRole[],
  targetLabel: string,
  targetSpace: number,
): Finding[] {
  const findings: Finding[] = [];
  const sourceByName = new Map(sourceRoles.map((role) => [role.name, role]));
  const targetByName = new Map(targetRoles.map((role) => [role.name, role]));
  const targetDescription = `"${targetLabel}" (${targetSpace})`;

  for (const [name, sourceRole] of sourceByName) {
    const targetRole = targetByName.get(name);

    if (!targetRole) {
      findings.push({
        ruleId: RULE_ID,
        severity: "warn",
        message: `Role "${name}" exists in reference ${targetDescription} but is missing in the current space.`,
        target: { type: "space" },
        suggestion: "Add the role or deliberately remove it from the reference setup.",
      });
      continue;
    }

    const sourcePermissions = stableStringify(sourceRole.permissions);
    const targetPermissions = stableStringify(targetRole.permissions);
    if (sourcePermissions !== targetPermissions) {
      findings.push({
        ruleId: RULE_ID,
        severity: "warn",
        message: `Role "${name}" permissions differ from reference ${targetDescription}.`,
        target: { type: "space" },
        suggestion: "Align role permissions across spaces.",
      });
    }
  }

  for (const [name] of targetByName) {
    if (sourceByName.has(name)) {
      continue;
    }

    findings.push({
      ruleId: RULE_ID,
      severity: "info",
      message: `Role "${name}" exists only in the current space (not in reference ${targetDescription}).`,
      target: { type: "space" },
      suggestion: "Review whether this role should exist in both spaces.",
    });
  }

  return findings;
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }

  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
    a.localeCompare(b),
  );
  const body = entries
    .map(([key, child]) => `${JSON.stringify(key)}:${stableStringify(child)}`)
    .join(",");

  return `{${body}}`;
}

function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
