/** The values of each kind of Redis for the tests on the server in memory and on a real server. */

import type { RedisKind } from "../src/redis/index.js";

/** For each kind, the values that it keeps and gives back, and the values that it refuses. */
export const REDIS_VALUES: Readonly<Record<RedisKind, { readonly good: readonly unknown[]; readonly bad: readonly unknown[] }>> = {
  string: { good: [1, "text", "1", "", { a: [1] }, null, [], "\u00e9\u{1f331}", "\ud800"], bad: [] },
  hash: { good: [{ a: 1, b: "text", c: { deep: [true] } }, { "": "" }, { "z z": null, "\u00e9": "1" }], bad: [{}, [], "text", 1] },
  list: { good: [["b", "a", "b"], [1, "1", null, { a: 1 }, [2]], [""]], bad: [[], { a: 1 }, "text"] },
  set: { good: [["a", "b"], ["", "\u00e9", "\uffee", "\u{1f331}"]], bad: [[], { a: 1 }] },
  zset: {
    good: [[{ member: "b", score: -1.5 }, { member: "a", score: 2 }, { member: { x: 1 }, score: 2 }]],
    bad: [[], [{ member: "a" }], [{ score: 1 }], ["a"], { a: 1 }],
  },
  stream: {
    good: [[{ id: "1-1", values: { a: 1, b: "text" } }, { id: "1-2", values: { a: null } }, { id: "18446744073709551-0", values: { "": "" } }]],
    bad: [[], [{ id: "0-0", values: { a: 1 } }], [{ id: "2-1", values: { a: 1 } }, { id: "2-1", values: { a: 1 } }], [{ id: "1", values: { a: 1 } }], [{ id: "1-1", values: {} }], [{ id: "1-1" }], ["1-1"]],
  },
};
