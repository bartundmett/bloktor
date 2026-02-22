export type RuleCategory = "schema" | "hierarchy" | "naming" | "config" | "best-practice" | "drift";

export type RuleLevel = "off" | "warn" | "error" | 0 | 1 | 2;
export type FindingSeverity = "error" | "warn" | "info";
export type FixKind = "safe" | "confirm" | "migration";
export type FailPolicy = "none" | "error" | "warning";
export type BuiltInReporterFormat = "terminal" | "json" | "markdown" | "sarif";
export type ReporterFormat = BuiltInReporterFormat | (string & {});

export type JSONSchema = Record<string, unknown>;

export interface ReporterRuleSummary {
  id: string;
  level: RuleLevel;
  source: "built-in" | "plugin";
  pluginName?: string;
  pluginNamespace?: string;
  description: string;
}

export interface BloktorReporterContext {
  configPath: string | null;
  space: SpaceData;
  findings: Finding[];
  counts: Record<FindingSeverity, number>;
  activeRules: ReporterRuleSummary[];
}

export type BloktorReporter = (context: BloktorReporterContext) => string | Promise<string>;

export interface FixOperationHandlerContext {
  api: BloktorApiClient;
  space: SpaceData;
  operation: CustomFixOperation;
}

export type FixOperationHandler = (context: FixOperationHandlerContext) => Promise<void>;

export interface BloktorPlugin {
  meta: {
    name: string;
    version: string;
  };
  rules: Record<string, BloktorRuleDefinition>;
  configs?: Record<string, BloktorConfigInput>;
  reporters?: Record<string, BloktorReporter>;
  fixOperationHandlers?: Record<string, FixOperationHandler>;
}

export type DataRequirement =
  | "components"
  | "componentGroups"
  | "datasources"
  | "spaceRoles"
  | "workflows"
  | "presets"
  | "spaces"
  | "stories";

export interface BloktorRuleDefinition {
  meta: {
    description: string;
    category: RuleCategory;
    defaultSeverity: "error" | "warn";
    fixable?: FixKind;
    docs?: {
      description: string;
      url?: string;
    };
    schema?: JSONSchema[];
  };
  requires: DataRequirement[];
  check(context: RuleContext): Promise<Finding[]>;
  fix?(finding: Finding, context: FixContext): Promise<FixResult>;
}

export interface RuleContext {
  space: SpaceData;
  components: Component[];
  componentGroups: ComponentGroup[];
  datasources?: Datasource[];
  spaceRoles?: SpaceRole[];
  workflows?: Workflow[];
  presets?: Preset[];
  stories?: StorySummary[];

  options: Record<string, unknown>;
  api: BloktorApiClient;
  settings: Record<string, unknown>;
  compareWith: Record<string, SpaceReference>;
}

export interface Finding {
  ruleId: string;
  severity: FindingSeverity;
  message: string;
  target: FindingTarget;
  suggestion?: string;
  docs?: string;
  impact?: {
    storiesUsing: number;
  };
}

export type FindingTarget =
  | { type: "space" }
  | { type: "component"; component: string }
  | { type: "field"; component: string; field: string }
  | { type: "group"; group: string }
  | { type: "datasource"; datasource: string };

export interface FixContext {
  api: BloktorApiClient;
  space: SpaceData;
  dryRun: boolean;
  confirm(message: string): Promise<boolean>;
}

export interface FixResult {
  applied: boolean;
  description: string;
  operations: FixOperation[];
  migrationScript?: {
    filename: string;
    content: string;
  };
}

export type BuiltInFixOperation =
  | {
      type: "add-field";
      component: string;
      field: string;
      fieldConfig: Partial<FieldDefinition>;
    }
  | { type: "remove-field"; component: string; field: string }
  | {
      type: "update-field";
      component: string;
      field: string;
      changes: Partial<FieldDefinition>;
    }
  | {
      type: "update-component";
      component: string;
      changes: Partial<Component>;
    }
  | { type: "delete-component"; component: string }
  | { type: "create-group"; name: string }
  | { type: "delete-group"; group: string }
  | { type: "assign-group"; component: string; group: string }
  | {
      type: "update-datasource";
      datasource: string;
      changes: Record<string, unknown>;
    };

export interface CustomFixOperation {
  type: "custom";
  handler: string;
  payload?: Record<string, unknown>;
}

export type FixOperation = BuiltInFixOperation | CustomFixOperation;

export interface SpaceData {
  id: number;
  name: string;
  region: string;
  domain?: string;
  environments?: SpaceEnvironment[];
  languages: Language[];
  defaultLanguage: string;
  hasMultiLanguage: boolean;
  plan: string;
}

export interface SpaceEnvironment {
  name: string;
  location: string;
}

export interface Language {
  code: string;
  name?: string;
  fallback?: string;
}

export interface Component {
  id: number;
  name: string;
  display_name: string;
  schema: Record<string, FieldDefinition>;
  is_root: boolean;
  is_nestable: boolean;
  component_group_uuid: string | null;
  component_group_name: string | null;
  preset_ids: number[];
  created_at: string;
  updated_at: string;
}

export interface FieldDefinition {
  type: string;
  pos: number;
  required?: boolean;
  translatable?: boolean;
  description?: string;
  display_name?: string;
  default_value?: unknown;
  component_whitelist?: string[];
  component_group_whitelist?: string[];
  restrict_type?: string;
  restrict_components?: boolean;
  maximum?: number;
  minimum?: number;
  max_length?: number;
  filetypes?: string[];
  custom_toolbar?: boolean;
  toolbar?: string[];
}

export interface ComponentGroup {
  id?: number;
  uuid: string;
  name: string;
  parent_id?: number | null;
  parent_uuid?: string | null;
}

export interface Datasource {
  id: number;
  name: string;
  slug: string;
  dimensions?: string[];
  entries?: DatasourceEntry[];
}

export interface DatasourceEntry {
  id: number;
  name: string;
  value: string;
  dimension_value?: string;
}

export interface Workflow {
  id: number;
  name: string;
  content_types?: string[];
}

export interface SpaceRole {
  id: number;
  name: string;
  permissions: Record<string, unknown>;
}

export interface Preset {
  id: number;
  name: string;
  component_id: number;
}

export interface StorySummary {
  id: number;
  name: string;
  slug: string;
  content_type?: string;
}

export interface SpaceReference {
  space: number;
  region?: string;
}

export type RuleSetting = RuleLevel | [RuleLevel, ...unknown[]];

export interface BloktorConfig {
  space?: number;
  region?: string;
  token?: string;
  extends?: BloktorConfigInput[];
  plugins?: Record<string, BloktorPlugin>;
  rules?: Record<string, RuleSetting>;
  settings?: Record<string, unknown>;
  ignore?: string[];
  compareWith?: Record<string, SpaceReference>;
}

export type BloktorConfigInput = BloktorConfig | BloktorConfig[];

export interface ResolvedBloktorConfig {
  space?: number;
  region: string;
  token?: string;
  plugins: Record<string, BloktorPlugin>;
  rules: Record<string, RuleSetting>;
  settings: Record<string, unknown>;
  ignore: string[];
  compareWith: Record<string, SpaceReference>;
}

export interface LoadedConfig {
  path: string | null;
  config: ResolvedBloktorConfig;
}

export interface RuleCatalogEntry {
  id: string;
  definition: BloktorRuleDefinition;
  source: "built-in" | "plugin";
  pluginNamespace?: string;
  pluginName?: string;
}

export interface ResolvedRule {
  id: string;
  definition: BloktorRuleDefinition;
  severity: Exclude<FindingSeverity, "info"> | null;
  level: RuleLevel;
  options: unknown[];
  source: "built-in" | "plugin";
  pluginNamespace?: string;
  pluginName?: string;
}

export interface EngineDataSnapshot {
  space: SpaceData;
  components: Component[];
  componentGroups: ComponentGroup[];
  datasources?: Datasource[];
  spaceRoles?: SpaceRole[];
  workflows?: Workflow[];
  presets?: Preset[];
  stories?: StorySummary[];
}

export interface EngineRunInput {
  config: ResolvedBloktorConfig;
  spaceId: number;
  region: string;
  apiClient: BloktorApiClient;
  includeDataSnapshot?: boolean;
}

export interface CheckRunResult {
  space: SpaceData;
  findings: Finding[];
  counts: Record<FindingSeverity, number>;
  activeRules: ResolvedRule[];
  data?: EngineDataSnapshot;
}

export interface RunCheckOptions {
  cwd?: string;
  configPath?: string;
  spaceId?: number;
  region?: string;
  token?: string;
  ruleOverrides?: Record<string, RuleSetting>;
  apiClient?: BloktorApiClient;
  includeDataSnapshot?: boolean;
}

export type HealthScoreLabel = "Excellent" | "Good" | "Needs work" | "Critical";

export interface HealthScore {
  score: number;
  label: HealthScoreLabel;
}

export interface DiagnoseSummary {
  errors: number;
  warnings: number;
  info: number;
  total: number;
  activeRules: number;
}

export interface DiagnoseResult {
  outputSchema: string;
  outputSchemaVersion: string;
  failOn: FailPolicy;
  exitCode: number;
  score: HealthScore;
  summary: DiagnoseSummary;
  findings: Finding[];
  counts: Record<FindingSeverity, number>;
  activeRuleIds: string[];
  space: SpaceData;
  components: Component[];
  componentGroups: ComponentGroup[];
  datasources?: Datasource[];
  spaceRoles?: SpaceRole[];
  workflows?: Workflow[];
  presets?: Preset[];
  stories?: StorySummary[];
  baselineCache: {
    path: string;
    exists: boolean;
  };
  configPath: string | null;
}

export interface ListRulesOptions {
  cwd?: string;
  configPath?: string;
}

export interface RunFixOptions extends RunCheckOptions {
  dryRun?: boolean;
  yes?: boolean;
  migrationsDir?: string;
}

export interface FixPlanItem {
  finding: Finding;
  fixKind: FixKind;
  result: FixResult;
  status: "planned" | "applied" | "skipped";
  reason?: string;
}

export interface PreFixSnapshotMeta {
  path: string;
  generatedAt: string;
  componentCount: number;
}

export interface RunFixResult {
  configPath: string | null;
  space: SpaceData;
  dryRun: boolean;
  preFixSnapshot: PreFixSnapshotMeta | null;
  planned: FixPlanItem[];
  skipped: FixPlanItem[];
  appliedCount: number;
  plannedCount: number;
  skippedCount: number;
  migrationFiles: string[];
  totalFindings: number;
  fixableFindings: number;
}

export type DiffClassification = "breaking" | "probably-breaking" | "warning" | "safe";

export interface SchemaDiffChange {
  kind:
    | "component-added"
    | "component-removed"
    | "field-added"
    | "field-removed"
    | "field-type-changed"
    | "field-renamed"
    | "field-required-added"
    | "field-whitelist-restricted"
    | "field-description-updated"
    | "field-display-name-updated"
    | "field-position-updated"
    | "component-display-name-updated";
  classification: DiffClassification;
  message: string;
  component?: string;
  field?: string;
  from?: unknown;
  to?: unknown;
}

export interface SchemaDiffResult {
  changes: SchemaDiffChange[];
  counts: Record<DiffClassification, number>;
}

export interface RunDiffOptions {
  cwd?: string;
  configPath?: string;
  spaceId?: number;
  region?: string;
  token?: string;
  source?: string;
  cachePath?: string;
  writeCache?: boolean;
  apiClient?: BloktorApiClient;
}

export interface RunDiffResult extends SchemaDiffResult {
  outputSchema: string;
  outputSchemaVersion: string;
  configPath: string | null;
  source: {
    kind: "space" | "file";
    label: string;
    spaceId?: number;
  };
  target: {
    spaceId: number;
    name: string;
    region: string;
  };
  cache?: {
    path: string;
    usedAsSource: boolean;
    written: boolean;
  };
}

export interface RunSnapshotOptions {
  cwd?: string;
  configPath?: string;
  spaceId?: number;
  region?: string;
  token?: string;
  outPath?: string;
  apiClient?: BloktorApiClient;
}

export interface RunSnapshotResult {
  outputSchema: string;
  outputSchemaVersion: string;
  configPath: string | null;
  snapshotPath: string;
  generatedAt: string;
  space: {
    id: number;
    name: string;
    region: string;
  };
  componentCount: number;
}

export interface RunSnapshotListOptions {
  cwd?: string;
  dirPath?: string;
}

export interface SnapshotListItem {
  name: string;
  path: string;
  generatedAt?: string;
  space?: {
    id: number;
    name: string;
    region: string;
  };
  componentCount: number;
}

export interface SnapshotListWarning {
  name: string;
  path: string;
  error: string;
}

export interface RunSnapshotListResult {
  outputSchema: string;
  outputSchemaVersion: string;
  directory: string;
  snapshots: SnapshotListItem[];
  warnings: SnapshotListWarning[];
}

export interface RunSnapshotInspectOptions {
  cwd?: string;
  filePath: string;
}

export interface RunSnapshotInspectResult {
  outputSchema: string;
  outputSchemaVersion: string;
  path: string;
  generatedAt?: string;
  space?: {
    id: number;
    name: string;
    region: string;
  };
  componentCount: number;
  components: Array<{
    name: string;
    fieldCount: number;
    isRoot: boolean;
    isNestable: boolean;
  }>;
}

export interface BloktorApiClient {
  getSpace(spaceId: number): Promise<SpaceData>;
  getComponents(spaceId: number): Promise<Component[]>;
  getComponentGroups(spaceId: number): Promise<ComponentGroup[]>;
  getDatasources(spaceId: number): Promise<Datasource[]>;
  getSpaceRoles(spaceId: number): Promise<SpaceRole[]>;
  getWorkflows(spaceId: number): Promise<Workflow[]>;
  getPresets(spaceId: number): Promise<Preset[]>;
  getStories(spaceId: number): Promise<StorySummary[]>;
  applyFixOperations?(spaceId: number, operations: FixOperation[]): Promise<void>;
}
