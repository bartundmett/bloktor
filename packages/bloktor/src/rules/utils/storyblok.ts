import type { Component, FieldDefinition } from "../../core/types.js";

export interface ComponentGraph {
  nodes: Set<string>;
  edges: Map<string, Set<string>>;
}

export function collectReferencedComponents(components: Component[]): Set<string> {
  const componentNames = new Set(components.map((component) => component.name));
  const referenced = new Set<string>();

  for (const component of components) {
    for (const field of Object.values(component.schema)) {
      for (const ref of getBloksReferences(field)) {
        if (componentNames.has(ref)) {
          referenced.add(ref);
        }
      }
    }
  }

  return referenced;
}

export function buildComponentGraph(components: Component[]): ComponentGraph {
  const nodes = new Set(components.map((component) => component.name));
  const edges = new Map<string, Set<string>>();

  for (const component of components) {
    const outgoing = new Set<string>();

    for (const field of Object.values(component.schema)) {
      for (const ref of getBloksReferences(field)) {
        if (nodes.has(ref)) {
          outgoing.add(ref);
        }
      }
    }

    edges.set(component.name, outgoing);
  }

  return { nodes, edges };
}

export function getBloksReferences(field: FieldDefinition): string[] {
  if (field.type !== "bloks") {
    return [];
  }

  return toStringArray(field.component_whitelist);
}

export function hasBloksWhitelist(field: FieldDefinition): boolean {
  if (field.type !== "bloks") {
    return true;
  }

  return (
    toStringArray(field.component_whitelist).length > 0 ||
    toStringArray(field.component_group_whitelist).length > 0
  );
}

export function findCycles(graph: ComponentGraph): string[][] {
  const visited = new Set<string>();
  const stack: string[] = [];
  const cycles = new Map<string, string[]>();

  function dfs(node: string): void {
    visited.add(node);
    stack.push(node);

    for (const next of graph.edges.get(node) ?? []) {
      const stackIndex = stack.indexOf(next);

      if (stackIndex >= 0) {
        const cyclePath = [...stack.slice(stackIndex), next];
        const key = canonicalCycleKey(cyclePath);
        if (!cycles.has(key)) {
          cycles.set(key, cyclePath);
        }
        continue;
      }

      if (!visited.has(next)) {
        dfs(next);
      }
    }

    stack.pop();
  }

  for (const node of graph.nodes) {
    if (!visited.has(node)) {
      dfs(node);
    }
  }

  return [...cycles.values()];
}

export function computeDeepestNestingDepth(graph: ComponentGraph, roots: string[]): number {
  const startNodes = roots.length > 0 ? roots : [...graph.nodes];
  let deepest = 0;

  function walk(node: string, depth: number, path: Set<string>): void {
    deepest = Math.max(deepest, depth);

    for (const next of graph.edges.get(node) ?? []) {
      if (path.has(next)) {
        continue;
      }

      const nextPath = new Set(path);
      nextPath.add(next);
      walk(next, depth + 1, nextPath);
    }
  }

  for (const root of startNodes) {
    walk(root, 0, new Set([root]));
  }

  return deepest;
}

export function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((item): item is string => typeof item === "string" && item.length > 0);
}

function canonicalCycleKey(cyclePath: string[]): string {
  if (cyclePath.length <= 1) {
    return cyclePath.join("->");
  }

  const openPath = cyclePath.slice(0, -1);
  let best = openPath;

  for (let index = 1; index < openPath.length; index += 1) {
    const rotated = [...openPath.slice(index), ...openPath.slice(0, index)];
    if (rotated.join("|") < best.join("|")) {
      best = rotated;
    }
  }

  return [...best, best[0]].join("->");
}
