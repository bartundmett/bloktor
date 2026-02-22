# bloktor-config-recommended

Official recommended rule preset for Bloktor.

## Usage

```js
import { defineConfig } from "bloktor";
import recommended from "bloktor-config-recommended";

export default defineConfig({
  space: 12345,
  region: "eu",
  extends: [recommended]
});
```
