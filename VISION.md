Bloktor – Vision
Über das CLI hinausdenken
***Das PRD beschreibt Bloktor als CLI-Tool für Entwickler. Das ist der Kern. Aber die Probleme die Bloktor aufdeckt, entstehen nicht nur bei Entwicklern. Content Architects legen Components an. Marketing-Teams passen Felder an. Agenturen übergeben Spaces an Kunden die dann alleine weiterbauen. Das Terminal erreicht diese Leute nicht.
Und gleichzeitig verschiebt sich die Art wie Entwickler arbeiten. Coding Agents lesen Diagnostics, handeln danach, fixen Dinge. Ein CLI das strukturierte Ausgabe liefert, wird zum Input für den nächsten Agenten.
Dieses Dokument denkt Bloktor in vier Richtungen weiter:
Bloktor CLI – Das Fundament. Deterministisch, erweiterbar, CI-fähig.
Bloktor Skill – Bloktor-Wissen für Coding Agents. Claude Code, Cursor, Codex.
Bloktor MCP Server – Conversational Zugang zu Space-Analyse.
Bloktor App – Native Mac App für Nicht-Entwickler.
Und quer dazu: wo KI einen Unterschied macht und wo nicht.
***1. Bloktor CLI (existierendes PRD)
Das ist beschrieben. Deterministische Rules, Plugin-Architektur, Config-System. Alles was hier steht setzt voraus, dass das CLI existiert und funktioniert.
Wichtig für alles Folgende: Die CLI exportiert eine programmatische API.
import { diagnose } from "bloktor/api";
const result = await diagnose({
  space: 12345,
  token: process.env.STORYBLOK_TOKEN,
  config: "./bloktor.config.js",
});
result.score;        // { score: 72, label: "Needs work" }
result.findings;     // Finding[]
result.summary;      // { errors: 4, warnings: 12, info: 3 }
result.components;   // Geladene Space-Daten (für Weiterverarbeitung)
react-doctor macht das genauso. diagnose() ist die Bridge zwischen CLI, Skill, MCP Server und App. Eine Funktion, vier Oberflächen.
***2. Bloktor als Agent Skill
Was react-doctor vormacht
react-doctor ist ein CLI das Coding Agents nutzen können. Du installierst es als Skill, und wenn der Agent an einem React-Projekt arbeitet, läuft npx react-doctor im Hintergrund, der Agent bekommt den Health Score und die Diagnostics, und handelt danach.
Bloktor kann dasselbe für Storyblok-Projekte sein.
Zwei Skill-Varianten
Variante A: Diagnostic Skill (wie react-doctor)
Der Agent führt npx bloktor check aus und bekommt strukturierte Diagnostics zurück. Die JSON-Ausgabe ist maschinenlesbar. Der Agent versteht was kaputt ist und kann Fixes vorschlagen oder direkt anwenden.
.claude/skills/bloktor-check/SKILL.md
---
name: bloktor-check
description: >
  Diagnose Storyblok Space setup issues. Use when working on a
  Storyblok project, reviewing component schemas, or when the
  user mentions Storyblok space health, component setup, or
  schema quality.
---
When analyzing a Storyblok project's space setup:
1. Run diagnostics:
   ```bash
   npx bloktor check --format json 2>/dev/null
   Falls keine bloktor.config.js existiert, frage nach Space ID und Token.
Parse the JSON output. Key fields:
score: 0-100 health score (75+ great, 50-74 needs work, <50 critical)
findings: Array of issues with severity, message, target, suggestion
summary: Error/warning/info counts
Prioritize findings by severity (errors first), then by impact.
For fixable findings (where fixable is set), suggest running:
npx bloktor fix --dry-run
Never modify the Storyblok space directly. Always show what
   would change and let the user confirm.
Der Skill aktiviert sich automatisch wenn der Agent an einem Storyblok-Projekt arbeitet. Kein manueller Aufruf nötig.
**Variante B: Best Practices Skill (wie Vercel React Best Practices)**
Kein Tool-Aufruf. Stattdessen: Bloktor's gesammeltes Wissen über Storyblok-Setup als Referenzmaterial das der Agent bei Bedarf lädt.
.claude/skills/storyblok-best-practices/
├── SKILL.md
└── references/
    ├── component-design.md
    ├── field-configuration.md
    ├── hierarchy-patterns.md
    ├── naming-conventions.md
    ├── richtext-configuration.md
    ├── datasource-patterns.md
    ├── multi-language-setup.md
    └── common-mistakes.md
```markdown
---
name: storyblok-best-practices
description: >
  Storyblok component and space setup best practices. Use when
  creating or modifying Storyblok components, designing content
  models, or making schema decisions in a Storyblok project.
---
When designing Storyblok component schemas, follow these principles:
## Component Design
- See references/component-design.md for detailed patterns
- Every bloks field needs a component whitelist
- Avoid nesting deeper than 3-4 levels
- Use nestable components for reusable elements
- Root components are page-level only
## Field Configuration
- See references/field-configuration.md
- Always restrict richtext toolbars to what editors actually need
- Asset fields should have filetype restrictions
- Add descriptions to every field (editors see these as hints)
- Use min/max on bloks fields to prevent content sprawl
[...]
Dieser Skill funktioniert auch ohne installiertes Bloktor CLI. Er ist reines Wissen. Wenn der Agent ein Storyblok-Projekt erkennt und Components anlegt oder Schema-Entscheidungen trifft, werden die Best Practices automatisch geladen.
Beide zusammen
Die stärkste Kombination: Der Best-Practices-Skill sorgt dafür dass der Agent gute Entscheidungen trifft. Der Diagnostic-Skill prüft hinterher ob das Ergebnis stimmt. Wie ein Linter der beim Schreiben hilft und am Ende nochmal drüberläuft.
Distribution
Bloktor publiziert beide Skills als installierbare Packages:
# Claude Code
/plugin marketplace add synaigy/bloktor-skills
/plugin install bloktor-check@bloktor-skills
/plugin install storyblok-best-practices@bloktor-skills
# Cursor / andere Agents
git clone https://github.com/synaigy/bloktor-skills .cursor/skills/bloktor
***3. Bloktor MCP Server
Was ein MCP Server anders macht als ein Skill
Ein Skill gibt dem Agent Wissen oder lässt ihn ein Tool ausführen. Ein MCP Server gibt Claude (Desktop, claude.ai, API) direkten Zugang zu Daten und Aktionen. Conversational, interaktiv, ohne Terminal.
Das ist der Kanal für Leute die mit Claude arbeiten, aber nicht coden.
Tools die der MCP Server exponiert
// Analyse
bloktor_check        // Führt Bloktor-Check aus, gibt Findings zurück
bloktor_score        // Gibt nur den Health Score zurück
bloktor_explain      // Erklärt ein einzelnes Finding im Detail
// Space-Daten (read-only)
bloktor_components   // Listet alle Components mit Schema
bloktor_component    // Details zu einem spezifischen Component
bloktor_hierarchy    // Zeigt Component-Hierarchie als Baum
bloktor_datasources  // Listet Datasources
bloktor_diff         // Vergleicht zwei Spaces
// Fix (mit Confirmation)
bloktor_fix          // Schlägt Fix vor, braucht Bestätigung
bloktor_fix_apply    // Wendet bestätigten Fix an
Conversation-Beispiele
Content Architect:
> "Schau dir mal unseren Storyblok Space an. Wie gesund ist das Setup?"
Claude ruft bloktor_check auf, bekommt die Findings, fasst zusammen:
> "Euer Space hat einen Health Score von 64 – da gibt es ein paar Dinge die Aufmerksamkeit brauchen. Das dringendste: ihr habt 8 Bloks-Felder ohne Component Whitelist. Das bedeutet dass Redakteure aus allen 42 nestbaren Components wählen können, obwohl wahrscheinlich nur 3-4 Sinn machen. Außerdem gibt es 12 Richtext-Felder die die volle Toolbar aktiviert haben. Soll ich die einzeln durchgehen?"
Marketing Lead:
> "Wir wollen einen neuen Content-Typ für Landing Pages anlegen. Was sollten wir beachten?"
Claude ruft bloktor_components auf um den aktuellen Space zu verstehen, nutzt Bloktor Best Practices als Kontext:
> "Basierend auf eurem bestehenden Setup würde ich für Landing Pages einen Root Component landing_page vorschlagen mit einem sections Bloks-Feld. Für die Sections habt ihr schon hero, text_block und cta_banner die ihr wiederverwenden könnt. Was ihr noch nicht habt und wahrscheinlich braucht: eine feature_grid und eine testimonial_slider Section. Soll ich das Schema skizzieren?"
Agency-Handoff:
> "Wir übergeben den Space nächste Woche an den Kunden. Gibt es was wir vorher noch aufräumen sollten?"
Claude ruft bloktor_check auf, filtert nach Severity:
> "Drei Dinge die ich vor der Übergabe fixen würde: Erstens habt ihr 5 Components die legacy_ im Namen haben aber noch aktiv referenziert werden – die sollten entweder umbenannt oder dokumentiert werden. Zweitens fehlen bei 23 Feldern die Descriptions – das macht es für das Kundenteam schwer zu verstehen was wohin gehört. Drittens sind eure Component Groups nicht vollständig – 11 Components sind in keiner Gruppe."
Setup
npm install -g bloktor-mcp
# In Claude Desktop Settings → MCP Servers:
{
  "bloktor": {
    "command": "bloktor-mcp",
    "args": ["--space", "12345"],
    "env": {
      "STORYBLOK_TOKEN": "your-token"
    }
  }
}
Oder als Remote MCP Server für claude.ai:
https://mcp.bloktor.dev/sse?space=12345
***4. Bloktor App (Native Mac)
Warum eine App
Die CLI ist für Entwickler. Der MCP Server ist für Leute die Claude nutzen. Die App ist für alle anderen. Content Teams, Projektmanager, Kunden die ihren Space selbst verwalten. Leute die wissen wollen ob ihr Setup okay ist, ohne dafür ein Terminal zu öffnen oder Claude zu fragen.
Core Features
Dashboard
Beim Öffnen sieht der User den Health Score seines Spaces. Groß, zentral, farbcodiert. Darunter eine Zusammenfassung: 4 Errors, 12 Warnings, 3 Info. Ein Klick auf eine Kategorie zeigt die Details.
Kein Terminal-Output. Keine JSON-Responses. Eine visuelle Darstellung des Space-Zustands.
Component Explorer
Baumansicht aller Components mit ihren Feldern. Jeder Component hat einen Mini-Score. Probleme sind direkt am betroffenen Feld markiert. Klick auf ein Finding zeigt die Erklärung und – wo möglich – einen Fix-Button.
Das ist das Feature das es in Storyblok selbst nicht gibt: eine Gesamtansicht über alle Components mit Qualitäts-Indikatoren.
Monitoring
Scheduled Checks. Einmal am Tag, einmal pro Woche, bei jedem Storyblok-Webhook. Score-Verlauf über Zeit als Chart. Benachrichtigungen wenn der Score unter einen Schwellwert fällt oder neue Errors auftauchen.
Teams sehen ob das Setup besser oder schlechter wird.
Fix Assistant
Geführte Fix-Sessions wie im CLI TUI, aber visuell. Der User sieht das betroffene Component, das Feld, das Problem. Bekommt Optionen (Apply, Skip, Ignore). Sieht eine Preview was sich ändert. Bestätigt. Done.
Kein Copy-Paste von CLI-Befehlen. Kein Verständnis von Konfigurationsdateien nötig.
Multi-Space
Agencies und Enterprise-Teams haben 5, 10, 50 Spaces. Die App zeigt alle in einer Übersicht. Sortiert nach Score. Filtert nach Problemen. Vergleicht Spaces miteinander (Drift Detection visuell).
Techstack
| Entscheidung | Rationale |
|-------------|-----------|
| SwiftUI + Swift | Native Mac Performance, Native Look & Feel |
| Bloktor Core als Node Subprocess | Die Rules laufen im selben Engine wie CLI. Kein Rewrite. |
| Local-first | Space-Daten werden lokal gecacht. Checks laufen offline gegen Cache. |
| Storyblok OAuth | Kein Token-Management für den User. Login über Browser. |
| Sparkle für Updates | Standard für Mac App Distribution außerhalb App Store. |
Die App ist ein UI-Layer über dem Bloktor Core. Sie ruft diagnose() auf, rendert die Ergebnisse, und nutzt die Fix-API für Änderungen. Keine eigene Rule-Logik.
Pricing-Überlegung
CLI und Plugins: Open Source. Immer.
App: Freemium möglich. Free für einen Space, Paid für Multi-Space und Monitoring.
Das ist ein gängiges Modell (ESLint ist kostenlos, aber Linting-as-a-Service-Plattformen wie CodeClimate oder SonarCloud sind es nicht). Die App baut auf dem Open-Source-Kern auf, liefert aber Convenience, Visualisierung und Monitoring die über das CLI hinausgehen.
***Wo KI einen Unterschied macht (und wo nicht)
Kein AI nötig
Die Rules selbst. Eine Rule wie schema/no-untyped-bloks prüft ob ein Bloks-Feld eine Whitelist hat. Das ist ein Ja/Nein-Check. Deterministisch, reproduzierbar, schnell. KI bringt hier null Mehrwert und würde Unberechenbarkeit einführen.
Das gilt für den gesamten Bloktor Core:
Rule-Ausführung → deterministisch
Config-Validation → JSON Schema
Score-Berechnung → Gewichtungsformel
Diff Engine → struktureller Vergleich
Fix-Operationen → definierte Transformationen
Reporter → Template-basiertes Formatting
All das funktioniert ohne KI, und es sollte ohne KI funktionieren. Linting muss vorhersagbar sein. Derselbe Input muss immer dasselbe Ergebnis liefern.
AI als Layer drüber
KI wird interessant wenn es um Interpretation, Kontext und Kommunikation geht – also die Schichten über den deterministischen Checks.
1. Space Profiling
Bloktor CLI sagt: "24 Findings, davon 6 Errors."
Ein AI Layer sagt: "Das sieht nach einem E-Commerce Setup aus. Bei E-Commerce Spaces sind diese 3 Findings besonders kritisch weil..."
Der AI Layer erkennt Muster im Space (welche Components existieren, wie sie heißen, wie sie zusammenhängen) und ordnet die Findings in den Kontext des Projekts ein. Das ist was erfahrene Storyblok-Berater im Kopf machen. Automatisierbar? Teilweise. Aber die Mustererkennung ist genau das was LLMs gut können.
Umsetzung: Teil des MCP Servers. Claude bekommt die Findings + die Component-Liste und kann selbst die Einordnung machen.
2. Natural Language Rule Creation
"Alle unsere Produkt-Components müssen ein SKU-Feld haben."
Ein AI Layer übersetzt das in eine Bloktor Rule. Nicht in eine vollständige BloktorRuleDefinition mit TypeScript – das wäre fragil. Sondern in eine Config-Anpassung oder ein lokales Rule-Skeleton das ein Entwickler reviewed und fertigstellt.
User: "Produkt-Components brauchen immer ein SKU-Feld"
AI generiert:
→ bloktor-rules/require-product-sku.js (Rule-Skeleton)
→ Fügt zur bloktor.config.js hinzu: "local/require-product-sku": "error"
Umsetzung: Teil des Claude Code Skills. Der Agent schreibt die Rule, der Mensch reviewed.
3. Schema Architecture Advisor
"Wir bauen eine Rezept-Plattform. Wie sollten wir das in Storyblok aufbauen?"
Bloktor CLI kann das nicht beantworten – es prüft bestehende Setups. Aber Bloktor's Wissen über Best Practices (was gute Component-Hierarchien ausmacht, wie Felder konfiguriert sein sollten, welche Patterns sich bewährt haben) ist genau der Kontext den ein LLM braucht um eine sinnvolle Architektur-Empfehlung zu geben.
Das ist der Punkt wo der Best Practices Skill und der MCP Server zusammenkommen: Claude kennt die Regeln, hat Zugang zum existierenden Space, und kann eine Empfehlung geben die zum Kontext passt.
Umsetzung: MCP Server + Best Practices Skill. Claude nutzt beides.
4. Finding Explanations in Context
Bloktor CLI sagt: schema/no-untyped-bloks: page.body has no component whitelist
Ein AI Layer sagt: "Das body Feld in eurem page Component hat keine Whitelist. Das bedeutet Redakteure können aus allen 42 nestbaren Components wählen wenn sie Content in eine Seite einfügen. Basierend auf euren bestehenden Seiten werden eigentlich nur hero, text_block, image_gallery und cta_banner verwendet. Soll ich die Whitelist auf diese vier setzen?"
Der AI Layer nimmt das trockene Finding und reichert es an mit: Kontext (wie viele Components könnten gewählt werden), Impact (welche werden tatsächlich genutzt), und einer konkreten Handlungsempfehlung.
Umsetzung: MCP Server. Claude bekommt Finding + Component-Daten + optional Story-Daten und formuliert die Empfehlung.
5. Anomaly Detection (weiter gedacht)
Rules fangen bekannte Patterns. Aber manche Probleme sind Kombinationen die keine einzelne Rule abdeckt. Beispiel: Ein Space hat 3 Components die fast identisch sind – teaser, teaser_small, teaser_wide – die sich nur in einem Feld unterscheiden. Keine Rule sagt "du hast zu ähnliche Components." Aber ein LLM das die Schemas vergleicht, kann sagen: "Diese drei Components könnten wahrscheinlich einer sein mit einem variant Feld."
Das ist spekulativer. Aber es ist genau die Art von Beratung die Storyblok-Experten geben und die sich nicht gut in deterministische Rules packen lässt.
Umsetzung: Separater bloktor analyze Command oder MCP Tool das die Component-Liste an ein LLM gibt mit dem Prompt "finde Redundanzen, ungewöhnliche Patterns, Vereinfachungs-Möglichkeiten."
AI-Boundary zusammengefasst
| Aspekt | Braucht AI? | Warum / Warum nicht |
|--------|------------|-------------------|
| Rule-Ausführung | Nein | Muss deterministisch sein |
| Config-Validation | Nein | Schema-basiert |
| Score-Berechnung | Nein | Formel |
| Diff Engine | Nein | Strukturvergleich |
| Fix-Operationen | Nein | Definierte Transformationen |
| Space Profiling | Ja | Mustererkennung, Kontext-Einordnung |
| Finding Explanations | Ja | Kontext-Anreicherung, natürliche Sprache |
| Schema Architecture Advice | Ja | Kreativ, kontextabhängig |
| Natural Language Rule Creation | Ja | Übersetzung Intent → Code |
| Anomaly Detection | Ja | Muster die keine einzelne Rule abdeckt |
| Migration Script Erklärung | Ja | "Was macht dieses Script und warum" |
Die Grenze: Alles was reproduzierbar sein muss, bleibt deterministisch. Alles was Interpretation, Kontext oder Kommunikation braucht, profitiert von AI.
***Produktfamilie
┌─────────────────────────────────────────────────────┐
│                    bloktor (core)                     │
│                                                       │
│  Engine · Rules · Plugin API · Config · diagnose()    │
│                                                       │
└──────────┬──────────┬──────────┬──────────┬──────────┘
           │          │          │          │
     ┌─────┴────┐ ┌───┴───┐ ┌───┴───┐ ┌───┴────┐
     │  CLI     │ │ Skill │ │  MCP  │ │  App   │
     │          │ │       │ │Server │ │(macOS) │
     │ Terminal │ │Claude │ │Claude │ │ SwiftUI│
     │ CI/CD   │ │Code   │ │Desktop│ │ Native │
     │ Devs    │ │Cursor │ │claude │ │ Non-Dev│
     │         │ │Codex  │ │.ai    │ │ Teams  │
     └─────────┘ └───────┘ └───────┘ └────────┘
     deterministic ◄──────────────────► AI-enhanced
CLI und Skill sind rein deterministisch. Der MCP Server ist die Bridge – er liefert deterministische Daten an Claude, der sie mit AI anreichert. Die App ist primär deterministisch (zeigt Bloktor-Ergebnisse), könnte aber AI-Features einbauen (Anomaly Detection, Schema Advisor als optionaler Cloud-Service).
***Reihenfolge
Jetzt: Bloktor CLI (Phase 1)
Das Fundament. Ohne das existiert nichts anderes.
Dann: Bloktor Skill
Minimaler Aufwand. Eine SKILL.md Datei + die Reference Docs. Braucht nur dass das CLI existiert und --format json kann. Das fällt quasi als Nebenprodukt ab.
Dann: Bloktor MCP Server
Wraps die diagnose() API in MCP Tools. Mittelgroßer Aufwand, aber hoher Impact weil es Bloktor für Nicht-Entwickler öffnet.
Später: Bloktor App
Größter Aufwand (native Mac App). Macht erst Sinn wenn Core und MCP stabil sind und es eine Nutzerbasis gibt die nach einer GUI fragt.
Parallel: Best Practices Referenz-Docs
Die Reference Docs für den Skill sind gleichzeitig die Doku für die Rules und die Wissensbasis für den MCP Server. Einmal schreiben, dreimal nutzen.
***Namens- und Domain-Strategie
| Asset | Nutzung |
|-------|---------|
| bloktor auf npm | CLI Package (frei – sichern!) |
| bloktor-mcp auf npm | MCP Server Package |
| bloktor.dev | Docs, Landing Page |
| mcp.bloktor.dev | Remote MCP Endpoint |
| app.bloktor.dev | Mac App Download |
***Was das für synaigy bedeutet
Bloktor ist Open Source Tooling das synaigy als Storyblok-Experten positioniert. Die Rules sind die Expertise – kodifiziert, teilbar, nutzbar.
@synaigy/bloktor-config ist die öffentliche Manifestation davon was synaigy unter einem guten Storyblok-Setup versteht. Jedes Kundenprojekt läuft dagegen. Neue Teammitglieder lernen die Standards über die Rules statt über Confluence.
Der Skill und der MCP Server machen diese Expertise conversational zugänglich – für Kunden, für Partner, für die Community.
Die App wäre ein Produkt. Keine Agenturdienstleistung, sondern Software die für sich selbst steht. Das ist ein anderer Muskel, ein anderes Geschäftsmodell. Ob das Sinn macht, hängt davon ab wie groß die Storyblok-Community den Bedarf sieht. Die Open-Source-Teile testen das.
