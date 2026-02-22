export const STORYBLOK_REGIONS = ["eu", "us", "ca", "ap"] as const;

export type StoryblokRegion = (typeof STORYBLOK_REGIONS)[number];
export type TerminalOrJsonFormat = "terminal" | "json";

export function parseOptionalSpace(value: string | undefined): number | undefined {
  return parseOptionalPositiveInteger(value, "--space");
}

export function parseOptionalRegion(value: string | undefined): StoryblokRegion | undefined {
  if (!value) {
    return undefined;
  }

  const normalized = value.trim().toLowerCase();
  if (isStoryblokRegion(normalized)) {
    return normalized;
  }

  throw new Error(`--region must be one of: ${STORYBLOK_REGIONS.join("|")}. Received: ${value}`);
}

export function parseTerminalOrJsonFormat(value: string | undefined): TerminalOrJsonFormat {
  const format = (value ?? "terminal").trim().toLowerCase();

  if (format === "terminal" || format === "json") {
    return format;
  }

  throw new Error(`Unknown --format "${value}". Available: terminal, json`);
}

function parseOptionalPositiveInteger(value: string | undefined, flag: string): number | undefined {
  if (!value) {
    return undefined;
  }

  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0) {
    throw new Error(`${flag} must be a positive integer. Received: ${value}`);
  }

  return number;
}

function isStoryblokRegion(value: string): value is StoryblokRegion {
  return STORYBLOK_REGIONS.includes(value as StoryblokRegion);
}
