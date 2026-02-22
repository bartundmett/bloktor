# Extensions (Plugins and Rules)

> Before writing a custom rule, check the [Rule Reference](./rules.md) — Bloktor ships 39 built-in rules that cover most common schema, naming, config, and drift checks.

Bloktor extensibility follows three building blocks:

- `rule`: one check (optional fixer)
- `plugin`: package containing one or more rules (and optional preset configs)
- `shareable config`: package exporting reusable config arrays/objects

## Scaffold a plugin package

```bash
npx bloktor create-plugin --name bloktor-plugin-acme
```

Optional flags:

- `--namespace <name>`
- `--rule-name <name>`
- `--out-dir <path>`
- `--force`

Generated structure:

- `index.ts` plugin entry (`meta`, `rules`, `configs`)
- `rules/example-rule.ts` starter rule
- `tests/example-rule.test.ts` starter test with `RuleTester`
- `package.json`, `tsconfig.json`, `README.md`

## Use plugin in config

```js
import { defineConfig } from "bloktor";
import acme from "bloktor-plugin-acme";

export default defineConfig({
  plugins: {
    acme
  },
  rules: {
    "acme/example-rule": "warn"
  }
});
```

## Write a custom rule

```ts
import type { BloktorRuleDefinition } from "bloktor";

const rule: BloktorRuleDefinition = {
  meta: {
    description: "Require SEO component",
    category: "schema",
    defaultSeverity: "warn",
    schema: [
      {
        type: "object",
        properties: {
          componentName: { type: "string", default: "seo" }
        },
        additionalProperties: false
      }
    ]
  },
  requires: ["components"],
  async check({ components, options }) {
    const componentName =
      typeof options.componentName === "string" ? options.componentName : "seo";

    if (components.some((component) => component.name === componentName)) {
      return [];
    }

    return [
      {
        ruleId: "acme/require-seo-component",
        severity: "warn",
        message: `Missing component "${componentName}".`,
        target: { type: "space" }
      }
    ];
  }
};

export default rule;
```

## Rule context and data requirements

`requires` controls what data Bloktor fetches before running `check()`:

- `components`
- `componentGroups`
- `datasources`
- `spaceRoles`
- `workflows`
- `presets`
- `stories`

Available rule context includes:

- `space`
- fetched resources listed above
- `options` (validated rule options)
- `settings` (global config settings)
- `compareWith` (cross-space references)
- `api` (Storyblok API client)

## Fixable rules

Rules can declare `meta.fixable`:

- `"safe"`: automatic, low risk
- `"confirm"`: requires explicit confirmation
- `"migration"`: produces migration script output

Implement `fix(finding, context)` to return:

- `applied`
- `description`
- `operations` (API operations, if applicable)
- optional `migrationScript`

Users run fixes with:

```bash
npx bloktor fix               # dry-run
npx bloktor fix --apply --yes
```

When using `--apply`, fix operations are executed in order and are not transactional. If one operation fails, previously applied operations are not rolled back. Before the first live write, Bloktor writes a pre-fix snapshot to `.bloktor/snapshots/pre-fix-space-<id>-<timestamp>.json`.

### Custom fix operations (plugin handlers)

Plugins can define `fixOperationHandlers` and return `custom` operations from rule fixers:

```ts
import type { BloktorPlugin } from "bloktor";

const plugin: BloktorPlugin = {
  meta: { name: "bloktor-plugin-acme", version: "1.0.0" },
  rules: {
    "rewrite-seo": {
      meta: {
        description: "Example custom operation",
        category: "schema",
        defaultSeverity: "warn",
        fixable: "safe"
      },
      requires: ["components"],
      async check() {
        return [];
      },
      async fix() {
        return {
          applied: false,
          description: "Run custom rewrite",
          operations: [
            {
              type: "custom",
              handler: "acme/rewrite-seo",
              payload: { mode: "safe" }
            }
          ]
        };
      }
    }
  },
  fixOperationHandlers: {
    "rewrite-seo": async ({ api, space, operation }) => {
      // apply plugin-specific write logic
      void api;
      void space;
      void operation;
    }
  }
};

export default plugin;
```

Handler IDs are resolved by `<namespace>/<name>` and unique short names. If no handler matches, Bloktor skips the fix item with an explicit error reason.

### Custom check reporters

Plugins can register custom reporters under `plugin.reporters` and use them via `bloktor check --format`:

```ts
const plugin = {
  meta: { name: "bloktor-plugin-acme", version: "1.0.0" },
  rules: {},
  reporters: {
    summary: ({ space, counts }) =>
      `Space ${space.name} (${space.id}) => ${counts.error}E/${counts.warn}W/${counts.info}I`
  }
};
```

```bash
npx bloktor check --format acme/summary
```

Built-in reporters (`terminal`, `json`, `markdown`, `sarif`) remain unchanged.

## Test rules

Use `RuleTester` from `bloktor/testing`:

```ts
import { describe } from "vitest";
import { RuleTester } from "bloktor/testing";
import rule from "../rules/example-rule.js";

const tester = new RuleTester(rule, "acme/example-rule");

describe("acme/example-rule", () => {
  tester.valid([{ name: "passes", components: [{ name: "seo" }] }]);
  tester.invalid([
    {
      name: "fails",
      components: [{ name: "page" }],
      expectedFindings: [{ message: /Missing component "seo"/ }]
    }
  ]);
});
```

## Scaffold single local rules

For quick local rule authoring without creating a full plugin package:

```bash
npx bloktor create-rule --name local/require-seo-fields --category schema
```

## Scaffold shareable config packages

```bash
npx bloktor create-config --name bloktor-config-acme --preset recommended
```

Use it:

```js
import { defineConfig } from "bloktor";
import acmeConfig from "bloktor-config-acme";

export default defineConfig({
  extends: [acmeConfig]
});
```

## Packaging recommendations

- plugin package names: `bloktor-plugin-<name>` or `@scope/bloktor-plugin-<name>`
- config package names: `bloktor-config-<name>` or `@scope/bloktor-config-<name>`
- publish with `npm publish --dry-run` before real release

For internal background, see the maintainer references in the [docs index](./README.md).
