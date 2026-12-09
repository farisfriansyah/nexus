import { describe, expect, it } from "vitest";
import { databaseConnectionUrl } from "../../src/lib/db-config";

describe("database connection settings", () => {
  it("allows slow connections and enough time for pool acquisition by default", () => {
    const url = new URL(databaseConnectionUrl("mysql://user:p%40ss@db.example:3306/plant?connectionLimit=4"));
    expect(url.searchParams.get("connectTimeout")).toBe("15000");
    expect(url.searchParams.get("acquireTimeout")).toBe("20000");
    expect(url.searchParams.get("connectionLimit")).toBe("4");
    expect(url.password).toBe("p%40ss");
    expect(url.pathname).toBe("/plant");
  });

  it("preserves explicitly configured connection and acquisition timeouts", () => {
    const url = new URL(databaseConnectionUrl("mysql://user:pass@db.example/plant?connectTimeout=8000&acquireTimeout=12000"));
    expect(url.searchParams.get("connectTimeout")).toBe("8000");
    expect(url.searchParams.get("acquireTimeout")).toBe("12000");
  });

  it("sets only the missing timeout when one is configured", () => {
    const url = new URL(databaseConnectionUrl("mysql://user:pass@db.example/plant?acquireTimeout=9000"));
    expect(url.searchParams.get("connectTimeout")).toBe("15000");
    expect(url.searchParams.get("acquireTimeout")).toBe("9000");
  });

  it("rejects malformed connection URLs", () => {
    expect(() => databaseConnectionUrl("not a url")).toThrow();
  });
});
