import { expect, it } from "vitest";

import type {
  BloktorApiClient,
  BloktorRuleDefinition,
  Component,
  ComponentGroup,
  Datasource,
  Finding,
  FixResult,
  Preset,
  RuleContext,
  SpaceData,
  StorySummary,
  Workflow,
} from "../core/types.js";

interface BaseCase {
  name: string;
  space?: Partial<SpaceData>;
  components?: Array<Partial<Component>>;
  componentGroups?: ComponentGroup[];
  datasources?: Datasource[];
  workflows?: Workflow[];
  presets?: Preset[];
  stories?: StorySummary[];
  options?: Record<string, unknown>;
  settings?: Record<string, unknown>;
  compareWith?: RuleContext["compareWith"];
}

interface InvalidCase extends BaseCase {
  expectedFindings: Array<{
    message?: RegExp | string;
    ruleId?: string;
    severity?: Finding["severity"];
  }>;
}

interface FixableCase extends BaseCase {
  findingIndex: number;
  expectedFix: Partial<FixResult>;
}

export class RuleTester {
  private readonly ruleId: string;

  constructor(
    private readonly rule: BloktorRuleDefinition,
    explicitRuleId?: string,
  ) {
    this.ruleId = explicitRuleId ?? "test/rule";
  }

  valid(cases: BaseCase[]): void {
    for (const testCase of cases) {
      it(testCase.name, async () => {
        const findings = await this.runCheck(testCase);
        expect(findings).toHaveLength(0);
      });
    }
  }

  invalid(cases: InvalidCase[]): void {
    for (const testCase of cases) {
      it(testCase.name, async () => {
        const findings = await this.runCheck(testCase);

        expect(findings.length).toBeGreaterThan(0);

        for (const expected of testCase.expectedFindings) {
          expect(
            findings.some((finding) => {
              if (expected.ruleId && finding.ruleId !== expected.ruleId) {
                return false;
              }

              if (expected.severity && finding.severity !== expected.severity) {
                return false;
              }

              if (!expected.message) {
                return true;
              }

              if (expected.message instanceof RegExp) {
                return expected.message.test(finding.message);
              }

              return finding.message.includes(expected.message);
            }),
          ).toBe(true);
        }
      });
    }
  }

  fixable(cases: FixableCase[]): void {
    for (const testCase of cases) {
      it(testCase.name, async () => {
        if (!this.rule.fix) {
          throw new Error(`Rule ${this.ruleId} is not fixable.`);
        }

        const findings = await this.runCheck(testCase);
        const finding = findings[testCase.findingIndex];

        expect(finding).toBeDefined();

        const context = this.createContext(testCase);

        const fix = await this.rule.fix(finding, {
          api: context.api,
          space: context.space,
          dryRun: true,
          confirm: async () => true,
        });

        expect(fix).toMatchObject(testCase.expectedFix);
      });
    }
  }

  private async runCheck(testCase: BaseCase): Promise<Finding[]> {
    const context = this.createContext(testCase);

    const findings = await this.rule.check(context);

    return findings.map((finding) => ({
      ...finding,
      ruleId: finding.ruleId || this.ruleId,
    }));
  }

  private createContext(testCase: BaseCase): RuleContext {
    return {
      space: normalizeSpace(testCase.space),
      components: normalizeComponents(testCase.components),
      componentGroups: testCase.componentGroups ?? [],
      datasources: testCase.datasources,
      workflows: testCase.workflows,
      presets: testCase.presets,
      stories: testCase.stories,
      options: testCase.options ?? {},
      api: createNoopApi(),
      settings: testCase.settings ?? {},
      compareWith: testCase.compareWith ?? {},
    };
  }
}

function normalizeSpace(space: Partial<SpaceData> | undefined): SpaceData {
  return {
    id: space?.id ?? 1,
    name: space?.name ?? "Test Space",
    region: space?.region ?? "eu",
    languages: space?.languages ?? [{ code: "default" }],
    defaultLanguage: space?.defaultLanguage ?? "default",
    hasMultiLanguage: space?.hasMultiLanguage ?? false,
    plan: space?.plan ?? "enterprise",
  };
}

function normalizeComponents(components: Array<Partial<Component>> | undefined): Component[] {
  return (components ?? []).map((component, index) => ({
    id: component.id ?? index + 1,
    name: component.name ?? `component_${index + 1}`,
    display_name: component.display_name ?? "",
    schema: component.schema ?? {},
    is_root: component.is_root ?? false,
    is_nestable: component.is_nestable ?? true,
    component_group_uuid: component.component_group_uuid ?? null,
    component_group_name: component.component_group_name ?? null,
    preset_ids: component.preset_ids ?? [],
    created_at: component.created_at ?? "",
    updated_at: component.updated_at ?? "",
  }));
}

function createNoopApi(): BloktorApiClient {
  return {
    async getSpace() {
      return normalizeSpace(undefined);
    },
    async getComponents() {
      return [];
    },
    async getComponentGroups() {
      return [];
    },
    async getDatasources() {
      return [];
    },
    async getSpaceRoles() {
      return [];
    },
    async getWorkflows() {
      return [];
    },
    async getPresets() {
      return [];
    },
    async getStories() {
      return [];
    },
  };
}
