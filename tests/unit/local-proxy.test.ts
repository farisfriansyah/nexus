import { afterEach, describe, expect, it, vi } from "vitest";

type ProxyRequest = {
  headers: Headers;
  nextUrl: URL;
  cookies: { has: (name: string) => boolean };
  auth: null;
};

const mocks = vi.hoisted(() => ({ handler: null as null | ((request: ProxyRequest) => Response) }));
vi.mock("@/auth", () => ({
  auth: (handler: (request: ProxyRequest) => Response) => {
    mocks.handler = handler;
    return handler;
  }
}));
import "../../src/proxy";

function request(host: string): ProxyRequest {
  return {
    headers: new Headers({ host }),
    nextUrl: new URL(`http://${host}/analytics/reserved`),
    cookies: { has: () => false },
    auth: null
  };
}

describe("local development proxy", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("allows local requests and redirects other hosts without a session", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_LOCAL_BYPASS", "1");
    vi.stubEnv("AUTH_E2E_BYPASS", "");
    vi.stubEnv("AUTH_DEV_LOGIN", "");
    const handler = mocks.handler!;
    expect(handler(request("localhost:3000")).headers.get("x-middleware-next")).toBe("1");
    expect(handler(request("remote.example:3000")).headers.get("location")).toContain("/login");
    vi.stubEnv("NODE_ENV", "production");
    expect(handler(request("localhost:3000")).headers.get("location")).toContain("/login");
  });
});
