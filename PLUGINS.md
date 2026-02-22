# Bloktor – Plugin System

## Kapitel zur Integration in die PRD

---

## Schnellstart mit CLI Scaffold

Nutze den Generator, um ein lauffaehiges Plugin-Template zu erzeugen:

```bash
bloktor create-plugin --name bloktor-plugin-example
```

Optional:
- `--namespace <name>` ueberschreibt den Rule-Namespace
- `--rule-name <name>` setzt den Starter-Rule-Namen
- `--out-dir <path>` setzt den Zielordner

Der Generator erstellt `package.json`, `index.ts`, `rules/`, `tests/` und eine `README.md`.

Fuer Shareable Configs:

```bash
bloktor create-config --name bloktor-config-acme --preset recommended
```

Das erzeugt ein Config-Package, das auf `bloktor-config-recommended` oder `bloktor-config-strict` aufsetzt.

Scaffold-to-publish Kurzablauf:

1. Scaffold erzeugen (`create-plugin` oder `create-config`).
2. Regel-Logik/Rule-Settings anpassen.
3. Lokal validieren (`npm run typecheck`, `npm test`, `npm run build`).
4. Publish-Rehearsal (`npm publish --dry-run --tag next`).
5. Erst danach mit echtem Tag veroeffentlichen (`npm publish --tag latest`).
6. In Consumer-Projekt via `plugins` + `rules` oder `extends` einbinden.

---

## Warum JavaScript Config statt JSON

Die erste Version der PRD definiert `.bloktorrc.json` als Config-Format. Das funktioniert für einfache Rule-Konfigurationen, bricht aber sobald Plugins ins Spiel kommen.

ESLint hat dieses Problem durchlebt. Die alte `.eslintrc`-Welt nutzte String-basierte Plugin-Resolution (`plugins: ["example"]`), was zu massiven Problemen mit Package-Resolution, Peer Dependencies und Konfigurationskaskaden führte. ESLints Flat Config (seit v9) löst das durch eine JavaScript-Datei die Plugins direkt importiert.

Bloktor übernimmt diesen Ansatz von Tag 1. Kein Legacy-Format, keine Migration nötig.

**Config-Format:** `bloktor.config.js` (oder `.mjs`, `.cjs`, `.ts`)

```javascript
// bloktor.config.js
import { defineConfig } from "bloktor";

export default defineConfig({
  space: 12345,
  region: "eu",
  rules: {
    "schema/no-orphan-bloks": "error",
    "schema/no-untyped-bloks": "error",
    "naming/component-convention": ["warn", { convention: "snake_case" }],
  },
});
```

`defineConfig()` ist ein Identity-Helper der TypeScript-Autocomplete ermöglicht. Kein Runtime-Effekt, nur DX.

Für Teams die kein JS wollen, bleibt `.bloktorrc.json` als Fallback. Aber ohne Plugin-Support – nur Built-in Rules und `extends` auf npm Packages.

---

## Die drei Konzepte: Rule, Plugin, Config

ESLint unterscheidet sauber zwischen drei Dingen. Bloktor übernimmt diese Trennung:

### Rule

Eine einzelne Prüflogik. Hat eine `check()`-Funktion, optional einen `fix()`. Wird nie direkt als npm-Package veröffentlicht (sondern immer als Teil eines Plugins oder der Built-ins).

```typescript
// Interne Struktur einer Rule
interface BloktorRuleDefinition {
  meta: {
    description: string;
    category: "schema" | "hierarchy" | "naming" | "config" | "best-practice" | "drift";
    defaultSeverity: "error" | "warn";
    fixable?: "safe" | "confirm" | "migration";
    docs?: {
      description: string;
      url?: string;
    };
    schema?: JSONSchema[];              // JSON Schema für Rule Options (wie ESLint)
  };

  requires: Array<"components" | "componentGroups" | "datasources" |
                   "workflows" | "presets" | "spaces" | "stories">;

  check(context: RuleContext): Promise<Finding[]>;
  fix?(finding: Finding, context: FixContext): Promise<FixResult>;
}
```

### Plugin

Ein npm-Package das Rules und optional vorkonfigurierte Configs exportiert. Genau wie bei ESLint:

```typescript
interface BloktorPlugin {
  meta: {
    name: string;          // z.B. "bloktor-plugin-shopware"
    version: string;       // Semver
  };
  rules: {
    [ruleName: string]: BloktorRuleDefinition;
  };
  configs?: {
    [configName: string]: BloktorConfig;
  };
}
```

Naming Convention für npm: `bloktor-plugin-<name>` oder `@scope/bloktor-plugin-<name>`.

### Config (Shareable Config)

Ein npm-Package das eine fertige Konfiguration exportiert. Enthält keine eigenen Rules, nur Rule-Konfigurationen (ggf. mit Plugin-Referenzen).

```typescript
// Shareable Config ist einfach ein Config-Objekt oder Array
type ShareableConfig = BloktorConfig | BloktorConfig[];
```

Naming Convention für npm: `bloktor-config-<name>` oder `@scope/bloktor-config-<name>`.

---

## Plugin-Struktur im Detail

### Minimales Plugin

```typescript
// bloktor-plugin-example/index.ts
import type { BloktorPlugin } from "bloktor";

const plugin: BloktorPlugin = {
  meta: {
    name: "bloktor-plugin-example",
    version: "1.0.0",
  },

  rules: {
    "my-rule": {
      meta: {
        description: "Checks something specific",
        category: "schema",
        defaultSeverity: "warn",
        schema: [],                    // Keine Options
      },
      requires: ["components"],
      async check({ components }) {
        const findings: Finding[] = [];
        // ... Prüflogik
        return findings;
      },
    },
  },
};

export default plugin;
```

### Plugin mit mehreren Rules und Configs

```typescript
// bloktor-plugin-shopware/index.ts
import type { BloktorPlugin } from "bloktor";

import requireProductFields from "./rules/require-product-fields.js";
import requireCategoryStructure from "./rules/require-category-structure.js";
import noInlineVariants from "./rules/no-inline-variants.js";
import validFilterConfig from "./rules/valid-filter-config.js";

const plugin: BloktorPlugin = {
  meta: {
    name: "bloktor-plugin-shopware",
    version: "2.1.0",
  },

  rules: {
    "require-product-fields": requireProductFields,
    "require-category-structure": requireCategoryStructure,
    "no-inline-variants": noInlineVariants,
    "valid-filter-config": validFilterConfig,
  },

  configs: {},
};

// Configs werden nach der Plugin-Definition zugewiesen,
// damit sie das Plugin selbst referenzieren können (ESLint Pattern)
Object.assign(plugin.configs, {
  recommended: {
    plugins: {
      shopware: plugin,
    },
    rules: {
      "shopware/require-product-fields": "error",
      "shopware/require-category-structure": "warn",
      "shopware/no-inline-variants": "error",
    },
  },

  strict: {
    plugins: {
      shopware: plugin,
    },
    rules: {
      "shopware/require-product-fields": "error",
      "shopware/require-category-structure": "error",
      "shopware/no-inline-variants": "error",
      "shopware/valid-filter-config": "error",
    },
  },
});

export default plugin;
```

### Einzelne Rule innerhalb eines Plugins

```typescript
// bloktor-plugin-shopware/rules/require-product-fields.ts
import type { BloktorRuleDefinition } from "bloktor";

const rule: BloktorRuleDefinition = {
  meta: {
    description: "Product component must have required fields for Shopware mapping",
    category: "schema",
    defaultSeverity: "error",
    fixable: "safe",
    docs: {
      description: "Ensures the product component contains all fields required for Shopware product synchronization",
      url: "https://github.com/synaigy/bloktor-plugin-shopware/blob/main/docs/require-product-fields.md",
    },
    schema: [
      {
        type: "object",
        properties: {
          productComponent: {
            type: "string",
            default: "product",
            description: "Name of the product component",
          },
          requiredFields: {
            type: "array",
            items: { type: "string" },
            default: ["sku", "price", "title", "description", "images"],
            description: "Fields that must exist on the product component",
          },
        },
        additionalProperties: false,
      },
    ],
  },

  requires: ["components"],

  async check({ components, options }) {
    const product = components.find(c => c.name === options.productComponent);
    if (!product) {
      return [{
        ruleId: "shopware/require-product-fields",
        severity: "error",
        message: `Product component "${options.productComponent}" not found`,
        target: { type: "space" },
        suggestion: `Create a component named "${options.productComponent}"`,
      }];
    }

    const fields = Object.keys(product.schema);
    const missing = options.requiredFields.filter(
      (f: string) => !fields.includes(f)
    );

    return missing.map((field: string) => ({
      ruleId: "shopware/require-product-fields",
      severity: "error" as const,
      message: `Product component missing required field "${field}"`,
      target: { type: "field" as const, component: product.name, field },
      suggestion: `Add a field "${field}" to the "${product.name}" component`,
    }));
  },

  async fix(finding, { api, space }) {
    // Safe Fix: Feld mit sinnvollem Default-Typ anlegen
    const fieldName = finding.target.field!;
    const fieldDefaults: Record<string, string> = {
      sku: "text",
      price: "number",
      title: "text",
      description: "richtext",
      images: "asset",
    };
    const fieldType = fieldDefaults[fieldName] || "text";

    return {
      applied: false,           // Noch nicht ausgeführt
      description: `Add ${fieldType} field "${fieldName}" to ${finding.target.component}`,
      operations: [{
        type: "add-field",
        component: finding.target.component!,
        field: fieldName,
        fieldConfig: { type: fieldType, pos: 99 },
      }],
    };
  },
};

export default rule;
```

---

## Config-Datei (`bloktor.config.js`)

### Plugins einbinden

Plugins werden direkt importiert und unter einem Namespace registriert. Kein String-basiertes Lookup, kein Magic Resolution.

```javascript
// bloktor.config.js
import { defineConfig } from "bloktor";
import shopwarePlugin from "bloktor-plugin-shopware";
import i18nPlugin from "bloktor-plugin-i18n";

export default defineConfig({
  space: 12345,
  region: "eu",

  // Plugins registrieren – Key = Namespace für Rules
  plugins: {
    shopware: shopwarePlugin,
    i18n: i18nPlugin,
  },

  // Rules konfigurieren – Namespace/Rule-Name
  rules: {
    // Built-in Rules (kein Namespace nötig)
    "schema/no-orphan-bloks": "error",
    "schema/no-untyped-bloks": "error",
    "naming/component-convention": ["warn", { convention: "snake_case" }],

    // Plugin Rules (Namespace/Rule-Name)
    "shopware/require-product-fields": ["error", {
      productComponent: "product_detail",
      requiredFields: ["sku", "price", "title", "description"],
    }],
    "i18n/require-dimensions": "error",
    "i18n/no-missing-translations": "warn",
  },
});
```

### Plugin Configs nutzen (extends)

Plugins können vorkonfigurierte Configs mitliefern. Diese werden über `extends` eingebunden:

```javascript
// bloktor.config.js
import { defineConfig } from "bloktor";
import shopwarePlugin from "bloktor-plugin-shopware";

export default defineConfig({
  space: 12345,
  region: "eu",

  // Plugin Config als Basis nutzen
  extends: [
    shopwarePlugin.configs.recommended,
  ],

  // Darauf aufbauen / überschreiben
  rules: {
    "shopware/require-product-fields": ["error", {
      requiredFields: ["sku", "price", "title", "description", "images", "manufacturer"],
    }],
  },
});
```

### Shareable Configs nutzen

Shareable Configs sind npm-Packages die Config-Objekte exportieren:

```javascript
// bloktor.config.js
import { defineConfig } from "bloktor";
import recommended from "bloktor-config-recommended";
import synaigyConfig from "@synaigy/bloktor-config";

export default defineConfig({
  space: 12345,
  region: "eu",

  extends: [
    recommended,
    synaigyConfig,
  ],

  // Projekt-spezifische Overrides
  rules: {
    "naming/component-convention": ["error", { convention: "kebab-case" }],
  },
});
```

### Lokale Rules (ohne Plugin-Package)

Für projekt-spezifische Rules die kein eigenes npm-Package brauchen:

```javascript
// bloktor.config.js
import { defineConfig } from "bloktor";
import myCustomRule from "./bloktor-rules/require-seo-fields.js";

export default defineConfig({
  space: 12345,
  region: "eu",

  plugins: {
    local: {
      rules: {
        "require-seo-fields": myCustomRule,
      },
    },
  },

  rules: {
    "local/require-seo-fields": "error",
  },
});
```

Das ist exakt das ESLint-Pattern für lokale Rules. Kein Publishing nötig, kein `--rulesdir`.

---

## Config Resolution & Merge

### Reihenfolge

Configs werden in dieser Reihenfolge aufgelöst und gemerged:

1. `extends` Array (in Reihenfolge, erstes hat niedrigste Priorität)
2. Top-Level Config aus `bloktor.config.js`
3. CLI-Flags (`--rule "schema/no-orphan-bloks=off"`)

Spätere Werte überschreiben frühere. Identisch zu ESLint.

### Merge-Logik

```javascript
// Beispiel: Wie Configs zusammenfließen

// bloktor-config-recommended exportiert:
{
  rules: {
    "schema/no-orphan-bloks": "error",
    "schema/no-untyped-bloks": "error",
    "naming/component-convention": ["warn", { convention: "snake_case" }],
  }
}

// @synaigy/bloktor-config exportiert:
{
  extends: ["bloktor-config-recommended"],   // Erbt von recommended
  rules: {
    "naming/component-convention": ["error", { convention: "kebab-case" }],  // Override
    "config/require-richtext-toolbar": "error",                              // Neu
  }
}

// Projekt bloktor.config.js:
{
  extends: [synaigyConfig],
  rules: {
    "schema/no-orphan-bloks": "warn",        // Override: error → warn
  }
}

// Aufgelöstes Ergebnis:
{
  rules: {
    "schema/no-orphan-bloks": "warn",                                        // Projekt override
    "schema/no-untyped-bloks": "error",                                      // Aus recommended
    "naming/component-convention": ["error", { convention: "kebab-case" }],  // Aus synaigy
    "config/require-richtext-toolbar": "error",                              // Aus synaigy
  }
}
```

### Rule Options Merge

Rule Options werden nicht tief gemerged, sondern komplett ersetzt. Wenn eine Config `["warn", { convention: "snake_case" }]` definiert und eine andere `["error", { convention: "kebab-case" }]`, gewinnt die letztere komplett. Kein Merge der Options-Objekte. Das verhindert unerwartete Kombinationen.

---

## Rule Context & API

### CheckContext (was eine Rule an Daten bekommt)

```typescript
interface RuleContext {
  // Space Data (lazy loaded basierend auf `requires`)
  space: SpaceData;
  components: Component[];
  componentGroups: ComponentGroup[];
  datasources?: Datasource[];
  workflows?: Workflow[];
  presets?: Preset[];

  // Rule Options (aufgelöst und validiert gegen JSON Schema)
  options: Record<string, unknown>;

  // API Client für zusätzliche Abfragen
  api: BloktorApiClient;

  // Reporting
  report(finding: Omit<Finding, "ruleId">): void;

  // Settings (shared across all rules, konfiguriert in bloktor.config.js)
  settings: Record<string, unknown>;
}
```

### SpaceData

```typescript
interface SpaceData {
  id: number;
  name: string;
  region: string;
  languages: Language[];
  defaultLanguage: string;
  hasMultiLanguage: boolean;
  plan: string;
}
```

### Component (was die Management API liefert, typisiert)

```typescript
interface Component {
  id: number;
  name: string;
  display_name: string;
  schema: Record<string, FieldDefinition>;
  is_root: boolean;
  is_nestable: boolean;
  component_group_uuid: string | null;
  component_group_name: string | null;
  preset_ids: number[];
  real_name: string;
  color: string | null;
  icon: string | null;
  created_at: string;
  updated_at: string;
}

interface FieldDefinition {
  type: string;                        // "text" | "richtext" | "bloks" | "asset" | ...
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
  // ... weitere Felder je nach Typ
}
```

### Finding (was eine Rule ausgibt)

```typescript
interface Finding {
  severity: "error" | "warn" | "info";
  message: string;
  target: FindingTarget;
  suggestion?: string;
  docs?: string;
}

type FindingTarget =
  | { type: "space" }
  | { type: "component"; component: string }
  | { type: "field"; component: string; field: string }
  | { type: "group"; group: string }
  | { type: "datasource"; datasource: string };
```

### FixContext (was ein Fix an Werkzeugen bekommt)

```typescript
interface FixContext {
  api: BloktorApiClient;               // Management API Client
  space: SpaceData;                     // Space Metadata
  dryRun: boolean;                      // Ob der Fix ausgeführt oder nur simuliert wird
  confirm(message: string): Promise<boolean>;  // User Confirmation (TUI)
}
```

### FixResult

```typescript
interface FixResult {
  applied: boolean;                     // Wurde der Fix ausgeführt?
  description: string;                  // Was wurde (oder würde) getan
  operations: FixOperation[];           // Einzelne Operationen für Dry-Run-Output

  // Optional: Generiertes Migration-Script (für fixType "migration")
  migrationScript?: {
    filename: string;
    content: string;
  };
}

type FixOperation =
  | { type: "add-field"; component: string; field: string; fieldConfig: Partial<FieldDefinition> }
  | { type: "remove-field"; component: string; field: string }
  | { type: "update-field"; component: string; field: string; changes: Partial<FieldDefinition> }
  | { type: "update-component"; component: string; changes: Partial<Component> }
  | { type: "delete-component"; component: string }
  | { type: "create-group"; name: string }
  | { type: "assign-group"; component: string; group: string }
  | { type: "update-datasource"; datasource: string; changes: Record<string, unknown> };
```

---

## Rule Options Validation

Rule Options nutzen JSON Schema. Das ist der Standard den ESLint nutzt und den die meisten Entwickler kennen. Keine Custom-Lösung, kein Zod, kein eigenes Format.

```typescript
// Rule mit Options
const rule: BloktorRuleDefinition = {
  meta: {
    description: "Limits nesting depth of component hierarchies",
    category: "hierarchy",
    defaultSeverity: "warn",
    schema: [
      {
        type: "object",
        properties: {
          max: {
            type: "number",
            default: 4,
            minimum: 1,
            maximum: 10,
            description: "Maximum allowed nesting depth",
          },
          ignoreComponents: {
            type: "array",
            items: { type: "string" },
            default: [],
            description: "Component names to exclude from depth check",
          },
        },
        additionalProperties: false,
      },
    ],
  },
  // ...
};
```

Validation passiert beim Config-Laden. Wenn Options nicht zum Schema passen, bricht Bloktor mit einer klaren Fehlermeldung ab – nicht zur Laufzeit der Rule.

---

## Data Requirements & Lazy Loading

Jede Rule deklariert über `requires` welche Daten sie braucht:

```typescript
requires: ["components"]                                // Nur Components
requires: ["components", "datasources"]                 // Components + Datasources
requires: ["components", "componentGroups", "stories"]  // Inkl. Stories für Impact
```

Die Engine sammelt alle `requires` aller aktiven Rules, dedupliziert sie und macht die minimale Anzahl an API-Calls. Wenn keine Rule `stories` braucht, werden keine Stories geladen.

Verfügbare Data Requirements:

| Requirement | API Calls | Typische Nutzung |
|-------------|-----------|-----------------|
| `components` | 1 | Fast jede Rule |
| `componentGroups` | 1 | Group-Checks |
| `datasources` | 1 + n (Entries) | Datasource-Validierung |
| `workflows` | 1 | Workflow-Config-Checks |
| `presets` | 1 | Preset-Validierung |
| `spaces` | 1 | Space-Config-Checks |
| `stories` | n (paginiert) | Impact-Analyse, Content-Schema-Drift |

`stories` ist teuer (viele API-Calls bei großen Spaces). Rules die Stories brauchen sollten das in ihrer Doku klar machen.

---

## Shared Settings

Wie ESLint's `settings` – projektweite Konfiguration die alle Rules lesen können:

```javascript
// bloktor.config.js
import { defineConfig } from "bloktor";
import shopwarePlugin from "bloktor-plugin-shopware";

export default defineConfig({
  space: 12345,
  region: "eu",

  plugins: {
    shopware: shopwarePlugin,
  },

  // Settings die alle Rules lesen können
  settings: {
    shopware: {
      productComponent: "product_detail",
      categoryComponent: "category_page",
    },
    i18n: {
      primaryLanguage: "de",
      requiredLanguages: ["de", "en", "fr"],
    },
  },

  rules: {
    "shopware/require-product-fields": "error",
  },
});
```

Rules greifen über `context.settings` darauf zu. Namespace-Konvention (wie bei ESLint): Plugins nutzen ihren eigenen Namespace-Key.

---

## Shareable Config Packages

### Struktur

```
bloktor-config-recommended/
├── package.json
└── index.js
```

```json
// package.json
{
  "name": "bloktor-config-recommended",
  "version": "1.0.0",
  "main": "index.js",
  "type": "module",
  "keywords": ["bloktor", "bloktorconfig"],
  "peerDependencies": {
    "bloktor": ">=1.0.0"
  }
}
```

```javascript
// index.js
export default {
  rules: {
    "schema/no-orphan-bloks": "error",
    "schema/no-untyped-bloks": "error",
    "schema/no-deprecated-fields": "error",
    "schema/max-fields": ["warn", { max: 25 }],
    "hierarchy/no-circular-refs": "error",
    "hierarchy/max-nesting-depth": ["warn", { max: 4 }],
    "naming/component-convention": ["warn", { convention: "snake_case" }],
    "naming/field-convention": ["warn", { convention: "snake_case" }],
    "config/no-open-permissions": "error",
    "best-practice/require-blok-group": "warn",
  },
};
```

### Config mit Plugin-Dependency

Wenn eine Config Plugin-Rules nutzt, muss sie das Plugin als Dependency mitbringen:

```json
// @synaigy/bloktor-config/package.json
{
  "name": "@synaigy/bloktor-config",
  "version": "1.0.0",
  "dependencies": {
    "bloktor-config-recommended": "^1.0.0",
    "bloktor-plugin-shopware": "^2.0.0"
  },
  "peerDependencies": {
    "bloktor": ">=1.0.0"
  }
}
```

```javascript
// @synaigy/bloktor-config/index.js
import recommended from "bloktor-config-recommended";
import shopwarePlugin from "bloktor-plugin-shopware";

export default [
  // Basis
  recommended,

  // Shopware Plugin Config
  shopwarePlugin.configs.recommended,

  // Synaigy Overrides
  {
    rules: {
      "naming/component-convention": ["error", { convention: "kebab-case" }],
      "hierarchy/max-nesting-depth": ["error", { max: 3 }],
      "config/require-preview-url": "error",
      "config/require-richtext-toolbar": "error",
      "best-practice/require-tab-structure": "error",
    },
  },
];
```

Shareable Configs können Objekte oder Arrays exportieren. Arrays werden geflattened (wie ESLint Flat Config). Die Merge-Reihenfolge ist Array-Index.

---

## Plugin Package Structure

### Minimaler Plugin

```
bloktor-plugin-example/
├── package.json
├── index.ts                 # Plugin Entry Point
└── rules/
    └── my-rule.ts
```

### Vollständiger Plugin

```
bloktor-plugin-shopware/
├── package.json
├── index.ts                 # Plugin Entry Point (exportiert meta, rules, configs)
├── rules/
│   ├── require-product-fields.ts
│   ├── require-category-structure.ts
│   ├── no-inline-variants.ts
│   └── valid-filter-config.ts
├── configs/
│   ├── recommended.ts
│   └── strict.ts
├── docs/
│   ├── require-product-fields.md
│   ├── require-category-structure.md
│   ├── no-inline-variants.md
│   └── valid-filter-config.md
└── tests/
    ├── require-product-fields.test.ts
    ├── require-category-structure.test.ts
    └── fixtures/
        ├── shopware-space-valid.json
        └── shopware-space-invalid.json
```

```json
// package.json
{
  "name": "bloktor-plugin-shopware",
  "version": "2.1.0",
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "type": "module",
  "keywords": ["bloktor", "bloktorplugin", "shopware"],
  "peerDependencies": {
    "bloktor": ">=1.0.0"
  },
  "devDependencies": {
    "bloktor": "^1.0.0"
  }
}
```

---

## Rule Testing Utilities

Bloktor exportiert Test-Utilities die es Plugin-Autoren einfach machen Rules zu testen:

```typescript
// tests/require-product-fields.test.ts
import { describe, it } from "vitest";
import { RuleTester } from "bloktor/testing";
import rule from "../rules/require-product-fields.js";

const tester = new RuleTester(rule);

describe("shopware/require-product-fields", () => {
  tester.valid([
    {
      name: "Product component with all required fields",
      components: [
        {
          name: "product",
          schema: {
            sku: { type: "text" },
            price: { type: "number" },
            title: { type: "text" },
            description: { type: "richtext" },
            images: { type: "asset" },
          },
        },
      ],
    },
  ]);

  tester.invalid([
    {
      name: "Product component missing sku field",
      components: [
        {
          name: "product",
          schema: {
            price: { type: "number" },
            title: { type: "text" },
          },
        },
      ],
      expectedFindings: [
        { message: /missing required field "sku"/ },
        { message: /missing required field "description"/ },
        { message: /missing required field "images"/ },
      ],
    },
    {
      name: "No product component at all",
      components: [
        { name: "page", schema: {} },
      ],
      expectedFindings: [
        { message: /Product component "product" not found/ },
      ],
    },
  ]);

  tester.fixable([
    {
      name: "Missing sku field generates add-field operation",
      components: [
        {
          name: "product",
          schema: {
            price: { type: "number" },
            title: { type: "text" },
            description: { type: "richtext" },
            images: { type: "asset" },
          },
        },
      ],
      findingIndex: 0,
      expectedFix: {
        operations: [
          { type: "add-field", component: "product", field: "sku" },
        ],
      },
    },
  ]);
});
```

`RuleTester` übernimmt das Erstellen des Contexts, das Ausführen der Rule, und das Matchen der Findings. Plugin-Autoren schreiben nur Fixtures und Expectations.

---

## CLI Integration

### Plugin Discovery

Bloktor findet Plugins ausschließlich über die Config-Datei. Kein Auto-Discovery, kein Filesystem-Scan, kein Magic. Das ist bewusst – es macht die Konfiguration explizit und reproducible.

```
bloktor check --space 12345
  → Lädt bloktor.config.js
  → Resolved imports (Plugins, Configs)
  → Validiert Rule Options gegen JSON Schemas
  → Sammelt Data Requirements
  → Pullt Space Data
  → Führt Rules aus
  → Gibt Findings aus
```

### bloktor create-rule (Generator)

```
bloktor create-rule

  Rule Name: require-seo-fields
  Category: schema
  Add to plugin? (local / new plugin / existing plugin)

  ✔ Created ./bloktor-rules/require-seo-fields.ts
  ✔ Created ./bloktor-rules/require-seo-fields.test.ts
  ✔ Updated bloktor.config.js (added local rule)
```

### bloktor list-rules

```
bloktor list-rules

  Built-in Rules (32)
  ──────────────────
  schema/no-orphan-bloks           error    fixable (confirm)
  schema/no-untyped-bloks          error    fixable (confirm)
  schema/no-deprecated-fields      error    fixable (migration)
  ...

  Plugin: shopware (4)
  ──────────────────
  shopware/require-product-fields   error    fixable (safe)
  shopware/require-category-struct  warn     -
  shopware/no-inline-variants       error    -
  shopware/valid-filter-config      error    -

  Plugin: local (1)
  ──────────────────
  local/require-seo-fields          error    -
```

---

## Entscheidungen & Rationale

| Entscheidung | Rationale |
|-------------|-----------|
| JavaScript Config statt JSON | Plugin-Imports brauchen `import`. JSON kann das nicht. ESLint hat denselben Weg genommen. |
| Plugins als Direct Imports | Kein String-basiertes Resolution. Kein Peer-Dependency-Hell. Der User kontrolliert exakt welche Version geladen wird. |
| JSON Schema für Rule Options | Industriestandard. ESLint nutzt es. Tools existieren für Validation und Dokumentation. |
| Kein Auto-Discovery | Explizit > Magisch. Wenn ein Plugin in der Config steht, weiß jeder im Team dass es da ist. |
| `requires` Array statt "alles laden" | Management API hat Rate Limits. Lazy Loading basierend auf aktiven Rules spart API-Calls. |
| `meta.fixable` als String statt Boolean | Drei Kategorien (safe/confirm/migration) geben dem User Erwartung was passiert bevor er `fix` aufruft. |
| Configs als Objekte oder Arrays | Flexibel wie ESLint Flat Config. Ein Objekt für einfache Configs, Array für Composition. |
| Shareable Configs tragen eigene Dependencies | Kein Peer-Dependency-Problem. Config installieren = alles da. |

---

## Migration Path

### Phase 1-3: Nur Built-in Rules, `.bloktorrc.json`

In den ersten drei Phasen existieren nur Built-in Rules. `.bloktorrc.json` reicht als Config-Format. Kein Plugin-System nötig.

### Phase 4: `bloktor.config.js` optional

Wenn CI-Integration kommt, wird `bloktor.config.js` als Alternative eingeführt. `.bloktorrc.json` funktioniert weiterhin für reine Built-in-Konfigurationen.

### Phase 5: Plugin API public

Plugin API wird veröffentlicht. `bloktor.config.js` wird zum empfohlenen Format. `.bloktorrc.json` bleibt als Fallback für einfache Setups ohne Plugins.

Kein Breaking Change. `.bloktorrc.json` wird nie entfernt. Wer Plugins nutzen will, migriert zu `bloktor.config.js`. Wer nicht, bleibt auf JSON.
