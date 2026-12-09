import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TravoLivePayload, TravoWeight } from "../../src/features/travo/schema";
import { Prisma } from "../../src/generated/prisma/client";

const mocks = vi.hoisted(() => ({
  states: new Map<string, { critical: boolean; awaitingNormal: boolean; observedAt: Date }>(),
  logs: [] as { action: string; target: string; details: { status: string } }[],
  failures: [] as Error[],
  attempts: 0,
  writes: 0,
  reads: 0,
  auditBatches: 0,
  auditFailure: null as Error | null
}));

vi.mock("@/features/indicator-thresholds/store", async () => {
  const { indicators: definitions } = await import("@/config/ops-eng/indicators");
  return { listIndicatorThresholds: async () => definitions.map(({ key, bands }) => ({ key, bands })) };
});

vi.mock("@/lib/db", () => ({
  getDb: () => ({
    $transaction: async (run: (tx: object) => Promise<void>) => {
      mocks.attempts += 1;
      const error = mocks.failures.shift();
      if (error) throw error;
      const previousStates = new Map(mocks.states);
      const previousLogCount = mocks.logs.length;
      try {
        return await run({
      $executeRaw: async (query: TemplateStringsArray, rows: { values: unknown[] }) => {
        mocks.writes += 1;
        const update = query.join("").includes("critical = VALUES(critical)");
        const stride = update ? 5 : 3;
        for (let index = 0; index < rows.values.length; index += stride) {
          const unit = rows.values[index] as number;
          const key = rows.values[index + 1] as string;
          const id = `${unit}:${key}`;
          if (update) {
            mocks.states.set(id, { critical: rows.values[index + 2] as boolean, awaitingNormal: rows.values[index + 3] as boolean, observedAt: rows.values[index + 4] as Date });
          } else if (!mocks.states.has(id)) {
            mocks.states.set(id, { critical: false, awaitingNormal: false, observedAt: rows.values[index + 2] as Date });
          }
        }
      },
      $queryRaw: async (_query: TemplateStringsArray, unit: number, keys: { values: string[] }) => {
        mocks.reads += 1;
        return keys.values.map((key) => ({ key, ...mocks.states.get(`${unit}:${key}`) }));
      },
      auditLog: {
        createMany: async ({ data }: { data: typeof mocks.logs }) => {
          mocks.auditBatches += 1;
          if (mocks.auditFailure) throw mocks.auditFailure;
          mocks.logs.push(...data);
        }
      },
        });
      } catch (error) {
        mocks.states.clear();
        previousStates.forEach((value, key) => mocks.states.set(key, value));
        mocks.logs.length = previousLogCount;
        throw error;
      }
    }
  })
}));

import { recordTravoAlertTransitions } from "../../src/features/travo/alert-log";

function payload(unit: number, voltage: number | string, timestamp: string): TravoLivePayload {
  const phase = { v: 234, i: 100, kw: 0, pf: 1, vl: 0, vbar: 0, ibar: 0 };
  const weight: TravoWeight = {
    energy: 0, pt: 0, pft: 0.95, freq: 50, dem: 0,
    l1: { ...phase, v: voltage }, l2: phase, l3: phase,
    Zpt: 0, Zqt: 0, Zst: 0, imbalance: 0
  };
  return { unit, machineId: "test", port: "1234", timestamp, rawWeight: weight, processedWeight: weight };
}

describe("Travo alert audit", () => {
  beforeEach(() => {
    mocks.states.clear();
    mocks.logs.length = 0;
    mocks.failures.length = 0;
    mocks.attempts = 0;
    mocks.writes = 0;
    mocks.reads = 0;
    mocks.auditBatches = 0;
    mocks.auditFailure = null;
  });

  it("batches all indicators and transitions into a few database operations", async () => {
    const time = Date.parse("2026-11-20T06:00:00Z");
    const reading = payload(1, 224, new Date(time).toISOString());
    reading.processedWeight.l2.v = 224;
    await recordTravoAlertTransitions(reading, time);
    expect(mocks.writes).toBe(2);
    expect(mocks.reads).toBe(1);
    expect(mocks.auditBatches).toBe(1);
    expect(mocks.logs.filter(({ action }) => action === "alert.critical").map(({ target }) => target)).toEqual(expect.arrayContaining([
      "travo:1:panel.phase.r.voltage", "travo:1:panel.phase.s.voltage"
    ]));
  });

  it("rolls back states when writing the batch of alerts fails", async () => {
    const time = Date.parse("2026-11-20T06:00:00Z");
    const failure = new Error("audit write failed");
    mocks.auditFailure = failure;
    await expect(recordTravoAlertTransitions(payload(1, 224, new Date(time).toISOString()), time)).rejects.toBe(failure);
    expect(mocks.states.size).toBe(0);
    expect(mocks.logs).toHaveLength(0);
  });

  it("records transitions once per unit, including return to warning and re-entry", async () => {
    const time = Date.parse("2026-11-20T06:00:00Z");
    const at = (seconds: number) => new Date(time + seconds * 1000).toISOString();
    await recordTravoAlertTransitions(payload(4, 224, at(0)), time);
    await recordTravoAlertTransitions(payload(4, 224, at(0)), time);
    await recordTravoAlertTransitions(payload(1, 224, at(1)), time + 1000);
    await recordTravoAlertTransitions(payload(4, 228, at(2)), time + 2000);
    await recordTravoAlertTransitions(payload(4, 224, at(3)), time + 3000);
    await recordTravoAlertTransitions(payload(4, 228, at(4)), time + 4000);
    await recordTravoAlertTransitions(payload(4, 234, at(5)), time + 5000);
    await recordTravoAlertTransitions(payload(4, 234, at(6)), time + 6000);
    expect(mocks.logs.map(({ action, target, details }) => [action, target, details.status])).toEqual([
      ["alert.critical", "travo:4:panel.phase.r.voltage", "critical"],
      ["alert.critical", "travo:1:panel.phase.r.voltage", "critical"],
      ["alert.exit", "travo:4:panel.phase.r.voltage", "warning"],
      ["alert.critical", "travo:4:panel.phase.r.voltage", "critical"],
      ["alert.exit", "travo:4:panel.phase.r.voltage", "warning"],
      ["alert.normal", "travo:4:panel.phase.r.voltage", "on_target"]
    ]);
  });

  it("records normal immediately when a critical reading recovers directly", async () => {
    const time = Date.parse("2026-11-20T06:00:00Z");
    await recordTravoAlertTransitions(payload(1, 224, new Date(time).toISOString()), time);
    await recordTravoAlertTransitions(payload(1, 234, new Date(time + 1000).toISOString()), time + 1000);
    expect(mocks.logs.map(({ action }) => action)).toEqual(["alert.critical", "alert.exit", "alert.normal"]);
  });

  it("does not treat stale or out-of-order data as recovery", async () => {
    const time = Date.parse("2026-11-20T06:00:00Z");
    const latest = new Date(time).toISOString();
    await recordTravoAlertTransitions(payload(1, 224, latest), time);
    await recordTravoAlertTransitions(payload(1, 234, new Date(time - 1000).toISOString()), time);
    await recordTravoAlertTransitions(payload(1, 234, latest), time);
    await recordTravoAlertTransitions(payload(1, "N/A", new Date(time + 1000).toISOString()), time + 1000);
    await recordTravoAlertTransitions(payload(1, 234, latest), time + 31_000);
    expect(mocks.logs).toHaveLength(1);
    expect(mocks.states.get("1:panel.phase.r.voltage")?.critical).toBe(true);
  });

  it("retries a MariaDB deadlock and records the transition once", async () => {
    mocks.failures.push(new Prisma.PrismaClientKnownRequestError("deadlock", {
      code: "P2010",
      clientVersion: "test",
      meta: { driverAdapterError: { cause: { kind: "TransactionWriteConflict" } } }
    }));
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const time = Date.parse("2026-11-20T06:00:00Z");
      await recordTravoAlertTransitions(payload(1, 224, new Date(time).toISOString()), time);
      expect(mocks.attempts).toBe(2);
      expect(mocks.logs.map(({ action }) => action)).toEqual(["alert.critical"]);
      expect(warning).toHaveBeenCalledOnce();
    } finally {
      warning.mockRestore();
    }
  });

  it("propagates unrelated errors without retrying", async () => {
    const error = new Error("database unavailable");
    mocks.failures.push(error);
    const time = Date.parse("2026-11-20T06:00:00Z");
    await expect(recordTravoAlertTransitions(payload(1, 224, new Date(time).toISOString()), time)).rejects.toBe(error);
    expect(mocks.attempts).toBe(1);
  });

  it("stops retrying after three failed transactions", async () => {
    const error = new Prisma.PrismaClientKnownRequestError("deadlock", { code: "P2034", clientVersion: "test" });
    mocks.failures.push(error, error, error);
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const time = Date.parse("2026-11-20T06:00:00Z");
      await expect(recordTravoAlertTransitions(payload(1, 224, new Date(time).toISOString()), time)).rejects.toBe(error);
      expect(mocks.attempts).toBe(3);
    } finally {
      warning.mockRestore();
    }
  });
});
