export {
  defineConfig,
  loadConfig,
  mergeConfigs,
  normalizeConfig,
  parseInlineRuleOverride,
} from "./core/config.js";
export { redactSecrets, sanitizeErrorMessage } from "./core/redact.js";
export {
  CHECK_REPORT_OUTPUT_SCHEMA,
  DIAGNOSE_REPORT_OUTPUT_SCHEMA,
  DIFF_REPORT_OUTPUT_SCHEMA,
  OUTPUT_SCHEMA_VERSION,
  SNAPSHOT_INSPECT_OUTPUT_SCHEMA,
  SNAPSHOT_LIST_OUTPUT_SCHEMA,
  SNAPSHOT_WRITE_OUTPUT_SCHEMA,
} from "./core/contracts.js";
export { buildRuleCatalog, resolveActiveRules, runEngine } from "./core/engine.js";
export {
  listRules,
  runCheck,
  runDiff,
  runFix,
  runSnapshot,
  runSnapshotInspect,
  runSnapshotList,
  writeInitConfig,
} from "./core/runner.js";
export {
  applyFixOperationsWithHandlers,
  createFixOperationHandlerCatalog,
  createFixOperationHandlerCatalogFromPlugins,
} from "./core/fix-operations.js";
export type { FixOperationHandlerCatalog } from "./core/fix-operations.js";
export type { BuiltInPresetName } from "./core/runner.js";
export { compareComponentSchemas } from "./diff/comparator.js";

export { formatJsonReport } from "./reporter/json.js";
export { formatMarkdownReport } from "./reporter/markdown.js";
export { formatSarifReport } from "./reporter/sarif.js";
export { formatTerminalReport } from "./reporter/terminal.js";

export { StoryblokManagementApiClient } from "./api/client.js";
export { calculateHealthScore, diagnose, evaluateFailPolicy } from "./api/diagnose.js";

export { builtInPlugin } from "./rules/index.js";

export type {
  BloktorApiClient,
  BloktorConfig,
  BloktorConfigInput,
  BloktorPlugin,
  BloktorReporter,
  BloktorReporterContext,
  BloktorRuleDefinition,
  BuiltInFixOperation,
  BuiltInReporterFormat,
  CheckRunResult,
  Component,
  ComponentGroup,
  DataRequirement,
  DiagnoseResult,
  DiagnoseSummary,
  Datasource,
  DatasourceEntry,
  DiffClassification,
  EngineDataSnapshot,
  FailPolicy,
  Finding,
  FindingSeverity,
  HealthScore,
  HealthScoreLabel,
  FixPlanItem,
  FixKind,
  FixContext,
  FixOperation,
  FixOperationHandler,
  FixOperationHandlerContext,
  FixResult,
  Language,
  ListRulesOptions,
  LoadedConfig,
  Preset,
  ReporterRuleSummary,
  PreFixSnapshotMeta,
  ReporterFormat,
  ResolvedBloktorConfig,
  ResolvedRule,
  RunDiffOptions,
  RunDiffResult,
  RunSnapshotOptions,
  RunSnapshotResult,
  RunSnapshotListOptions,
  RunSnapshotListResult,
  RunSnapshotInspectOptions,
  RunSnapshotInspectResult,
  SnapshotListItem,
  RunFixOptions,
  RunFixResult,
  RuleCategory,
  RuleCatalogEntry,
  RuleContext,
  RuleLevel,
  RuleSetting,
  SchemaDiffChange,
  SchemaDiffResult,
  RunCheckOptions,
  SpaceData,
  SpaceEnvironment,
  SpaceRole,
  SpaceReference,
  StorySummary,
  Workflow,
} from "./core/types.js";
