import { afterEach, describe, expect, it, vi } from "vitest";
import { createQueryClient } from "../../src/components/providers/query-provider";
import { errorDetails } from "../../src/lib/error-log";
import { onRequestError } from "../../src/instrumentation";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("error logging", () => {
  it("reports useful error codes without including messages, credentials, or arbitrary thrown values", () => {
    const error = Object.assign(new Error("password=secret"), { code: "P2039", digest: "12345" });
    expect(errorDetails(error)).toEqual({ name: "Error", code: "P2039", digest: "12345" });
    expect(errorDetails({ password: "secret", code: "secret" })).toEqual({ name: "UnknownError" });
  });

  it("logs server route context without request headers or query parameters", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await onRequestError(
      new Error("secret"),
      { method: "GET", path: "/api/private?token=secret", headers: { authorization: "secret" } },
      { routerKind: "App Router", routePath: "/api/private", routeType: "route", renderSource: undefined, revalidateReason: undefined }
    );
    expect(log).toHaveBeenCalledOnce();
    expect(log.mock.calls[0]?.[1]).toMatchObject({ method: "GET", route: "/api/private", type: "route", name: "Error" });
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret");
  });

  it("logs failed queries and mutations after retries without leaking query data", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const client = createQueryClient();
    const error = new Error("secret");
    await expect(client.fetchQuery({ queryKey: ["notifications", "secret"], queryFn: () => Promise.reject(error), retry: false })).rejects.toThrow();
    const mutation = client.getMutationCache().build(client, { mutationFn: () => Promise.reject(error) });
    await expect(mutation.execute(undefined)).rejects.toThrow();
    expect(log).toHaveBeenCalledTimes(2);
    expect(log.mock.calls[0]?.[0]).toContain("notifications");
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret");
    client.clear();
  });

  it("logs uncaught browser errors and rejections without blocking their default handling", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const target = new EventTarget();
    vi.stubGlobal("window", target);
    vi.resetModules();
    await import("../../src/instrumentation-client");
    const errorEvent = new Event("error", { cancelable: true });
    Object.defineProperty(errorEvent, "error", { value: new TypeError("secret") });
    const rejectionEvent = new Event("unhandledrejection", { cancelable: true });
    Object.defineProperty(rejectionEvent, "reason", { value: new Error("secret") });
    expect(target.dispatchEvent(errorEvent)).toBe(true);
    expect(target.dispatchEvent(rejectionEvent)).toBe(true);
    expect(log).toHaveBeenCalledTimes(2);
    expect(log.mock.calls[0]?.[1]).toMatchObject({ name: "TypeError", time: expect.any(String) });
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret");
  });
});
