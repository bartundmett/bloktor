# @bloktor/core

Core package for Bloktor.

Provides:

- rule engine
- built-in rules and presets plus plugin extension hooks
- reporters (`terminal`, `json`, `markdown`, `sarif`) and plugin-defined custom reporters
- Storyblok API client
- testing utilities for custom rules

## Install

```bash
npm install --save-dev @bloktor/core
```

## API usage

```ts
import { runCheck } from "@bloktor/core";

const result = await runCheck({
  spaceId: 12345,
  token: process.env.STORYBLOK_OAUTH_TOKEN
});
```

## Documentation

- Root docs index: https://github.com/bartundmett/bloktor/blob/main/docs/README.md
- Output contracts: https://github.com/bartundmett/bloktor/blob/main/docs/CONTRACTS.md
