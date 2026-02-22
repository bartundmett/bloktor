import type { FieldDefinition, SchemaDiffChange } from "../core/types.js";

export function classifyFieldEvolution(
  component: string,
  field: string,
  sourceField: FieldDefinition,
  targetField: FieldDefinition,
): SchemaDiffChange[] {
  const changes: SchemaDiffChange[] = [];

  if (sourceField.type !== targetField.type) {
    changes.push({
      kind: "field-type-changed",
      classification: "breaking",
      component,
      field,
      from: sourceField.type,
      to: targetField.type,
      message: `Field \"${component}.${field}\" changed type from \"${sourceField.type}\" to \"${targetField.type}\".`,
    });
  }

  if (!sourceField.required && targetField.required) {
    changes.push({
      kind: "field-required-added",
      classification: "warning",
      component,
      field,
      from: false,
      to: true,
      message: `Field \"${component}.${field}\" is now required.`,
    });
  }

  if (sourceField.type === "bloks" && targetField.type === "bloks") {
    const sourceWhitelist = toStringArray(sourceField.component_whitelist);
    const targetWhitelist = toStringArray(targetField.component_whitelist);

    if (becameMoreRestrictive(sourceWhitelist, targetWhitelist)) {
      changes.push({
        kind: "field-whitelist-restricted",
        classification: "warning",
        component,
        field,
        from: sourceWhitelist,
        to: targetWhitelist,
        message: `Field \"${component}.${field}\" has a more restrictive component whitelist.`,
      });
    }
  }

  if ((sourceField.description ?? "") !== (targetField.description ?? "")) {
    changes.push({
      kind: "field-description-updated",
      classification: "safe",
      component,
      field,
      from: sourceField.description ?? "",
      to: targetField.description ?? "",
      message: `Field \"${component}.${field}\" description changed.`,
    });
  }

  if ((sourceField.display_name ?? "") !== (targetField.display_name ?? "")) {
    changes.push({
      kind: "field-display-name-updated",
      classification: "safe",
      component,
      field,
      from: sourceField.display_name ?? "",
      to: targetField.display_name ?? "",
      message: `Field \"${component}.${field}\" display name changed.`,
    });
  }

  if (sourceField.pos !== targetField.pos) {
    changes.push({
      kind: "field-position-updated",
      classification: "safe",
      component,
      field,
      from: sourceField.pos,
      to: targetField.pos,
      message: `Field \"${component}.${field}\" position changed.`,
    });
  }

  return changes;
}

function becameMoreRestrictive(sourceWhitelist: string[], targetWhitelist: string[]): boolean {
  if (targetWhitelist.length === 0) {
    return false;
  }

  if (sourceWhitelist.length === 0) {
    return true;
  }

  const sourceSet = new Set(sourceWhitelist);
  const targetSubsetOfSource = targetWhitelist.every((name) => sourceSet.has(name));

  return targetSubsetOfSource && targetWhitelist.length < sourceWhitelist.length;
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((item): item is string => typeof item === "string" && item.length > 0);
}
