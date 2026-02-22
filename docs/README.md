# Bloktor Documentation

Bloktor is a Storyblok quality and governance toolkit:

- lint Storyblok spaces with built-in and custom rules
- diff space schemas and track drift over time
- auto-fix selected findings
- run locally, in CI, and from programmatic APIs

This repository is a monorepo with shared core logic for:

- the CLI package (`bloktor`)
- reusable core APIs (`@bloktor/core`)
- future products like the macOS app (`/apps/macos`)

## Documentation map

- [Getting started](./getting-started.md): install, initialize config, run first checks
- [Configuration](./configuration.md): config file formats, fields, merge behavior, examples
- [Extensions](./extensions.md): writing custom rules, plugins, and shareable configs
- [Workflows](./workflows.md): practical local + CI usage patterns

## Related references

- [Root README](../README.md): monorepo and package overview
- [Output contracts](./CONTRACTS.md): machine-readable schema compatibility policy
- [Release process](./RELEASING.md): publish and release workflows
- [Concept docs (internal)](../concept/): working notes and vision artifacts
