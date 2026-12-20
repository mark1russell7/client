// The follow as a stream: the order of the items, the doorbell and its backstop, the slow reader and the redaction.
import { fakeClock } from "@mark1russell7/algebra/clock";
import { describe, expect, it } from "vitest";
import { createDoorbell, followEvents, type FollowItem, type FollowOptions } from "./index.js";
import { SITE, doc, testLog } from "../test/logs.js";

const TOPIC = { types: ["document.*"] };

function setup(options: Partial<FollowOptions> = {}) {
  const doorbell = createDoorbell();
  const clock = fakeClock();
  const { log } = testLog({ onAppend: doorbell.ring });
  const stop = new AbortController();
  const stream = followEvents({ log, doorbell, clock, topic: TOPIC, readable: () => "all", signal: stop.signal, ...options });
  return { log, doorbell, clock, stop, stream };
}

const subjects = (item: FollowItem): string[] => (item.kind === "events" ? item.events.map((event) => event.subject ?? "") : [item.kind]);
const next = async (stream: AsyncGenerator<FollowItem, void>): Promise<string[]> => subjects((await stream.next()).value as FollowItem);
const turn = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

describe("the follow of a topic", () => {
  it("gives the stored events, then caught-up, then each new event after a ring", async () => {
    const { log, clock, stop, stream } = setup();
    log.append([doc(1), doc(2)], SITE);
    expect(await next(stream)).toEqual(["document/1", "document/2"]);
    expect(await next(stream)).toEqual(["caught-up"]);
    const third = next(stream);
    await turn();
    log.append([doc(3)], SITE);
    await turn();
    await clock.advance(100);
    expect(await third).toEqual(["document/3"]);
    stop.abort();
    expect((await stream.next()).done).toBe(true);
  });

  it("reads after the backstop time when a ring is lost", async () => {
    const clock = fakeClock();
    const { log } = testLog();
    const stream = followEvents({ log, doorbell: createDoorbell(), clock, topic: TOPIC, readable: () => "all" });
    expect(await next(stream)).toEqual(["caught-up"]);
    const item = next(stream);
    await turn();
    log.append([doc(1)], SITE);
    await clock.advance(5000);
    expect(await item).toEqual(["document/1"]);
  });

  it("starts again from a cursor with no second event, and applies the rights of each read", async () => {
    let readable: string[] = ["example", "other"];
    const { log, stream } = setup({ readable: () => readable, limit: 1 });
    log.append([doc(1), doc(2, { workspace: "other" })], SITE);
    const first = (await stream.next()).value as FollowItem;
    expect(subjects(first)).toEqual(["document/1"]);
    const again = followEvents({ log, doorbell: createDoorbell(), topic: TOPIC, readable: () => ["example", "other"], cursor: first.cursor });
    expect(await next(again)).toEqual(["document/2"]);
    readable = ["example"];
    expect(await next(stream)).toEqual(["caught-up"]);
  });

  it("gives no redacted event after its redaction", async () => {
    const { log, stream } = setup({ limit: 1 });
    log.append([doc(1), doc(2), doc(3)], SITE);
    expect(await next(stream)).toEqual(["document/1"]);
    log.redact(doc(2).id, "a test");
    expect(await next(stream)).toEqual(["document/3"]);
  });

  it("ends with SLOW_CONSUMER for a reader that takes no item for 10 minutes", async () => {
    const { log, clock, stream } = setup();
    log.append([doc(1)], SITE);
    await stream.next();
    await clock.advance(600_000);
    await expect(stream.next()).rejects.toMatchObject({ code: "SLOW_CONSUMER", retryable: true });
  });

  it("refuses a cursor that the log does not know", async () => {
    const { stream } = setup({ cursor: "bm8" });
    await expect(stream.next()).rejects.toMatchObject({ code: "CURSOR_UNKNOWN", retryable: false });
  });
});
