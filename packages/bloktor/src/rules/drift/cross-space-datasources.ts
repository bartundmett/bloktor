import type { BloktorRuleDefinition, Datasource, Finding } from "../../core/types.js";

import { resolveDriftTarget } from "./utils.js";

const RULE_ID = "drift/cross-space-datasources";

const crossSpaceDatasourcesRule: BloktorRuleDefinition = {
  meta: {
    description: "Detect datasource drift between the current space and a reference space",
    category: "drift",
    defaultSeverity: "error",
    docs: {
      description:
        "Compares datasource definitions and entry sets against a configured reference space.",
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
  requires: ["datasources"],
  async check({ datasources, api, options, compareWith }) {
    const maxFindings = typeof options.maxFindings === "number" ? options.maxFindings : 200;
    const targetResult = resolveDriftTarget(compareWith, options);

    if (targetResult.kind === "skip") {
      return [];
    }

    if (targetResult.kind === "error") {
      return [
        {
          ruleId: RULE_ID,
          severity: "error",
          message: targetResult.message,
          target: { type: "space" },
          suggestion: "Define config.compareWith or pass rule options with a space id.",
        },
      ];
    }

    const target = targetResult.target;

    try {
      const sourceDatasources = await api.getDatasources(target.reference.space);
      const findings = compareDatasources(sourceDatasources, datasources ?? [], {
        ruleId: RULE_ID,
        label: `${target.label} (${target.reference.space})`,
      });

      if (findings.length <= maxFindings) {
        return findings;
      }

      return [
        ...findings.slice(0, maxFindings),
        {
          ruleId: RULE_ID,
          severity: "warn",
          message: `Datasource drift output capped at ${maxFindings} findings.`,
          target: { type: "space" },
          suggestion: "Increase maxFindings in rule options to inspect full drift output.",
        },
      ];
    } catch (error) {
      return [
        {
          ruleId: RULE_ID,
          severity: "error",
          message: `Unable to compare datasources against "${target.label}" (${target.reference.space}): ${toErrorMessage(error)}`,
          target: { type: "space" },
        },
      ];
    }
  },
};

export default crossSpaceDatasourcesRule;

function compareDatasources(
  sourceDatasources: Datasource[],
  targetDatasources: Datasource[],
  context: {
    ruleId: string;
    label: string;
  },
): Finding[] {
  const findings: Finding[] = [];

  const sourceByKey = new Map(
    sourceDatasources.map((datasource) => [datasourceKey(datasource), datasource]),
  );
  const targetByKey = new Map(
    targetDatasources.map((datasource) => [datasourceKey(datasource), datasource]),
  );

  for (const [key, source] of sourceByKey) {
    const target = targetByKey.get(key);
    const datasourceTarget = { type: "datasource", datasource: source.name } as const;

    if (!target) {
      findings.push({
        ruleId: context.ruleId,
        severity: "warn",
        message: `Datasource "${source.name}" exists in reference "${context.label}" but is missing in the current space.`,
        target: datasourceTarget,
        suggestion:
          "Add the missing datasource or intentionally remove it from the reference space.",
      });
      continue;
    }

    const sourceDimensions = normalizeStringSet(source.dimensions ?? []);
    const targetDimensions = normalizeStringSet(target.dimensions ?? []);
    if (!setEquals(sourceDimensions, targetDimensions)) {
      findings.push({
        ruleId: context.ruleId,
        severity: "warn",
        message: `Datasource "${source.name}" dimensions differ from reference "${context.label}".`,
        target: datasourceTarget,
        suggestion: "Align datasource dimensions across spaces.",
      });
    }

    const sourceEntries = new Set(
      (source.entries ?? []).map((entry) => datasourceEntryKey(entry.value, entry.dimension_value)),
    );
    const targetEntries = new Set(
      (target.entries ?? []).map((entry) => datasourceEntryKey(entry.value, entry.dimension_value)),
    );

    const missingEntries = [...sourceEntries].filter((entry) => !targetEntries.has(entry));
    if (missingEntries.length > 0) {
      findings.push({
        ruleId: context.ruleId,
        severity: "warn",
        message: `Datasource "${source.name}" is missing ${missingEntries.length} reference entries.`,
        target: datasourceTarget,
        suggestion: "Sync datasource entries from the reference space.",
      });
    }

    const extraEntries = [...targetEntries].filter((entry) => !sourceEntries.has(entry));
    if (extraEntries.length > 0) {
      findings.push({
        ruleId: context.ruleId,
        severity: "info",
        message: `Datasource "${source.name}" has ${extraEntries.length} additional entries not found in reference "${context.label}".`,
        target: datasourceTarget,
        suggestion: "Review whether these extra entries are intentional.",
      });
    }
  }

  for (const [key, target] of targetByKey) {
    if (sourceByKey.has(key)) {
      continue;
    }

    findings.push({
      ruleId: context.ruleId,
      severity: "info",
      message: `Datasource "${target.name}" exists only in the current space (not in reference "${context.label}").`,
      target: { type: "datasource", datasource: target.name },
      suggestion: "Add this datasource to the reference space if it should be shared.",
    });
  }

  return findings;
}

function datasourceKey(datasource: Datasource): string {
  const slug = datasource.slug.trim().toLowerCase();
  if (slug.length > 0) {
    return slug;
  }

  return datasource.name.trim().toLowerCase();
}

function datasourceEntryKey(value: string, dimensionValue: string | undefined): string {
  return `${dimensionValue ?? ""}:${value}`;
}

function normalizeStringSet(items: string[]): Set<string> {
  return new Set(items.map((item) => item.trim().toLowerCase()).filter((item) => item.length > 0));
}

function setEquals<T>(left: Set<T>, right: Set<T>): boolean {
  if (left.size !== right.size) {
    return false;
  }

  for (const value of left) {
    if (!right.has(value)) {
      return false;
    }
  }

  return true;
}

function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
