/** The contract tests of a store adapter, on the adapter of an event log. The log is a fake that keeps its events in memory. */

import { describe, it } from "vitest";
import { tableOf } from "../../test/capability-table.js";
import { fakeLog, type FakeLog } from "../../test/fake-log.js";
import type { StoreAdapter } from "../contract/index.js";
import { placeOf } from "../contract/index.js";
import { describeAdapterContract } from "../testing/index.js";
import { eventAdapter } from "./index.js";

const logs = new WeakMap<StoreAdapter, FakeLog>();

describeAdapterContract(
  "eventAdapter",
  {
    create: () => {
      const log = fakeLog();
      const adapter = eventAdapter({ log, readable: "all", pageSize: 2 });
      logs.set(adapter, log);
      return adapter;
    },
    fill: async (adapter, stored, rows) => {
      const type = placeOf(stored)?.type ?? stored;
      for (const { id, values } of rows) {
        const { $time = "2026-01-01T00:00:00.000Z", $subject, ...data } = values;
        logs.get(adapter)!.events.push({ id, type, time: String($time), source: "/test", workspace: "example", ...($subject === undefined ? {} : { subject: String($subject) }), data });
      }
    },
    table: tableOf("Event log"),
  },
  { describe, it },
);
