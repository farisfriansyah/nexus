const errorNames = new Set([
  "Error", "TypeError", "RangeError", "ReferenceError", "SyntaxError",
  "AbortError", "TimeoutError", "PrismaClientKnownRequestError",
  "PrismaClientInitializationError", "PrismaClientUnknownRequestError"
]);

export function errorDetails(error: unknown): { name: string; code?: string; digest?: string } {
  const name = error instanceof Error && errorNames.has(error.name) ? error.name : "UnknownError";
  const details: { name: string; code?: string; digest?: string } = { name };
  if (typeof error === "object" && error !== null) {
    if ("code" in error && typeof error.code === "string" && /^(?:P\d{4}|E[A-Z_]{2,30})$/.test(error.code)) details.code = error.code;
    if ("digest" in error && typeof error.digest === "string" && /^\d{1,20}$/.test(error.digest)) details.digest = error.digest;
  }
  return details;
}

export function logError(context: string, error: unknown): void {
  console.error(`[error] ${context}`, { time: new Date().toISOString(), ...errorDetails(error) });
}
