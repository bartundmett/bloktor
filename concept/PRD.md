# Bloktor – Product Requirements Document

## Ein Linter für Storyblok Space Setups

---

## Problem

Storyblok gibt dir maximale Freiheit beim Anlegen von Components, Feldern, Hierarchien und Space-Konfigurationen. Es gibt keine Guardrails, keine Validierung, kein "du machst gerade was Ungeschicktes". Wer ein Feld falsch konfiguriert, eine Hierarchie zu tief verschachtelt oder Naming-Konventionen bricht, merkt es erst wenn das Frontend Probleme macht oder das Redaktionsteam nicht mehr durchblickt.

Die Community hat Tools für Content-Operationen (Backups, Migrations, Types). Was fehlt: ein Tool das das Setup selbst prüft. Nicht den Content der drin liegt. Nicht den Code der ihn rendert. Sondern die Infrastruktur-Entscheidungen die jemand in Storyblok getroffen hat.

---

## Was Bloktor lintet (und was nicht)

**Im Scope – Setup / Config / Infrastruktur:**
- Component Definitions (Felder, Typen, Konfigurationen, Constraints)
- Component Hierarchien (Verschachtelung, Root/Nestable-Logik, Referenzen)
- Bloks-Feld-Konfigurationen (Whitelists, Nesting, Restrictions)
- Naming Conventions (Components, Felder, Gruppen, Datasources)
- Component Groups und Organisation
- Datasource Strukturen
- Space-Konfigurationen (Sprachen, Workflows, Preview URLs)
- Field Plugin Konfigurationen
- Schema-Drift zwischen Environments (Dev vs. Prod Setup)

**Nicht im Scope:**
- Content (Story-Inhalte, Texte, Bilder, Übersetzungen)
- Code (Frontend-Komponenten, API-Calls, Rendering-Logik)
- Deployments (CI/CD Pipelines, Build-Prozesse)

Bloktor liest Content nur um Impact zu messen ("dieses Feld wird in 347 Stories benutzt"), verändert oder bewertet ihn aber nie.

---

## Vision

Bloktor ist ESLint für Storyblok Space Setups. Ein CLI-Tool das über die Management API die Infrastruktur-Entscheidungen eines Spaces analysiert, gegen konfigurierbare Rules prüft und opinionated Best Practices durchsetzt.

```
npx bloktor check --space 12345
```

Teams definieren über Shared Configs was ein gutes Setup ist. Agenturen haben ein Preset das sie über alle Kundenprojekte nutzen. Plugin-Autoren bauen domänenspezifische Rules für Shopware, Nuxt, i18n, SEO. Storyblok-Neulinge starten mit `bloktor-config-recommended` und lernen Best Practices durch die Findings.

---

## Designprinzipien

**Architektur zuerst, Rules drauf.** Die Plugin-Architektur, das Config-System und die Rule-API sind das Fundament. Rules sind austauschbarer Inhalt der draufkommt. Das Fundament muss von Tag 1 stehen.

**Setup, nicht Content.** Bloktor prüft Infrastruktur-Entscheidungen. Was wurde angelegt, wie wurde es konfiguriert, passt die Struktur zusammen. Nie: was hat jemand inhaltlich geschrieben.

**Opinionated mit Opt-Out.** Recommended Config hat klare Meinungen. Wer bewusst anders arbeitet, konfiguriert Rules um oder aus.

**Erweiterbar über alles.** Eigene Rules, eigene Plugins, eigene Configs. Alles npm-Packages, alles teilbar, alles composable.

**Diagnose zuerst, Fix optional.** Jede Rule muss standalone als Check funktionieren. Fix-Capabilities sind ein Bonus, kein Requirement.

**Dry-Run als Default.** Jeder Fix zeigt zuerst was passieren würde.

---

# Teil 1: Architektur & Plugin System

Das Plugin System ist keine Phase-5-Erweiterung. Es ist das Fundament auf dem alles steht. Auch die Built-in Rules nutzen dieselbe API wie externe Plugins. Kein Sonderweg, keine interne Magie.

---

## Warum JavaScript Config

ESLint hat den Weg von JSON-Config zu JavaScript-Config durchlebt. Die alte `.eslintrc`-Welt nutzte String-basierte Plugin-Resolution, was zu Peer-Dependency-Problemen und Konfigurationskaskaden führte. ESLints Flat Config (seit v9) löst das durch direkte Imports.

Bloktor übernimmt diesen Ansatz von Tag 1. Kein Legacy-Format, keine Migration nötig.

**Primäres Config-Format:** `bloktor.config.js` (oder `.mjs`, `.cjs`, `.ts`)

```javascript
// bloktor.config.js
import { defineConfig } from "bloktor";

export default defineConfig({
  space: 12345,
  region: "eu",
  rules: {
    "schema/no-orphan-bloks": "error",
    "naming/component-convention": ["warn", { convention: "snake_case" }],
  },
});
```

`defineConfig()` ist ein Identity-Helper der TypeScript-Autocomplete ermöglicht. Kein Runtime-Effekt, nur DX.

Für Teams die kein JS wollen, gibt es `.bloktorrc.json` als Fallback – aber ohne Plugin-Support, nur Built-in Rules und `extends`.

---

## Drei Konzepte: Rule, Plugin, Config

### Rule

Eine einzelne Prüflogik. Hat eine `check()`-Funktion, optional einen `fix()`. Wird nie einzeln als npm-Package veröffentlicht, sondern immer als Teil eines Plugins oder als Built-in.

### Plugin

Ein npm-Package das Rules unter einem Namespace bündelt und optional vorkonfigurierte Configs mitliefert.

Naming Convention: `bloktor-plugin-<name>` oder `@scope/bloktor-plugin-<name>`.

### Shareable Config

Ein npm-Package das eine fertige Konfiguration exportiert. Enthält keine eigenen Rules, nur Rule-Konfigurationen (ggf. mit Plugin-Referenzen als Dependencies).

Naming Convention: `bloktor-config-<name>` oder `@scope/bloktor-config-<name>`.

---

## Core Interfaces

### BloktorPlugin

```typescript
interface BloktorPlugin {
  meta: {
    name: string;                      // z.B. "bloktor-plugin-shopware"
    version: string;                   // Semver
  };
  rules: {
    [ruleName: string]: BloktorRuleDefinition;
  };
  configs?: {
    [configName: string]: BloktorConfig;
  };
}
```

### BloktorRuleDefinition

```typescript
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
    schema?: JSONSchema[];             // JSON Schema für Rule Options
  };

  requires: DataRequirement[];

  check(context: RuleContext): Promise<Finding[]>;
  fix?(finding: Finding, context: FixContext): Promise<FixResult>;
}

type DataRequirement =
  | "components"
  | "componentGroups"
  | "datasources"
  | "workflows"
  | "presets"
  | "spaces"
  | "stories";
```

### RuleContext

```typescript
interface RuleContext {
  // Space Data (lazy loaded basierend auf requires)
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

  // Shared Settings (projektweite Konfiguration)
  settings: Record<string, unknown>;
}
```

### Finding

```typescript
interface Finding {
  ruleId: string;
  severity: "error" | "warn" | "info";
  message: string;
  target: FindingTarget;
  suggestion?: string;
  docs?: string;
  impact?: {
    storiesUsing: number;
  };
}

type FindingTarget =
  | { type: "space" }
  | { type: "component"; component: string }
  | { type: "field"; component: string; field: string }
  | { type: "group"; group: string }
  | { type: "datasource"; datasource: string };
```

### FixContext & FixResult

```typescript
interface FixContext {
  api: BloktorApiClient;
  space: SpaceData;
  dryRun: boolean;
  confirm(message: string): Promise<boolean>;
}

interface FixResult {
  applied: boolean;
  description: string;
  operations: FixOperation[];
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

### Space & Component Types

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
}
```

---

## Config-Datei im Detail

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

  plugins: {
    shopware: shopwarePlugin,
    i18n: i18nPlugin,
  },

  rules: {
    // Built-in Rules (kein Namespace)
    "schema/no-orphan-bloks": "error",
    "naming/component-convention": ["warn", { convention: "snake_case" }],

    // Plugin Rules (Namespace/Rule-Name)
    "shopware/require-product-fields": ["error", {
      productComponent: "product_detail",
      requiredFields: ["sku", "price", "title", "description"],
    }],
    "i18n/require-dimensions": "error",
  },
});
```

### Plugin Configs nutzen (extends)

```javascript
// bloktor.config.js
import { defineConfig } from "bloktor";
import shopwarePlugin from "bloktor-plugin-shopware";

export default defineConfig({
  space: 12345,
  region: "eu",

  extends: [
    shopwarePlugin.configs.recommended,
  ],

  rules: {
    "shopware/require-product-fields": ["error", {
      requiredFields: ["sku", "price", "title", "description", "images", "manufacturer"],
    }],
  },
});
```

### Shareable Configs nutzen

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

  rules: {
    "naming/component-convention": ["error", { convention: "kebab-case" }],
  },
});
```

### Lokale Rules (ohne npm Package)

```javascript
// bloktor.config.js
import { defineConfig } from "bloktor";
import requireSeoFields from "./bloktor-rules/require-seo-fields.js";

export default defineConfig({
  space: 12345,
  region: "eu",

  plugins: {
    local: {
      rules: {
        "require-seo-fields": requireSeoFields,
      },
    },
  },

  rules: {
    "local/require-seo-fields": "error",
  },
});
```

### Shared Settings

Projektweite Konfiguration die alle Rules lesen können (über `context.settings`):

```javascript
// bloktor.config.js
import { defineConfig } from "bloktor";
import shopwarePlugin from "bloktor-plugin-shopware";

export default defineConfig({
  space: 12345,
  region: "eu",

  plugins: { shopware: shopwarePlugin },

  settings: {
    shopware: {
      productComponent: "product_detail",
      categoryComponent: "category_page",
    },
  },

  rules: {
    "shopware/require-product-fields": "error",
  },
});
```

### Ignores

```javascript
// bloktor.config.js
import { defineConfig } from "bloktor";

export default defineConfig({
  space: 12345,
  region: "eu",

  ignore: [
    "legacy_*",            // Alle Components die mit legacy_ starten
    "*.internal_notes",    // Spezifisches Feld in allen Components
  ],

  rules: { /* ... */ },
});
```

### Cross-Space Vergleich

```javascript
// bloktor.config.js
import { defineConfig } from "bloktor";

export default defineConfig({
  space: 12345,
  region: "eu",

  compareWith: {
    production: { space: 67890, region: "eu" },
  },

  rules: {
    "drift/cross-space-components": "error",
  },
});
```

---

## Config Resolution & Merge

### Reihenfolge (spätere überschreiben frühere)

1. `extends` Array (in Reihenfolge, erstes = niedrigste Priorität)
2. Top-Level Config aus `bloktor.config.js`
3. CLI-Flags (`--rule "schema/no-orphan-bloks=off"`)

### Rule Options Merge

Rule Options werden nicht tief gemerged, sondern komplett ersetzt. `["warn", { convention: "snake_case" }]` wird von `["error", { convention: "kebab-case" }]` komplett überschrieben. Kein Merge der Options-Objekte. Verhindert unerwartete Kombinationen.

---

## Rule Options Validation

Rule Options nutzen JSON Schema – der Standard den ESLint nutzt.

```typescript
meta: {
  schema: [
    {
      type: "object",
      properties: {
        max: {
          type: "number",
          default: 4,
          minimum: 1,
          maximum: 10,
        },
        ignoreComponents: {
          type: "array",
          items: { type: "string" },
          default: [],
        },
      },
      additionalProperties: false,
    },
  ],
},
```

Validation passiert beim Config-Laden. Ungültige Options brechen Bloktor mit klarer Fehlermeldung ab – nicht zur Runtime der Rule.

---

## Data Requirements & Lazy Loading

Jede Rule deklariert über `requires` welche Daten sie braucht. Die Engine sammelt alle Requirements aller aktiven Rules, dedupliziert und macht die minimale Anzahl an API-Calls.

| Requirement | API Calls | Typische Nutzung |
|-------------|-----------|-----------------|
| `components` | 1 | Fast jede Rule |
| `componentGroups` | 1 | Group-Checks |
| `datasources` | 1 + n (Entries) | Datasource-Validierung |
| `workflows` | 1 | Workflow-Config-Checks |
| `presets` | 1 | Preset-Validierung |
| `spaces` | 1 | Space-Config-Checks |
| `stories` | n (paginiert) | Impact-Analyse |

`stories` ist teuer. Rules die Stories brauchen sollten das in ihrer Doku klar machen.

---

## Plugin Package Struktur

### Minimaler Plugin

```
bloktor-plugin-example/
├── package.json
├── index.ts
└── rules/
    └── my-rule.ts
```

### Vollständiger Plugin

```
bloktor-plugin-shopware/
├── package.json
├── index.ts                 # Exportiert { meta, rules, configs }
├── rules/
│   ├── require-product-fields.ts
│   ├── require-category-structure.ts
│   ├── no-inline-variants.ts
│   └── valid-filter-config.ts
├── docs/
│   ├── require-product-fields.md
│   └── ...
└── tests/
    ├── require-product-fields.test.ts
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
  }
}
```

### Plugin Entry Point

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

// Configs nach Plugin-Definition zuweisen (ESLint Pattern)
// damit die Config das eigene Plugin referenzieren kann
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
          },
          requiredFields: {
            type: "array",
            items: { type: "string" },
            default: ["sku", "price", "title", "description", "images"],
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
    const fieldName = finding.target.field!;
    const fieldDefaults: Record<string, string> = {
      sku: "text",
      price: "number",
      title: "text",
      description: "richtext",
      images: "asset",
    };

    return {
      applied: false,
      description: `Add ${fieldDefaults[fieldName] || "text"} field "${fieldName}" to ${finding.target.component}`,
      operations: [{
        type: "add-field",
        component: finding.target.component!,
        field: fieldName,
        fieldConfig: { type: fieldDefaults[fieldName] || "text", pos: 99 },
      }],
    };
  },
};

export default rule;
```

---

## Shareable Config Packages

### Struktur

```
bloktor-config-recommended/
├── package.json
└── index.js
```

```json
{
  "name": "bloktor-config-recommended",
  "version": "1.0.0",
  "main": "index.js",
  "type": "module",
  "keywords": ["bloktor", "bloktorconfig"],
  "peerDependencies": { "bloktor": ">=1.0.0" }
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

```javascript
// @synaigy/bloktor-config/index.js
import recommended from "bloktor-config-recommended";
import shopwarePlugin from "bloktor-plugin-shopware";

export default [
  recommended,
  shopwarePlugin.configs.recommended,
  {
    rules: {
      "naming/component-convention": ["error", { convention: "kebab-case" }],
      "hierarchy/max-nesting-depth": ["error", { max: 3 }],
      "config/require-preview-url": "error",
      "config/require-richtext-toolbar": "error",
    },
  },
];
```

Shareable Configs können Objekte oder Arrays exportieren. Arrays werden geflattened. Configs tragen ihre Plugin-Dependencies selbst als npm Dependencies – kein Peer-Dependency-Problem.

---

## Rule Testing Utilities

Bloktor exportiert `RuleTester` für Plugin-Autoren:

```typescript
// tests/require-product-fields.test.ts
import { describe } from "vitest";
import { RuleTester } from "bloktor/testing";
import rule from "../rules/require-product-fields.js";

const tester = new RuleTester(rule);

describe("shopware/require-product-fields", () => {
  tester.valid([
    {
      name: "Product with all required fields",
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
      name: "Product missing sku",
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
  ]);

  tester.fixable([
    {
      name: "Missing sku generates add-field operation",
      components: [
        {
          name: "product",
          schema: { price: { type: "number" } },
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

---

## Projekt-Struktur (bloktor Core)

```
bloktor/
├── src/
│   ├── core/                    # Engine
│   │   ├── engine.ts            # Rule Loading, Execution, Result Collection
│   │   ├── runner.ts            # CLI Entry, Space Connection, Orchestration
│   │   ├── config.ts            # Config Loading, Resolution, Merge
│   │   └── types.ts             # Alle Interfaces (exportiert als public API)
│   ├── api/                     # Storyblok API Abstraction
│   │   ├── client.ts            # Management API Client (auth, rate limiting, caching)
│   │   ├── components.ts        # Component Read Operations
│   │   ├── datasources.ts       # Datasource Operations
│   │   └── spaces.ts            # Space-Level Operations
│   ├── rules/                   # Built-in Rules (nutzen dieselbe API wie Plugins)
│   │   ├── schema/
│   │   ├── hierarchy/
│   │   ├── naming/
│   │   ├── config/
│   │   ├── best-practice/
│   │   └── drift/
│   ├── reporter/                # Output Formatting
│   │   ├── terminal.ts          # Farbige Terminal-Ausgabe
│   │   ├── json.ts              # Maschinenlesbar für CI
│   │   ├── markdown.ts          # Für PR Comments
│   │   └── sarif.ts             # GitHub Code Scanning
│   ├── diff/                    # Schema Diff Engine
│   │   ├── comparator.ts
│   │   └── classifier.ts
│   ├── tui/                     # Terminal UI (clack)
│   │   ├── check.ts
│   │   ├── fix.ts
│   │   └── diff.ts
│   └── testing/                 # Exportiert als bloktor/testing
│       └── rule-tester.ts
├── bin/
│   └── bloktor.ts               # CLI Entry Point
└── package.json
```

Wichtig: `src/rules/` enthält die Built-in Rules. Sie sind intern als Plugin strukturiert – sie nutzen `BloktorRuleDefinition`, werden über dasselbe `requires`-System geladen, und haben denselben `check()`/`fix()` Lifecycle. Der einzige Unterschied: sie kommen ohne externen Import, weil sie mitgeliefert werden.

---

## CLI Interface

```
bloktor check [--space <id>] [--config <path>] [--format <format>]
  Prüft Space Setup gegen konfigurierte Rules.
  Exit Code 1 bei Errors, 0 bei nur Warnings/Clean.

bloktor fix [--space <id>] [--dry-run] [--yes]
  Interaktive TUI für Setup-Fixes.
  --dry-run zeigt was passieren würde.
  --yes überspringt Confirmations für "safe" Fixes.

bloktor diff [--space <id>] [--source <path|space>]
  Vergleicht Setup zwischen lokal/remote oder zwei Spaces.

bloktor init
  Erstellt bloktor.config.js mit Preset-Auswahl.

bloktor list-rules
  Zeigt alle Rules (built-in + plugins) mit Kategorie, Severity, Fix-Status.

bloktor create-rule
  Generator für neue Rules (lokal oder in Plugin).
```

---

## Fix Types

Drei Kategorien, klar getrennt:

**`safe`** – Ohne Rückfrage ausführbar. Ändert nur Metadaten: Groups, Display Names, Descriptions, Positionen.

**`confirm`** – Braucht explizite Bestätigung. Ändert Setup-Struktur: Whitelists setzen, Components entfernen, Constraints hinzufügen.

**`migration`** – Nicht direkt fixbar. Bloktor generiert ein Script das der User reviewed und separat ausführt.

---

## Technische Entscheidungen

| Entscheidung | Rationale |
|-------------|-----------|
| JavaScript Config statt JSON | Plugin-Imports brauchen `import`. JSON kann das nicht. |
| Plugins als Direct Imports | Kein String-basiertes Resolution. Kein Peer-Dependency-Hell. |
| JSON Schema für Rule Options | Industriestandard. ESLint nutzt es. |
| Kein Auto-Discovery | Explizit > Magisch. |
| `requires` Array | Management API hat Rate Limits. Lazy Loading spart API-Calls. |
| `meta.fixable` als String | safe/confirm/migration gibt dem User Erwartung was passiert. |
| Built-in Rules = selbe API | Kein Sonderweg. Plugin-Autoren können Built-ins als Referenz nutzen. |
| Node.js >= 18 | Storyblok-Ökosystem ist JS/TS-zentriert. |
| clack für TUI | Leichtgewichtig, etabliert (create-svelte, create-astro). |
| vitest für Tests | Rules sind pure functions. Ideal für Unit Tests. |

---

# Teil 2: Phasen (Rules & Features)

Das Plugin System, die Config-Architektur und die Rule-API stehen ab Phase 1. Was sich über Phasen entwickelt: welche Built-in Rules es gibt, welche Features (Diff, Fix, CI) hinzukommen, und welche Reporter verfügbar sind.

---

## Phase 1 – Foundation

Ziel: `npx bloktor check` funktioniert. Plugin-API ist public. Externe Rules und Configs sind möglich. Erste Built-in Rules für die offensichtlichsten Setup-Probleme.

**Infrastruktur:**
- CLI mit Commander.js
- Management API Client (Auth, Rate Limiting, In-Memory-Cache)
- Rule Engine (Loader, Runner, Result Collector)
- Config Loader (`bloktor.config.js` + `.bloktorrc.json` Fallback)
- Plugin Resolution (Direct Imports)
- Rule Options Validation (JSON Schema)
- Terminal Reporter
- `bloktor/testing` mit RuleTester
- npm Package `bloktor`

**Built-in Rules – schema/ (Component & Field Setup):**

| Rule | Was es prüft | Severity | Fixable |
|------|-------------|----------|---------|
| `schema/no-orphan-bloks` | Components ohne Referenz und nicht root | error | confirm |
| `schema/no-untyped-bloks` | Bloks-Felder ohne Whitelist | error | confirm |
| `schema/no-deprecated-fields` | Veraltete Feldtypen | error | migration |
| `schema/require-field-description` | Felder ohne Description | warn | safe |
| `schema/max-fields` | Zu viele Felder pro Component | warn | – |
| `schema/no-redundant-fields` | Gleiche Felder in mehreren Components | info | – |

**Built-in Rules – hierarchy/ (Component-Verschachtelung):**

| Rule | Was es prüft | Severity | Fixable |
|------|-------------|----------|---------|
| `hierarchy/no-circular-refs` | Zirkuläre Bloks-Referenzen | error | – |
| `hierarchy/max-nesting-depth` | Verschachtelungstiefe | warn | – |
| `hierarchy/require-root` | Mindestens ein Root Component | error | – |
| `hierarchy/no-isolated-nestables` | Nestables ohne Einsatzort | error | confirm |

**Built-in Rules – naming/ (Konventionen):**

| Rule | Was es prüft | Severity | Fixable |
|------|-------------|----------|---------|
| `naming/component-convention` | Component-Namen-Konvention | warn | migration |
| `naming/field-convention` | Feld-Key-Konvention | warn | migration |
| `naming/no-generic-names` | Nichtssagende Namen | warn | – |
| `naming/require-display-name` | Fehlende Display Names | warn | safe |

**Deliverable:** `npx bloktor check --space 12345`. Plugin-API public, `RuleTester` exportiert, externe Rules/Plugins/Configs funktionieren. 14 Built-in Rules.

---

## Phase 2 – Config Rules & Diff Engine

Ziel: Space-Konfiguration prüfen. Schema-Vergleich mit Breaking Change Detection.

**Infrastruktur:**
- Schema Diff Comparator & Breaking Change Classifier
- Lokaler Schema Cache (`.bloktor/` Ordner)
- `bloktor diff` Command

**Built-in Rules – config/ (Space & Field Konfiguration):**

| Rule | Was es prüft | Severity | Fixable |
|------|-------------|----------|---------|
| `config/require-preview-url` | Fehlende Preview URL | warn | – |
| `config/require-workflow` | Kein Custom Workflow | warn | – |
| `config/no-open-permissions` | Zu breite Rollen-Permissions | error | – |
| `config/require-languages` | Nicht-translatable Felder in i18n-Spaces | warn | safe |
| `config/no-empty-datasources` | Datasources ohne Entries | warn | confirm |
| `config/require-datasource-dimension` | Datasources ohne i18n-Dimensionen | warn | – |
| `config/no-unconstrained-assets` | Asset-Felder ohne Restrictions | warn | confirm |
| `config/require-richtext-toolbar` | Richtext ohne kuratierte Toolbar | warn | confirm |
| `config/no-unrestricted-richtext` | Richtext mit offener Blok-Whitelist | error | confirm |

**Diff-Kategorien:**

| Änderung | Klassifikation |
|----------|---------------|
| Component gelöscht | 🔴 breaking |
| Feld gelöscht | 🔴 breaking |
| Feldtyp geändert | 🔴 breaking |
| Feld umbenannt (Heuristik) | 🟡 probably-breaking |
| Required-Flag hinzugefügt | 🟡 warning |
| Whitelist restriktiver | 🟡 warning |
| Neues Feld / Component | 🟢 safe |
| Display Name / Description / Position geändert | 🟢 safe |

**Deliverable:** `bloktor diff`. 9 neue Config Rules. Gesamt: 23 Rules.

---

## Phase 3 – Interactive Fix & Opinionated Presets

Ziel: TUI-basierte Fix-Session. Erste Shared Config Presets.

**Infrastruktur:**
- clack-basierte Terminal UI
- Fix Registry und Handler
- Dry-Run Engine
- Session Summary
- `bloktor init` mit Preset-Auswahl

**Built-in Rules – best-practice/ (Opinionated Patterns):**

| Rule | Was es prüft | Severity | Fixable |
|------|-------------|----------|---------|
| `best-practice/require-blok-group` | Components ohne Gruppe | warn | safe |
| `best-practice/no-empty-groups` | Leere Component Groups | warn | confirm |
| `best-practice/no-duplicate-display-names` | Gleiche Display Names | warn | safe |
| `best-practice/require-tab-structure` | Viele Felder ohne Tabs | warn | – |
| `best-practice/require-blok-min-max` | Bloks-Felder ohne min/max | warn | confirm |
| `best-practice/no-single-field-bloks` | Überflüssige Wrapper-Components | info | – |
| `best-practice/prefer-nestable-for-reuse` | Root die nestable sein sollte | info | – |
| `best-practice/no-text-for-richtext` | Text-Felder die Richtext sein sollten | info | – |
| `best-practice/group-related-fields` | Zusammengehörige Felder nicht gruppiert | info | – |

**TUI Flow (Beispiel):**

```
🩺 Bloktor Fix – Space "My Project" (12345)

Found 9 fixable issues.

─────────────────────────────────────────

✖ schema/no-untyped-bloks: page.body has no component whitelist

  Currently nestable components that could be inserted: 34

  → [a] Auto-detect from usage
  → [e] Edit whitelist manually
  → [s] Skip
  → [i] Ignore rule for this field

─────────────────────────────────────────

⚠ config/require-richtext-toolbar: article.content has full toolbar

  Currently enabled: all 23 toolbar options

  → [p] Apply "prose" preset (bold, italic, link, heading, list, image)
  → [m] Apply "minimal" preset (bold, italic, link)
  → [e] Edit toolbar options
  → [s] Skip

─────────────────────────────────────────

Summary:
  4 fixed (safe)
  2 fixed (confirmed)
  1 migration generated → ./bloktor-migrations/001-rename-components.ts
  1 skipped
  1 ignored (added to config)
```

**Official Preset Configs:**

`bloktor-config-recommended` – Sensible Defaults für jedes Projekt.
`bloktor-config-strict` – Maximale Kontrolle, alles auf error.

**Deliverable:** `bloktor fix`. 9 neue Rules. Official Presets. Gesamt: 32 Rules.

---

## Phase 4 – Cross-Space Drift & CI

Ziel: Multi-Space-Vergleich. CI-Pipeline Integration.

**Infrastruktur:**
- Multi-Space Comparison Engine
- JSON, Markdown, SARIF Reporter
- GitHub Action `bloktor/check-action`
- Exit Codes (0 = clean, 1 = errors, 2 = warnings with --strict)

**Built-in Rules – drift/ (Cross-Space & Git Divergenz):**

| Rule | Was es prüft | Severity | Fixable |
|------|-------------|----------|---------|
| `drift/cross-space-components` | Component-Setup divergiert zwischen Spaces | error | – |
| `drift/cross-space-datasources` | Datasource-Setup divergiert | error | – |
| `drift/cross-space-roles` | Rollen-Setup divergiert | warn | – |
| `drift/cross-space-workflows` | Workflow-Setup divergiert | warn | – |
| `drift/schema-git-sync` | Space weicht von Git ab | error | – |
| `drift/types-schema-sync` | TypeScript Types out of sync | error | – |
| `drift/require-migration-for-breaking` | Breaking Changes ohne Migration | error | – |

**GitHub Action:**

```yaml
name: Bloktor Check
on: [pull_request]

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: bloktor/check-action@v1
        with:
          space: ${{ secrets.STORYBLOK_SPACE_ID }}
          token: ${{ secrets.STORYBLOK_OAUTH_TOKEN }}
          config: bloktor.config.js
          fail-on: error
          comment: true
```

**Deliverable:** CI Gate. PR Comments. Cross-Space Drift. 7 neue Rules. Gesamt: 39 Rules.

---

## Rule-Katalog (Gesamtübersicht)

### schema/ – Component & Field Setup (Phase 1)

| Rule | Was es prüft |
|------|-------------|
| `no-orphan-bloks` | Components ohne Referenz und nicht root |
| `no-untyped-bloks` | Bloks-Felder ohne Whitelist |
| `no-deprecated-fields` | Veraltete Feldtypen |
| `require-field-description` | Felder ohne Description |
| `max-fields` | Zu viele Felder pro Component |
| `no-redundant-fields` | Gleiche Felder in mehreren Components |

### hierarchy/ – Component-Verschachtelung (Phase 1)

| Rule | Was es prüft |
|------|-------------|
| `no-circular-refs` | Zirkuläre Bloks-Referenzen |
| `max-nesting-depth` | Verschachtelungstiefe |
| `require-root` | Mindestens ein Root Component |
| `no-isolated-nestables` | Nestables ohne Einsatzort |

### naming/ – Konventionen (Phase 1)

| Rule | Was es prüft |
|------|-------------|
| `component-convention` | Component-Namen-Konvention |
| `field-convention` | Feld-Key-Konvention |
| `no-generic-names` | Nichtssagende Component-Namen |
| `require-display-name` | Fehlende Display Names |

### config/ – Space & Field Konfiguration (Phase 2)

| Rule | Was es prüft |
|------|-------------|
| `require-preview-url` | Fehlende Preview URL |
| `require-workflow` | Kein Custom Workflow |
| `no-open-permissions` | Zu breite Rollen-Permissions |
| `require-languages` | Nicht-translatable Felder in i18n-Spaces |
| `no-empty-datasources` | Leere Datasources |
| `require-datasource-dimension` | Datasources ohne i18n-Dimensionen |
| `no-unconstrained-assets` | Asset-Felder ohne Restrictions |
| `require-richtext-toolbar` | Richtext ohne kuratierte Toolbar |
| `no-unrestricted-richtext` | Richtext mit offener Blok-Whitelist |

### best-practice/ – Opinionated Patterns (Phase 3)

| Rule | Was es prüft |
|------|-------------|
| `require-blok-group` | Components ohne Gruppe |
| `no-empty-groups` | Leere Component Groups |
| `no-duplicate-display-names` | Gleiche Display Names |
| `require-tab-structure` | Viele Felder ohne Tabs |
| `require-blok-min-max` | Bloks-Felder ohne min/max |
| `no-single-field-bloks` | Überflüssige Wrapper-Components |
| `prefer-nestable-for-reuse` | Root die nestable sein sollte |
| `no-text-for-richtext` | Text-Felder die Richtext sein sollten |
| `group-related-fields` | Zusammengehörige Felder nicht gruppiert |

### drift/ – Cross-Space & Git Divergenz (Phase 4)

| Rule | Was es prüft |
|------|-------------|
| `cross-space-components` | Component-Setup divergiert zwischen Spaces |
| `cross-space-datasources` | Datasource-Setup divergiert |
| `cross-space-roles` | Rollen-Setup divergiert |
| `cross-space-workflows` | Workflow-Setup divergiert |
| `schema-git-sync` | Space weicht von Git ab |
| `types-schema-sync` | TypeScript Types out of sync |
| `require-migration-for-breaking` | Breaking Changes ohne Migration |

---

## Abgrenzung

| Was | Bloktor | Storyblok CLI | sb-migrate | storyblok-backup |
|-----|---------|--------------|------------|-----------------|
| Setup analysieren | ✅ | – | – | – |
| Setup-Regeln durchsetzen | ✅ | – | – | – |
| Plugin-System für eigene Rules | ✅ | – | – | – |
| Schema deployen | – | ✅ | ✅ | – |
| Content migrieren | – | ✅ | ✅ | – |
| Backup erstellen | – | – | – | ✅ |

---

## Timeline (indikativ)

| Phase | Was steht | Rules | Aufwand |
|-------|-----------|-------|---------|
| Phase 1 – Foundation | CLI + Plugin API + RuleTester + 14 Rules | 14 | 3-4 Wochen |
| Phase 2 – Config & Diff | Config Rules + Diff Engine | +9 = 23 | 2-3 Wochen |
| Phase 3 – Fix & Presets | TUI + Presets + Best Practice Rules | +9 = 32 | 2-3 Wochen |
| Phase 4 – Drift & CI | Cross-Space + GitHub Action | +7 = 39 | 2-3 Wochen |

Phase 1 ist bewusst größer als in früheren Versionen. Das Plugin System, die Config-Architektur, der RuleTester und die Type-Exports müssen von Anfang an stehen. Alles danach sind Rules und Features die auf das Fundament draufkommen.

