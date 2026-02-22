# bloktor-config-strict

Official strict rule preset for Bloktor.

## Usage

```js
import { defineConfig } from "bloktor";
import strict from "bloktor-config-strict";

export default defineConfig({
  space: 12345,
  region: "eu",
  extends: [strict]
});
```
