/** The tests of the etcd adapter on a server in memory: the contract, the model, the leases, the watch, and the writes that it refuses. */

import { rejects } from "@mark1russell7/rigor-testkit";
import { describe, expect, it, vi } from "vitest";
import { tableOf } from "../../test/capability-table.js";
import { fakeEtcd } from "../../test/fake-etcd.js";
import { followsModel } from "../../test/key-records.js";
import { openDatastore, type EntryChange } from "../contract/index.js";
import { describeAdapterContract } from "../testing/index.js";
import { SHAPES_CATALOG } from "../testing/shape-proofs.js";
import { etcdAdapter, etcdRecords, type EtcdAdapterOptions } from "./index.js";

/** An address with a planted secret. */
const SECRET = "secret7f3a";
const url = `http://root:${SECRET}@etcd.test:2379/`;

/** The clock of the servers of this file. A case moves it. */
let time = 0;

describeAdapterContract(
  "etcdAdapter",
  {
    create: () => etcdAdapter({ url, fetch: fakeEtcd(() => time).fetch, writes: true }),
    pass: async (ms) => void (time += ms),
    table: tableOf("etcd"),
  },
  { describe, it },
);

/** This function opens a datastore on a server in memory. */
function open(options: Partial<EtcdAdapterOptions> = {}) {
  const server = fakeEtcd(() => time);
  return { server, store: openDatastore({ catalog: SHAPES_CATALOG, adapter: etcdAdapter({ url, fetch: server.fetch, writes: true, ...options }) }) };
}

describe("the keys in etcd", () => {
  it("give the answers of the model", async () => {
    await followsModel(() => {
      let now = 0;
      return { records: etcdRecords({ url, fetch: fakeEtcd(() => now).fetch }, "k/"), pass: (ms) => void (now += ms) };
    });
  });

  it("refuse each write before a request, until the option writes is true", async () => {
    const { server, store } = open({ writes: undefined });
    const keys = store.keySpace("cache");
    for (const call of [() => keys.set("a", 1), () => keys.delete("a"), () => keys.add("a", 1)]) expect(await rejects(call, "a write")).toMatchObject({ code: "READ_ONLY", message: expect.stringContaining("The option writes of the etcd adapter is not true.") });
    expect(server.log).toEqual([]);
    expect(await keys.get("a")).toBeUndefined();
  });

  it("have the start of the option, and send the headers of the option", async () => {
    const { server, store } = open({ prefixOf: ({ stored }) => `/app/${stored}/`, headers: { authorization: "t1" } });
    await store.keySpace("cache").set("é", { n: 1 });
    expect(server.log.at(-1)).toMatchObject({ path: "/v3/kv/txn", headers: { authorization: "t1" }, body: { success: [{ request_put: { key: Buffer.from("/app/s-cache/é").toString("base64") } }] } });
  });

  it("end the lease of a write that has a conflict", async () => {
    const { server, store } = open();
    const keys = store.keySpace("cache");
    await keys.set("a", 1, { seconds: 1.2 });
    expect(server.log[0]!.body).toEqual({ TTL: "2" });
    expect(await rejects(() => keys.set("a", 2, { seconds: 9, expectedVersion: null }), "a conflict")).toMatchObject({ code: "VERSION_CONFLICT" });
    expect(server.leases()).toBe(1);
  });

  it("tell a fault with no address and no text of the answer", async () => {
    const { server, store } = open();
    const keys = store.keySpace("cache");
    const cases = [
      [() => ({ status: 503, text: SECRET }), "The etcd server refused /v3/kv/range with the status 503", "STORE_TIMEOUT"],
      [() => ({ status: 502, text: SECRET }), "The etcd server refused /v3/kv/range with the status 502", "STORE_CUT"],
      [() => ({ status: 200, text: `${SECRET} {` }), "The etcd server ended its answer to /v3/kv/range", "STORE_CUT"],
      [() => ({ status: 200, text: "" }), "The etcd server ended its answer to /v3/kv/range", "STORE_CUT"],
      [
        () => {
          throw new Error(`connect ${url}`);
        },
        "The etcd server gave no answer to /v3/kv/range",
        "STORE_CUT",
      ],
      [
        () => {
          throw new TypeError("fetch failed", { cause: Object.assign(new Error(`connect ECONNREFUSED ${url}`), { code: "ECONNREFUSED", syscall: "connect" }) });
        },
        "The etcd server gave no answer to /v3/kv/range",
        "STORE_UNREACHABLE",
      ],
    ] as const;
    for (const [fault, message, code] of cases) {
      server.faults.push(fault);
      const error = await rejects(() => keys.get("a"), message);
      expect(error).toMatchObject({ name: "StoreFault", code, changed: "nothing", retryable: true, cause: { message } });
      const { cause } = error as { readonly cause: Error };
      expect(JSON.stringify([String(error), (error as Error).stack, cause, String(cause), cause.stack, cause.cause])).not.toContain(SECRET);
    }
    // An answer with a different status is not a fault of the connection.
    server.faults.push(() => ({ status: 401, text: SECRET }));
    const refused = await rejects(() => keys.get("a"), "a refused request");
    expect(refused).toMatchObject({ name: "Error", message: "The etcd server refused /v3/kv/range with the status 401" });
    expect(refused).not.toHaveProperty("code");
  });
});

describe("the feed of etcd", () => {
  it("gives a fault of the first start to the caller, and does not start again", async () => {
    const { server, store } = open();
    for (const text of ['{"error":{"code":7}}', ""]) {
      server.faults.push(() => ({ status: 200, text }));
      expect(await rejects(() => store.keySpace("cache").observe(() => undefined), "a watch")).toBeInstanceOf(Error);
    }
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(server.log).toHaveLength(2);
  });

  it("gives each change of a cut one time, also when the server refuses the next start", async () => {
    const { server, store } = open();
    const keys = store.keySpace("cache");
    const seen: EntryChange[] = [];
    await keys.observe((change) => seen.push(change));
    await keys.set("a", 1);
    await vi.waitFor(() => expect(seen).toHaveLength(1));
    server.cut();
    server.faults.push(() => ({ status: 200, text: '{"result":{"header":{"revision":"2"},"created":true}}\n{"error":{"code":14}}' }));
    // The next start gets the fault, so these writes wait for the start after it.
    await vi.waitFor(() => expect(server.faults).toHaveLength(0), { timeout: 3_000 });
    await keys.set("b", 1);
    await keys.delete("b");
    await vi.waitFor(() => expect(seen.map(({ type, name }) => `${type} ${name}`)).toEqual(["set a", "set b", "delete b"]), { timeout: 3_000 });
    await store.close();
  });

  it("goes on from the oldest revision when the server removed the older ones, and ends with the adapter", async () => {
    const { server, store } = open();
    const keys = store.keySpace("cache");
    const seen: EntryChange[] = [];
    await keys.observe((change) => seen.push(change));
    server.cut();
    await keys.set("lost", 1);
    await keys.set("last", 1);
    server.compact();
    await vi.waitFor(() => expect(server.log.filter(({ path }) => path === "/v3/watch")).toHaveLength(3), { timeout: 4_000 });
    await keys.set("a", 1);
    await vi.waitFor(() => expect(seen.at(-1)).toEqual({ type: "set", name: "a" }));
    await store.close();
    // A different program writes to the same server.
    await etcdRecords({ url, fetch: server.fetch }, "ctr-cache00000/").write("late", "1", {});
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(seen.at(-1)).toEqual({ type: "set", name: "a" });
    expect(server.log.filter(({ path }) => path === "/v3/watch")).toHaveLength(3);
  });
});

describe("a text on an etcd server", () => {
  /** This function opens a store whose host gives the right to the texts. */
  const texts = (options: Partial<EtcdAdapterOptions> = {}) => {
    const server = fakeEtcd(() => time);
    return { server, store: openDatastore({ catalog: SHAPES_CATALOG, adapter: etcdAdapter({ url, fetch: server.fetch, writes: true, ...options }), native: { writes: true, record: () => undefined } }) };
  };
  const ALL = '{"key": "$1", "range_end": "$2"}';

  it("reads the keys of a range at the path of a range only, with the limit of the call", async () => {
    const { server, store } = texts();
    const keys = store.keySpace("cache");
    for (const name of ["a", "é", "z"]) await keys.set(name, { name });
    const start = "ctr-cache00000/";
    server.log.length = 0;
    const { rows, more } = await store.native.read(ALL, { values: [start, "ctr-cache000000"], limit: 2 });
    expect({ rows, more }).toEqual({ rows: [{ key: `${start}a`, value: '{"name":"a"}', mod_revision: 2 }, { key: `${start}z`, value: '{"name":"z"}', mod_revision: 4 }], more: true });
    expect(server.log.map(({ path, body }) => [path, body["limit"]])).toEqual([["/v3/kv/range", "3"]]);
    expect(await store.native.read(`{"limit": "1", ${ALL.slice(1)}`, { values: [start, "ctr-cache000000"] })).toMatchObject({ rows: { length: 1 }, more: false });
  });

  it("gives the server the fields of a write, and the server refuses them", async () => {
    const { server, store } = texts();
    const put = '{"success": [{"request_put": {"key": "$1", "value": "$1"}}]}';
    expect(await rejects(() => store.native.read(put, { values: ["a"] }), "a write")).toMatchObject({ code: "READ_ONLY", capability: "native-read" });
    // The request came to the server, so its refusal is the one of the caller.
    expect(server.log.map(({ path }) => path)).toEqual(["/v3/kv/range"]);
    // A server that skips a field that it does not know finds no key.
    server.faults.push(() => ({ status: 400, text: '{"error":"etcdserver: key is not provided","code":3}' }));
    expect(await rejects(() => store.native.read(put, { values: ["a"] }), "a write")).toMatchObject({ code: "READ_ONLY" });
  });

  it("tells a bad text with the words of the server, and a fault with none", async () => {
    const { server, store } = texts();
    for (const [text, message] of [["get", "The text is not JSON"], ["[]", "The text is one request as an object"], ['{"key": "$2"}', "The text has the mark $2, and the call has 1 values"]]) {
      expect(await rejects(() => store.native.read(text!, { values: ["a"] }), text!)).toMatchObject({ code: "BAD_TEXT", message: expect.stringContaining(message!) });
    }
    expect(server.log).toEqual([]);
    server.faults.push(() => ({ status: 400, text: "illegal base64 data" }));
    expect(await rejects(() => store.native.read('{"key": "é"}'), "a bad key")).toMatchObject({ code: "BAD_TEXT", message: "The etcd server refused the text: illegal base64 data" });
    server.faults.push(() => ({ status: 503, text: SECRET }));
    expect(await rejects(() => store.native.read('{"key": "$1"}', { values: [null] }), "a fault")).toMatchObject({ name: "StoreFault", code: "STORE_TIMEOUT" });
  });

  it("does the steps of a transaction after the confirm step, and only with the option writes", async () => {
    const { server, store } = texts();
    const swap = '{"compare": [{"key": "$1", "target": "MOD", "result": "EQUAL", "mod_revision": "0"}], "success": [{"request_put": {"key": "$1", "value": "$2"}}, {"request_range": {"key": "$1"}}], "failure": [{"request_delete_range": {"key": "$1"}}]}';
    const values = ["k", "v"];
    const confirm = ((await store.native.write(swap, { values })) as { readonly confirm: string }).confirm;
    expect(server.log).toEqual([]);
    expect(await store.native.write(swap, { values, confirm })).toEqual({ done: true, rows: [{ key: "k", value: "v", mod_revision: 2 }], more: false, changes: 1 });
    // The comparison is false now, so the server does the other steps.
    expect(await store.native.write(swap, { values, confirm })).toEqual({ done: true, rows: [{ succeeded: false }], more: false, changes: 1 });
    const reader = texts({ writes: false });
    expect(await rejects(() => reader.store.native.write(swap, { values, confirm }), "a write")).toMatchObject({ code: "READ_ONLY" });
    expect(reader.server.log).toEqual([]);
  });

  it("counts the writes of a transaction in a transaction", async () => {
    const { server, store } = texts();
    server.faults.push(() => ({ status: 200, text: JSON.stringify({ succeeded: true, responses: [{ response_txn: { succeeded: true, responses: [{ response_put: {} }, { response_delete_range: { deleted: "3" } }] } }, { response_put: {} }] }) }));
    const text = '{"success": []}';
    const { confirm } = (await store.native.write(text)) as { readonly confirm: string };
    expect(await store.native.write(text, { confirm })).toMatchObject({ changes: 5 });
  });
});
