import { minimatch } from "minimatch";

export type NamingConvention =
  | "snake_case"
  | "kebab-case"
  | "camelCase"
  | "PascalCase";

const CONVENTION_REGEX: Record<NamingConvention, RegExp> = {
  snake_case: /^[a-z][a-z0-9_]*$/,
  "kebab-case": /^[a-z][a-z0-9-]*$/,
  camelCase: /^[a-z][a-zA-Z0-9]*$/,
  PascalCase: /^[A-Z][a-zA-Z0-9]*$/
};

export function matchesNamingConvention(value: string, convention: NamingConvention): boolean {
  return CONVENTION_REGEX[convention].test(value);
}

export function normalizeConvention(value: unknown, fallback: NamingConvention): NamingConvention {
  if (
    value === "snake_case" ||
    value === "kebab-case" ||
    value === "camelCase" ||
    value === "PascalCase"
  ) {
    return value;
  }

  return fallback;
}

export function isIgnored(name: string, patterns: string[]): boolean {
  if (patterns.length === 0) {
    return false;
  }

  return patterns.some((pattern) =>
    minimatch(name, pattern, {
      dot: true,
      nocase: false
    })
  );
}
