/** `joinHints()`: at most one hint in each window, and no lost change. The time is a fake clock. */

import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { fakeClock } from "@mark1russell7/service/testing";
import { InMemoryStorage } from "@procedures/collections";
import { ms } from "@procedures/client";
import type { RemoteChangeFeed, RemoteChangeHint, RemoteChangeListener } from "./feed.js";
import { joinHints, joinedHint } from "./hint-window.js";
import { HybridStorage } from "./hybrid.js";

type Item = { n: number };

/** A feed that a test pushes by hand. */
class ManualFeed implements RemoteChangeFeed<Item> {
  listener: RemoteChangeListener<Item> | undefined;
  subscribe(listener: RemoteChangeListener<Item>): () => void {
    this.listener = listener;
    return () => { this.listener = undefined; };
  }
}

const hint = (since: string | undefined, version: string, changed: string[] = [], deleted: string[] = [], more: Partial<RemoteChangeHint> = {}): RemoteChangeHint =>
  ({ ...(since !== undefined && { since }), version, changed, deleted, ...more });

/** A feed with a window of 100 ms and the log of what its listener gets. */
function setup() {
  const clock = fakeClock();
  const feed = new ManualFeed();
  const log: string[] = [];
  const hints: RemoteChangeHint[] = [];
  const stop = joinHints(feed, { window: ms(100), clock }).subscribe({
    onChanges: (changes) => log.push(`changes ${changes.version}`),
    onHint: (got) => { hints.push(got); log.push(`hint ${got.version}`); },
    onGap: () => log.push("gap"),
    onError: () => log.push("error"),
  });
  return { clock, feed, log, hints, stop };
}

describe("joinHints", () => {
  it("the first hint goes at once, and the hints of the window join into one", async () => {
    const { clock, feed, log, hints } = setup();
    feed.listener!.onHint!(hint("0", "1", ["a"]));
    expect(log).toEqual(["hint 1"]);
    feed.listener!.onHint!(hint("1", "2", ["b"]));
    feed.listener!.onHint!(hint("2", "3", ["c"], ["b"]));
    await clock.advance(99);
    expect(log).toEqual(["hint 1"]);
    await clock.advance(1);
    expect(hints[1]).toEqual({ since: "1", version: "3", changed: ["c"], deleted: ["b"] });
    // The joined hint starts a window too
    feed.listener!.onHint!(hint("3", "4", ["d"]));
    expect(log).toEqual(["hint 1", "hint 3"]);
    await clock.advance(100);
    expect(log).toEqual(["hint 1", "hint 3", "hint 4"]);
    // A quiet window ends, and the next hint goes at once
    await clock.advance(100);
    feed.listener!.onHint!(hint("4", "5", ["e"]));
    expect(log).toEqual(["hint 1", "hint 3", "hint 4", "hint 5"]);
  });

  it("a delta and an error first give the joined hint, a gap drops it, and a stop ends the window", async () => {
    const { clock, feed, log, stop } = setup();
    feed.listener!.onHint!(hint("0", "1", ["a"]));
    feed.listener!.onHint!(hint("1", "2", ["b"]));
    feed.listener!.onChanges({ since: "2", version: "3", full: false, changed: [], deleted: [] });
    // The hint before the delta started a window: the next hints wait for its end
    feed.listener!.onHint!(hint("3", "4", ["a"]));
    expect(log).toEqual(["hint 1", "hint 2", "changes 3"]);
    await clock.advance(100);
    feed.listener!.onHint!(hint("4", "5", ["b"]));
    feed.listener!.onGap();
    feed.listener!.onHint!(hint("5", "6", ["a"]));
    feed.listener!.onHint!(hint("6", "7", ["b"]));
    feed.listener!.onError!(new Error("the end"));
    expect(log).toEqual(["hint 1", "hint 2", "changes 3", "hint 4", "gap", "hint 6", "hint 7", "error"]);
    feed.listener!.onHint!(hint("7", "8", ["a"]));
    feed.listener!.onHint!(hint("8", "9", ["b"]));
    stop();
    await clock.advance(1000);
    expect(log.at(-1)).toBe("hint 8");
    expect(feed.listener).toBeUndefined();
  });

  it("a delta in a window without a joined hint does not end the window", async () => {
    const { clock, feed, log } = setup();
    feed.listener!.onHint!(hint("0", "1", ["a"]));
    feed.listener!.onChanges({ since: "1", version: "2", full: false, changed: [], deleted: [] });
    feed.listener!.onHint!(hint("2", "3", ["a"]));
    expect(log).toEqual(["hint 1", "changes 2"]);
    await clock.advance(100);
    expect(log).toEqual(["hint 1", "changes 2", "hint 3"]);
  });

  it("a window of 0 and a listener without onHint use the feed directly", () => {
    const feed = new ManualFeed();
    expect(joinHints(feed, { window: ms(0) })).toBe(feed);
    const listener = { onChanges: () => undefined, onGap: () => undefined };
    joinHints(feed, { window: ms(10) }).subscribe(listener);
    expect(feed.listener).toBe(listener);
  });
});

describe("joinedHint", () => {
  it("keeps the reset, the versions and the origin of the hints", () => {
    const first = hint("0", "1", ["a", "b"], [], { reset: true, origin: "x", versions: [{ id: "a", version: "a1" }, { id: "b", version: "b1" }] });
    const second = hint("1", "2", ["b"], ["a"], { origin: "x", extra: { traceparent: "t" } });
    // The later change of b has no version, and a has no item now: no version stays
    expect(joinedHint(first, second)).toEqual({ since: "0", version: "2", changed: ["b"], deleted: ["a"], origin: "x", reset: true, extra: { traceparent: "t" } });
    expect(joinedHint(first, { ...second, origin: "y", versions: [{ id: "b", version: "b2" }] })).toMatchObject({ versions: [{ id: "b", version: "b2" }] });
    expect(joinedHint(first, { ...second, origin: "y" })).not.toHaveProperty("origin");
  });

  it("has no since when a hint between the two is lost", () => {
    expect(joinedHint(hint("0", "1", [], ["a"]), hint("2", "3", [], ["b"]))).toEqual({ version: "3", changed: [], deleted: ["a", "b"] });
  });

  it("gives the same last state of each id as the hints one after the other", () => {
    const ids = fc.subarray(["a", "b", "c", "d"]);
    const step = fc.tuple(ids, ids).map(([changed, deleted]) => ({ changed, deleted: deleted.filter((id) => !changed.includes(id)) }));
    fc.assert(
      fc.property(fc.array(step, { minLength: 1, maxLength: 8 }), (steps) => {
        const last = new Map<string, string>();
        for (const { changed, deleted } of steps) {
          for (const id of changed) last.set(id, "changed");
          for (const id of deleted) last.set(id, "deleted");
        }
        const joined = steps.map(({ changed, deleted }, i) => hint(String(i), String(i + 1), changed, deleted)).reduce(joinedHint);
        const got = new Map([...joined.changed.map((id) => [id, "changed"] as const), ...joined.deleted.map((id) => [id, "deleted"] as const)]);
        expect([...got].sort()).toEqual([...last].sort());
        expect(joined).toMatchObject({ since: "0", version: String(steps.length) });
      }),
      { seed: 20261222, numRuns: 300 },
    );
  });
});

describe("joinHints with a HybridStorage", () => {
  it("many writes of a window make at most two pulls, and the copy has each value", async () => {
    const clock = fakeClock();
    const remote = new InMemoryStorage<Item>();
    let pulls = 0;
    const read = remote.getChangesSince.bind(remote);
    remote.getChangesSince = (since) => { pulls++; return read(since); };
    const feed = new ManualFeed();
    const storage = new HybridStorage<Item>(remote, { clock, feed: joinHints(feed, { window: ms(100), clock }) });
    try {
      await storage.syncFromRemote();
      const before = pulls;
      let since = (await read()).version;
      for (let n = 1; n <= 20; n++) {
        await remote.set("cursor", { n });
        const { version } = await read(since);
        feed.listener!.onHint!(hint(since, version, ["cursor"]));
        since = version;
        await new Promise((resolve) => setImmediate(resolve));
      }
      await clock.advance(100);
      await new Promise((resolve) => setImmediate(resolve));
      await storage.syncFromRemote();
      expect(await storage.get("cursor")).toEqual({ n: 20 });
      // The first hint, the joined hint and the last sync of this test
      expect(pulls - before).toBeLessThanOrEqual(3);
    } finally {
      await storage.close();
    }
  });
});
