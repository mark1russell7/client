/**
 * `ApiStorage` against a server that loses answers, gives wrong answers and does not know each
 * procedure. The operations against the real collection procedures are in `contract.test.ts` and
 * `storage.test.ts`.
 */

import { afterEach, describe, expect, it } from "vitest";
import { fakeClock } from "@mark1russell7/service/testing";
import { ms, type Client, type Method } from "@procedures/client";
import type { CallOptions } from "@procedures/client/client";
import { ApiStorage, type ApiStorageOptions } from "./api.js";

interface Item {
  readonly n: number;
}

/** One call that the server got. */
interface Received {
  readonly operation: string;
  readonly payload: Record<string, unknown>;
  readonly options: CallOptions<unknown>;
}

const failure = (code: string, retryable: boolean, more: object = {}): Error => Object.assign(new Error(code), { code, retryable, ...more });
const conflict = (...conflicts: object[]): Error => failure("VERSION_CONFLICT", false, { conflicts });

/** A storage on a server that answers each call with the next step of the script: an error, a function or a value. */
function serverOf(script: readonly unknown[], options: ApiStorageOptions = { collection: "x" }): { api: ApiStorage<Item>; received: Received[] } {
  const received: Received[] = [];
  const client = {
    call: async (method: Method, payload: Record<string, unknown>, callOptions: CallOptions<unknown>) => {
      const step = script[Math.min(received.length, script.length - 1)];
      received.push({ operation: method.operation, payload, options: callOptions });
      if (step instanceof Error) throw step;
      return typeof step === "function" ? (step as () => unknown)() : step;
    },
  } as unknown as Client;
  return { api: new ApiStorage<Item>(client, { retryDelay: ms(0), ...options }), received };
}

const LOST = failure("NETWORK_ERROR", true);

describe("ApiStorage after an attempt that lost its answer", () => {
  it("a conflict with the own item is no conflict", async () => {
    const own = conflict({ id: "a", expected: "v1", found: true, value: { n: 2 }, version: "v2" });
    const { api, received } = serverOf([LOST, own]);
    await api.set("a", { n: 2 }, { expectedVersion: "v1" });
    expect(received).toHaveLength(2);
  });

  it("a conflict with an item of another writer stays a conflict", async () => {
    const other = conflict({ id: "a", expected: "v1", found: true, value: { n: 9 }, version: "v2" });
    await expect(serverOf([LOST, other]).api.set("a", { n: 2 }, { expectedVersion: "v1" })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    const gone = conflict({ id: "a", expected: "v1", found: false, version: null });
    await expect(serverOf([LOST, gone]).api.set("a", { n: 2 }, { expectedVersion: "v1" })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  });

  it("a conflict of the first attempt stays a conflict, also with the same value", async () => {
    const same = conflict({ id: "a", expected: "v1", found: true, value: { n: 2 }, version: "v2" });
    await expect(serverOf([same]).api.set("a", { n: 2 }, { expectedVersion: "v1" })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    // The server did not start the first attempt
    await expect(serverOf([failure("RATE_LIMITED", true), same]).api.set("a", { n: 2 }, { expectedVersion: "v1" })).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
    });
  });

  it("a batch worked when the server has each of its values", async () => {
    const own = conflict({ id: "a", expected: "v1", found: true, value: { n: 2 }, version: "v2" });
    const items: Array<[string, Item]> = [["a", { n: 2 }], ["b", { n: 3 }]];
    const expectedVersions = [["a", "v1"]] as const;
    const { api, received } = serverOf([LOST, own, { a: { n: 2 }, b: { n: 3 } }]);
    await api.setBatch(items, { expectedVersions });
    expect(received.map(({ operation }) => operation)).toEqual(["setBatch", "setBatch", "getBatch"]);
    for (const read of [{ a: { n: 2 } }, { a: { n: 2 }, b: { n: 4 } }, failure("FORBIDDEN", false)]) {
      await expect(serverOf([LOST, own, read]).api.setBatch(items, { expectedVersions })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    }
  });

  it("a delete gives true for an item that is gone, and false when the server never had it", async () => {
    expect(await serverOf([LOST, false]).api.delete("a")).toBe(true);
    const gone = conflict({ id: "a", expected: "v1", found: false, version: null });
    expect(await serverOf([LOST, gone]).api.delete("a", { expectedVersion: "v1" })).toBe(true);
    expect(await serverOf([false]).api.delete("a")).toBe(false);
    expect(await serverOf([failure("RATE_LIMITED", true), false]).api.delete("a")).toBe(false);
    const changed = conflict({ id: "a", expected: "v1", found: true, value: { n: 9 }, version: "v2" });
    await expect(serverOf([LOST, changed]).api.delete("a", { expectedVersion: "v1" })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  });
});

describe("ApiStorage: the attempts", () => {
  it("refuses a number of attempts that is no number of attempts", () => {
    for (const retry of [Number.NaN, -1, 1.5]) expect(() => serverOf([0], { collection: "x", retry })).toThrow(RangeError);
  });

  it("the client inside gets one attempt and the signal of the call", async () => {
    const controller = new AbortController();
    const { api, received } = serverOf([() => new Promise(() => undefined)], { collection: "x", signal: controller.signal });
    const size = api.size();
    expect(received[0]!.options.context).toEqual({ retry: { maxAttempts: 1 } });
    expect(received[0]!.options.signal?.aborted).toBe(false);
    controller.abort();
    expect(received[0]!.options.signal?.aborted).toBe(true);
    await expect(size).rejects.toMatchObject({ code: "ABORTED", retryable: true, message: "collections.x.size was aborted" });
  });

  it("a time-out has the code TIMEOUT, and the remote call gets its signal", async () => {
    const clock = fakeClock();
    const { api, received } = serverOf([() => new Promise(() => undefined)], { collection: "x", timeout: ms(20), clock });
    const failed = expect(api.size()).rejects.toMatchObject({ code: "TIMEOUT", retryable: false, message: "collections.x.size timed out after 20 ms" });
    await clock.advance(20);
    await failed;
    expect(received.map(({ options }) => options.signal?.aborted)).toEqual([true]);
  });

  describe("without an unhandled rejection", () => {
    const unhandled: unknown[] = [];
    const keep = (reason: unknown): void => void unhandled.push(reason);
    const others = process.listeners("unhandledRejection");
    afterEach(() => {
      process.off("unhandledRejection", keep);
      for (const other of others) process.on("unhandledRejection", other);
    });

    it("a signal that is aborted already starts no call", async () => {
      process.removeAllListeners("unhandledRejection");
      process.on("unhandledRejection", keep);
      const { api, received } = serverOf([failure("FORBIDDEN", false)], { collection: "x", signal: AbortSignal.abort() });
      await expect(api.size()).rejects.toMatchObject({ code: "ABORTED" });
      // A signal that aborts while the call starts
      const controller = new AbortController();
      const late = serverOf([() => (controller.abort(), Promise.reject(new Error("late")))], { collection: "x", signal: controller.signal });
      await expect(late.api.size()).rejects.toMatchObject({ code: "ABORTED" });
      await new Promise((resolve) => setTimeout(resolve, 5));
      expect(received).toHaveLength(0);
      expect(unhandled).toEqual([]);
    });
  });

  it("close() ends the wait before a retry, and an attempt that runs gets no retry", async () => {
    const clock = fakeClock();
    const waiting = serverOf([LOST], { collection: "x", retryDelay: ms(100), retryJitter: 0, clock });
    const write = expect(waiting.api.set("a", { n: 1 })).rejects.toBe(LOST);
    await clock.advance(10);
    await waiting.api.close();
    await write;
    expect(clock.pending).toBe(0);
    expect(waiting.received).toHaveLength(1);

    let fail: (error: Error) => void = () => undefined;
    const running = serverOf([() => new Promise((_resolve, reject) => (fail = reject))], { collection: "x", clock });
    const second = expect(running.api.set("a", { n: 1 })).rejects.toBe(LOST);
    await running.api.close();
    fail(LOST);
    await second;
    expect(running.received).toHaveLength(1);
  });
});

describe("ApiStorage: the answers of the server", () => {
  it("a wrong answer is an error, not NaN or false", async () => {
    for (const wrong of ["3", null, -1, 1.5, {}]) {
      await expect(serverOf([wrong]).api.size()).rejects.toThrow("collections.x.size did not return a count");
      await expect(serverOf([wrong]).api.deleteBatch(["a"])).rejects.toThrow("collections.x.deleteBatch did not return a count");
      await expect(serverOf([wrong]).api.has("a")).rejects.toThrow("collections.x.has did not return true or false");
      await expect(serverOf([wrong]).api.delete("a")).rejects.toThrow("collections.x.delete did not return true or false");
    }
    await expect(serverOf([[1]]).api.getBatch(["a"])).rejects.toThrow("collections.x.getBatch did not return an object of items");
  });

  it("a write of a custom service can have another output", async () => {
    expect(await serverOf([undefined], { service: "users" }).api.delete("a")).toBe(false);
    expect(await serverOf([2], { service: "users" }).api.deleteBatch(["a", "b"])).toBe(2);
  });

  it("getChangesSince() refuses each wrong part of the answer", async () => {
    const right = { version: "3", full: false, changed: [{ id: "a", value: { n: 1 } }], deleted: ["b"] };
    expect(await serverOf([right]).api.getChangesSince("1")).toEqual({ version: "3", full: false, changed: [["a", { n: 1 }]], deleted: ["b"] });
    const wrong = [null, 7, { ...right, version: 3 }, { ...right, full: "no" }, { ...right, changed: {} }, { ...right, changed: [["a", 1]] }, { ...right, deleted: null }, { ...right, deleted: [1] }];
    for (const answer of wrong) await expect(serverOf([answer]).api.getChangesSince("1")).rejects.toThrow(/collections\.x\.changes did not return/);
  });

  it("getBatch() gives the items in the order of the ids", async () => {
    const answer = { "10": { n: 10 }, "2": { n: 2 }, b: { n: 0 } };
    expect([...(await serverOf([answer]).api.getBatch(["b", "10", "missing", "2"])).keys()]).toEqual(["b", "10", "2"]);
  });

  it("getMetadata() names the type, the size and the service", async () => {
    expect(await serverOf([4], { collection: "x", version: "v1" }).api.getMetadata()).toEqual({
      type: "api",
      size: 4,
      stats: { service: "collections.x", version: "v1", timeout: 30000 },
    });
  });

  it("asks again after a minute for a procedure that the server did not know", async () => {
    const clock = fakeClock();
    const missing = failure("NOT_FOUND", false);
    const entries = [{ id: "a", value: { n: 1 } }];
    const ids = serverOf([missing, entries, entries, ["a", "b"]], { collection: "x", clock });
    expect(await ids.api.getIds()).toEqual(["a"]);
    expect(await ids.api.getIds()).toEqual(["a"]);
    await clock.advance(60_000);
    expect(await ids.api.getIds()).toEqual(["a", "b"]);
    expect(ids.received.map(({ operation }) => operation)).toEqual(["ids", "entries", "entries", "ids"]);

    const find = serverOf([missing, entries, entries, entries], { collection: "x", clock });
    for (let count = 0; count < 2; count++) expect(await find.api.query({ n: 1 })).toEqual([["a", { n: 1 }]]);
    await clock.advance(60_000);
    expect(await find.api.query({ n: 1 }, { limit: 1 })).toEqual([["a", { n: 1 }]]);
    expect(find.received.map(({ operation }) => operation)).toEqual(["find", "entries", "entries", "find"]);
  });

  it("a batch sends the expected version of each item, and refuses an id that it does not write", async () => {
    const items = Array.from({ length: 300 }, (_, n): [string, Item] => [`id${n}`, { n }]);
    const { api, received } = serverOf([null]);
    await api.setBatch(items, { expectedVersions: items.map(([id]) => [id, null] as const) });
    expect((received[0]!.payload["items"] as Array<{ expectedVersion?: null }>).every((item) => item.expectedVersion === null)).toBe(true);
    await expect(api.setBatch([["a", { n: 1 }]], { expectedVersions: [["b", "v1"]] })).rejects.toThrow(TypeError);
  });
});
