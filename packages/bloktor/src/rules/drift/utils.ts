import type {
  DiffClassification,
  FindingSeverity,
  RuleContext,
  SpaceReference,
} from "../../core/types.js";

export interface DriftTarget {
  label: string;
  reference: SpaceReference;
}

export type DriftTargetResolution =
  | {
      kind: "target";
      target: DriftTarget;
    }
  | {
      kind: "skip";
    }
  | {
      kind: "error";
      message: string;
    };

export function resolveDriftTarget(
  compareWith: RuleContext["compareWith"],
  options: Record<string, unknown>,
): DriftTargetResolution {
  const explicitSpace = asPositiveInteger(options.space);
  if (explicitSpace) {
    return {
      kind: "target",
      target: {
        label: `space:${explicitSpace}`,
        reference: { space: explicitSpace },
      },
    };
  }

  const requestedAlias = asString(options.target);
  if (requestedAlias) {
    const target = compareWith[requestedAlias];
    if (!target) {
      return {
        kind: "error",
        message: `Unknown compareWith target "${requestedAlias}". Add it to config.compareWith or pass options.space.`,
      };
    }

    return {
      kind: "target",
      target: {
        label: requestedAlias,
        reference: target,
      },
    };
  }

  const entries = Object.entries(compareWith);
  if (entries.length === 0) {
    return { kind: "skip" };
  }

  const production = entries.find(([alias]) => alias === "production");
  if (production) {
    return {
      kind: "target",
      target: {
        label: production[0],
        reference: production[1],
      },
    };
  }

  const [alias, reference] = [...entries].sort(([a], [b]) => a.localeCompare(b))[0];
  return {
    kind: "target",
    target: {
      label: alias,
      reference,
    },
  };
}

export function severityFromClassification(classification: DiffClassification): FindingSeverity {
  switch (classification) {
    case "breaking":
      return "error";
    case "probably-breaking":
    case "warning":
      return "warn";
    case "safe":
      return "info";
    default:
      return "warn";
  }
}

function asPositiveInteger(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    return null;
  }

  return value;
}

function asString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
