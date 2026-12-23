/**
 * The contract tests of the etcd adapter on a real server. Set `ETCD_TEST_URL` to the address of an etcd 3.4 or later, for
 * example `http://localhost:2379`. Without it, the tests do not start. Each adapter gets its own start of the keys.
 */

import { randomBytes } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { describe, it } from "vitest";
import { tableOf } from "../../test/capability-table.js";
import { followsModel } from "../../test/key-records.js";
import { describeAdapterContract } from "../testing/index.js";
import { etcdAdapter, etcdRecords, type EtcdFetch } from "./index.js";

const url = process.env["ETCD_TEST_URL"] ?? "";
const live = url !== "";
const run = `ds-${randomBytes(6).toString("hex")}`;
let count = 0;
const nextStart = (): string => `${run}/${(count += 1)}/`;
const own = fetch as unknown as EtcdFetch;

describeAdapterContract(
  "etcdAdapter on a real server",
  {
    create: () => {
      const start = nextStart();
      return etcdAdapter({ url, fetch: own, writes: true, prefixOf: ({ id }) => `${start}${id}/` });
    },
    // The shortest lease of a server is two seconds, and the server looks for ended leases two times in a second.
    pass: (ms) => wait(ms < 1_000 ? ms : ms + 3_000).then(() => undefined),
    table: tableOf("etcd"),
  },
  { describe: describe.runIf(live), it: (name, body) => it(name, { timeout: 30_000 }, body as () => Promise<void>) },
);

describe.runIf(live)("the etcd adapter on a real server", () => {
  it("gives the answers of the model", { timeout: 120_000 }, async () => {
    await followsModel(() => ({ records: etcdRecords({ url, fetch: own }, nextStart()) }), { runs: 25, expiry: false });
  });
});
