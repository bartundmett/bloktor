import { builtInPlugin } from "bloktor";

const strict = builtInPlugin.configs?.strict ?? {
  rules: {},
};

export default strict;
