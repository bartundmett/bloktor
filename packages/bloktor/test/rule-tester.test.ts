import { describe } from "vitest";

import { RuleTester } from "../src/testing/rule-tester.js";
import requireFieldDescriptionRule from "../src/rules/schema/require-field-description.js";

const tester = new RuleTester(requireFieldDescriptionRule, "schema/require-field-description");

describe("RuleTester", () => {
  tester.valid([
    {
      name: "passes when field descriptions exist",
      components: [
        {
          name: "article",
          schema: {
            body: { type: "richtext", pos: 0, description: "Article body" },
          },
        },
      ],
    },
  ]);

  tester.invalid([
    {
      name: "fails when field descriptions are missing",
      components: [
        {
          name: "article",
          schema: {
            body: { type: "richtext", pos: 0 },
          },
        },
      ],
      expectedFindings: [{ message: /missing a description/i, severity: "warn" }],
    },
  ]);
});
