import type {
  Component,
  DiffClassification,
  FieldDefinition,
  SchemaDiffChange,
  SchemaDiffResult,
} from "../core/types.js";

import { classifyFieldEvolution } from "./classifier.js";

export function compareComponentSchemas(
  sourceComponents: Component[],
  targetComponents: Component[],
): SchemaDiffResult {
  const changes: SchemaDiffChange[] = [];

  const sourceByName = new Map(sourceComponents.map((component) => [component.name, component]));
  const targetByName = new Map(targetComponents.map((component) => [component.name, component]));

  for (const [name, sourceComponent] of sourceByName) {
    const targetComponent = targetByName.get(name);

    if (!targetComponent) {
      changes.push({
        kind: "component-removed",
        classification: "breaking",
        component: name,
        message: `Component \"${name}\" was removed.`,
        from: summarizeComponent(sourceComponent),
      });
      continue;
    }

    if ((sourceComponent.display_name ?? "") !== (targetComponent.display_name ?? "")) {
      changes.push({
        kind: "component-display-name-updated",
        classification: "safe",
        component: name,
        from: sourceComponent.display_name ?? "",
        to: targetComponent.display_name ?? "",
        message: `Component \"${name}\" display name changed.`,
      });
    }

    changes.push(...compareFields(name, sourceComponent.schema, targetComponent.schema));
  }

  for (const [name, targetComponent] of targetByName) {
    if (sourceByName.has(name)) {
      continue;
    }

    changes.push({
      kind: "component-added",
      classification: "safe",
      component: name,
      to: summarizeComponent(targetComponent),
      message: `Component \"${name}\" was added.`,
    });
  }

  return {
    changes,
    counts: countDiffChanges(changes),
  };
}

function compareFields(
  componentName: string,
  sourceSchema: Record<string, FieldDefinition>,
  targetSchema: Record<string, FieldDefinition>,
): SchemaDiffChange[] {
  const changes: SchemaDiffChange[] = [];

  const sourceFieldNames = new Set(Object.keys(sourceSchema));
  const targetFieldNames = new Set(Object.keys(targetSchema));

  const removedFields = [...sourceFieldNames].filter((name) => !targetFieldNames.has(name));
  const addedFields = [...targetFieldNames].filter((name) => !sourceFieldNames.has(name));

  const renamePairs = detectRenamedFields(sourceSchema, targetSchema, removedFields, addedFields);
  const consumedRemoved = new Set(renamePairs.map((pair) => pair.from));
  const consumedAdded = new Set(renamePairs.map((pair) => pair.to));

  for (const pair of renamePairs) {
    changes.push({
      kind: "field-renamed",
      classification: "probably-breaking",
      component: componentName,
      field: pair.to,
      from: pair.from,
      to: pair.to,
      message: `Field \"${componentName}.${pair.from}\" was renamed to \"${pair.to}\" (heuristic).`,
    });
  }

  for (const fieldName of removedFields) {
    if (consumedRemoved.has(fieldName)) {
      continue;
    }

    changes.push({
      kind: "field-removed",
      classification: "breaking",
      component: componentName,
      field: fieldName,
      from: sourceSchema[fieldName],
      message: `Field \"${componentName}.${fieldName}\" was removed.`,
    });
  }

  for (const fieldName of addedFields) {
    if (consumedAdded.has(fieldName)) {
      continue;
    }

    changes.push({
      kind: "field-added",
      classification: "safe",
      component: componentName,
      field: fieldName,
      to: targetSchema[fieldName],
      message: `Field \"${componentName}.${fieldName}\" was added.`,
    });
  }

  for (const fieldName of sourceFieldNames) {
    if (!targetFieldNames.has(fieldName)) {
      continue;
    }

    const sourceField = sourceSchema[fieldName];
    const targetField = targetSchema[fieldName];

    changes.push(...classifyFieldEvolution(componentName, fieldName, sourceField, targetField));
  }

  return changes;
}

function detectRenamedFields(
  sourceSchema: Record<string, FieldDefinition>,
  targetSchema: Record<string, FieldDefinition>,
  removedFields: string[],
  addedFields: string[],
): Array<{ from: string; to: string }> {
  const pairs: Array<{ from: string; to: string }> = [];
  const usedTargets = new Set<string>();

  for (const removed of removedFields) {
    const sourceField = sourceSchema[removed];

    for (const added of addedFields) {
      if (usedTargets.has(added)) {
        continue;
      }

      const targetField = targetSchema[added];

      if (sourceField.type !== targetField.type) {
        continue;
      }

      if (sourceField.pos !== targetField.pos) {
        continue;
      }

      pairs.push({ from: removed, to: added });
      usedTargets.add(added);
      break;
    }
  }

  return pairs;
}

function summarizeComponent(
  component: Component,
): Pick<Component, "name" | "display_name" | "is_root" | "is_nestable"> {
  return {
    name: component.name,
    display_name: component.display_name,
    is_root: component.is_root,
    is_nestable: component.is_nestable,
  };
}

function countDiffChanges(changes: SchemaDiffChange[]): Record<DiffClassification, number> {
  const counts: Record<DiffClassification, number> = {
    breaking: 0,
    "probably-breaking": 0,
    warning: 0,
    safe: 0,
  };

  for (const change of changes) {
    counts[change.classification] += 1;
  }

  return counts;
}
