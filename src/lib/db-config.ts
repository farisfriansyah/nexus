const DEFAULT_CONNECT_TIMEOUT_MS = 15_000;
const DEFAULT_ACQUIRE_TIMEOUT_MS = 20_000;

export function databaseConnectionUrl(connectionString: string): string {
  const url = new URL(connectionString);
  if (!url.searchParams.has("connectTimeout")) {
    url.searchParams.set("connectTimeout", String(DEFAULT_CONNECT_TIMEOUT_MS));
  }
  if (!url.searchParams.has("acquireTimeout")) {
    url.searchParams.set("acquireTimeout", String(DEFAULT_ACQUIRE_TIMEOUT_MS));
  }
  return url.toString();
}
