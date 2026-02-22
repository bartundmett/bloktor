export function sanitizeErrorMessage(
  error: unknown,
  secrets: Array<string | null | undefined> = [],
): string {
  const raw = error instanceof Error ? error.message : String(error);
  return redactSecrets(raw, secrets);
}

export function redactSecrets(
  input: string,
  secrets: Array<string | null | undefined> = [],
): string {
  let output = input;

  for (const secret of secrets) {
    if (!secret || secret.length < 4) {
      continue;
    }

    output = output.split(secret).join("[REDACTED]");
  }

  output = output.replace(/(Bearer\s+)[^\s"'`]+/gi, "$1[REDACTED]");
  output = output.replace(
    /(["']?(?:authorization|token)["']?\s*[:=]\s*["']?)([^"'\s,}]+)/gi,
    "$1[REDACTED]",
  );
  output = output.replace(/([?&](?:token|authorization)=)([^&\s]+)/gi, "$1[REDACTED]");

  return output;
}
