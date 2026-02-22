import { sanitizeErrorMessage } from "./redact.js";
import type {
  BloktorApiClient,
  BloktorPlugin,
  BuiltInFixOperation,
  CustomFixOperation,
  FixOperation,
  FixOperationHandler,
  ResolvedBloktorConfig,
  SpaceData,
} from "./types.js";

export type FixOperationHandlerCatalog = Map<string, FixOperationHandler>;

export function createFixOperationHandlerCatalog(
  config: ResolvedBloktorConfig,
): FixOperationHandlerCatalog {
  return createFixOperationHandlerCatalogFromPlugins(config.plugins);
}

export function createFixOperationHandlerCatalogFromPlugins(
  plugins: Record<string, BloktorPlugin>,
): FixOperationHandlerCatalog {
  const catalog: FixOperationHandlerCatalog = new Map();
  const shortNames = new Map<string, { count: number; handler: FixOperationHandler }>();

  for (const [namespace, plugin] of Object.entries(plugins)) {
    for (const [handlerName, handler] of Object.entries(plugin.fixOperationHandlers ?? {})) {
      const fullName = normalizePluginKey(namespace, handlerName);
      catalog.set(fullName, handler);

      const shortName = handlerName.includes("/") ? handlerName.split("/").at(-1) : handlerName;
      if (!shortName) {
        continue;
      }

      const existing = shortNames.get(shortName);
      if (existing) {
        shortNames.set(shortName, {
          count: existing.count + 1,
          handler: existing.handler,
        });
      } else {
        shortNames.set(shortName, {
          count: 1,
          handler,
        });
      }
    }
  }

  for (const [name, entry] of shortNames) {
    if (entry.count === 1 && !catalog.has(name)) {
      catalog.set(name, entry.handler);
    }
  }

  return catalog;
}

export async function applyFixOperationsWithHandlers(input: {
  apiClient: BloktorApiClient;
  space: SpaceData;
  operations: FixOperation[];
  handlers: FixOperationHandlerCatalog;
}): Promise<void> {
  const pendingBuiltIn: BuiltInFixOperation[] = [];

  const flushBuiltInOperations = async () => {
    if (pendingBuiltIn.length === 0) {
      return;
    }

    if (!input.apiClient.applyFixOperations) {
      throw new Error(
        "API client does not support built-in fix operations. Re-run with --dry-run or provide a write-capable client.",
      );
    }

    await input.apiClient.applyFixOperations(input.space.id, [...pendingBuiltIn]);
    pendingBuiltIn.length = 0;
  };

  for (const operation of input.operations) {
    if (isCustomFixOperation(operation)) {
      await flushBuiltInOperations();
      await runCustomFixOperation({
        apiClient: input.apiClient,
        space: input.space,
        handlers: input.handlers,
        operation,
      });
      continue;
    }

    pendingBuiltIn.push(operation);
  }

  await flushBuiltInOperations();
}

function normalizePluginKey(namespace: string, key: string): string {
  return key.includes("/") ? key : `${namespace}/${key}`;
}

function isCustomFixOperation(operation: FixOperation): operation is CustomFixOperation {
  return operation.type === "custom";
}

async function runCustomFixOperation(input: {
  apiClient: BloktorApiClient;
  space: SpaceData;
  handlers: FixOperationHandlerCatalog;
  operation: CustomFixOperation;
}): Promise<void> {
  const handlerKey = input.operation.handler.trim();
  const handler = input.handlers.get(handlerKey);

  if (!handler) {
    throw new Error(
      `No fix operation handler registered for "${input.operation.handler}". Register it in plugin.fixOperationHandlers.`,
    );
  }

  try {
    await handler({
      api: input.apiClient,
      space: input.space,
      operation: input.operation,
    });
  } catch (error) {
    throw new Error(`Custom fix operation "${handlerKey}" failed: ${sanitizeErrorMessage(error)}`);
  }
}
