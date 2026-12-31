/**
 * The first use of `Client.subscribe()` and `Client.events()` loads the subscriber. These tests hold
 * that load, publish events during it, and then let it end: each event arrives, one time and in its
 * sequence.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocalTransport } from "../adapters/local/client/transport.js";
import { createEventBus } from "../events/bus.js";
import { EventPublisher } from "../events/publisher.js";
import { ms } from "../duration.js";

type Order = { order: number };

/** The loads of the subscriber: each one waits for `finish()`, or fails after `fail()`. */
interface Load {
  count: number;
  finish(): void;
  fail(): void;
}

/** This function gives a client class whose subscriber did not load yet, and the control of its load. */
async function coldClient(): Promise<{ Client: typeof import("./client.js").Client; load: Load }> {
  vi.resetModules();
  let failing = false;
  let open: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => (open = resolve));
  const load: Load = {
    count: 0,
    finish: open,
    fail: () => {
      failing = true;
      open();
    },
  };
  vi.doMock("../events/remote.js", async (original) => {
    load.count++;
    await gate;
    if (failing) {
      failing = false;
      throw new Error("the chunk is not on the server");
    }
    return original();
  });
  const { Client } = await import("./client.js");
  return { Client, load };
}

function server() {
  const publisher = new EventPublisher({ bus: createEventBus(), topics: ["orders.*"] });
  const send = vi.fn<LocalTransport["send"]>();
  const transport = new LocalTransport({ events: publisher });
  const original = transport.send.bind(transport);
  transport.send = ((message) => {
    send(message);
    return original(message);
  }) as LocalTransport["send"];
  return { publisher, transport, send };
}

/** This function waits until the publisher has the subscription, thus an event after it goes to the subscriber. */
const subscribed = (publisher: EventPublisher, count = 1): Promise<void> => vi.waitFor(() => expect(publisher.subscriptions).toBe(count));

describe("the first subscription of a client loads the subscriber", () => {
  let cold: Awaited<ReturnType<typeof coldClient>>;
  beforeEach(async () => {
    cold = await coldClient();
  });
  afterEach(() => {
    vi.doUnmock("../events/remote.js");
    vi.resetModules();
  });

  it("does not load it for a client that does not subscribe", async () => {
    const { transport } = server();
    const client = new cold.Client(transport);
    await client.call({ service: "none", operation: "none" }, {}).catch(() => undefined);
    expect(cold.load.count).toBe(0);
  });

  it("subscribe() gives each event that the publisher sent during the load, in sequence", async () => {
    const { publisher, transport, send } = server();
    const seen: Array<[number, number, number]> = [];
    const unsubscribe = new cold.Client(transport).subscribe<Order>("orders.created", ({ order }, event) => void seen.push([order, event.seq, event.dropped]));
    // The publisher has the subscription while the subscriber still loads
    await subscribed(publisher);
    for (let order = 1; order <= 50; order++) publisher.publish("orders.created", { order });
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(cold.load.count).toBe(1);
    expect(seen, "the load has not ended").toEqual([]);

    cold.load.finish();
    await unsubscribe.ready;
    publisher.publish("orders.created", { order: 51 });
    await vi.waitFor(() => expect(seen).toHaveLength(51));
    expect(seen).toEqual(Array.from({ length: 51 }, (_, index) => [index + 1, index + 1, 0]));
    expect(send, "the subscriber reads the call that started").toHaveBeenCalledTimes(1);
    unsubscribe();
    await subscribed(publisher, 0);
  });

  it("events() gives each event of the load too, and a break ends the subscription", async () => {
    const { publisher, transport, send } = server();
    const seen: number[] = [];
    const done = (async () => {
      for await (const event of new cold.Client(transport).events<Order>("orders.created")) {
        seen.push(event.data.order);
        if (seen.length === 3) break;
      }
    })();
    await subscribed(publisher);
    for (const order of [1, 2, 3]) publisher.publish("orders.created", { order });
    cold.load.finish();
    await done;
    expect(seen).toEqual([1, 2, 3]);
    expect(send).toHaveBeenCalledTimes(1);
    await subscribed(publisher, 0);
  });

  it("subscriptions of the same topics share one call during the load, also when the first one ends", async () => {
    const { publisher, transport, send } = server();
    const client = new cold.Client(transport);
    const first: number[] = [];
    const second: number[] = [];
    const third: number[] = [];
    const endFirst = client.subscribe<Order>("orders.created", ({ order }) => void first.push(order));
    const endSecond = client.subscribe<Order>("orders.created", ({ order }) => void second.push(order));
    const iterator = client.events<Order>("orders.created")[Symbol.asyncIterator]();
    const next = iterator.next();
    await subscribed(publisher);
    publisher.publish("orders.created", { order: 1 });
    endFirst();
    cold.load.finish();
    await endSecond.ready;
    third.push((await next).value.data.order);
    await vi.waitFor(() => expect([second, third]).toEqual([[1], [1]]));
    expect(first).toEqual([]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(publisher.subscriptions).toBe(1);
    endSecond();
    await iterator.return?.();
    await subscribed(publisher, 0);
  });

  it("a second call that the subscriber does not need stops after the load", async () => {
    const { publisher, transport } = server();
    const client = new cold.Client(transport);
    // The rules are the same after the defaults, so the two subscriptions share one call after the load
    const one = client.subscribe("orders.created", () => undefined);
    const two = client.subscribe("orders.created", () => undefined, { maxAttempts: 10 });
    await subscribed(publisher, 2);
    cold.load.finish();
    await Promise.all([one.ready, two.ready]);
    await subscribed(publisher, 1);
    one();
    two();
    await subscribed(publisher, 0);
  });

  it("an unsubscribe or an abort during the load ends the call, and the handler gets no event", async () => {
    const { publisher, transport } = server();
    const client = new cold.Client(transport);
    const handler = vi.fn();
    const stop = new AbortController();
    const unsubscribe = client.subscribe("orders.created", handler);
    const aborted = client.subscribe("orders.paid", handler, { signal: stop.signal });
    await subscribed(publisher, 2);
    publisher.publish("orders.created", { order: 1 });
    publisher.publish("orders.paid", { order: 1 });
    unsubscribe();
    stop.abort();
    cold.load.finish();
    await expect(unsubscribe.ready).rejects.toMatchObject({ code: "ABORTED" });
    await expect(aborted.ready).rejects.toMatchObject({ code: "ABORTED" });
    await subscribed(publisher, 0);
    expect(handler).not.toHaveBeenCalled();
  });

  it("a signal that aborted before the call starts no call", async () => {
    const { transport, send } = server();
    cold.load.finish();
    const { ready } = new cold.Client(transport).subscribe("orders.created", () => undefined, { signal: AbortSignal.abort() });
    await expect(ready).rejects.toMatchObject({ code: "ABORTED" });
    expect(send).not.toHaveBeenCalled();
  });

  it("a bad option throws at the call, before the load ends", () => {
    const { transport, send } = server();
    const client = new cold.Client(transport);
    expect(() => client.subscribe("orders.created", () => undefined, { maxAttempts: -1 })).toThrow(/maxAttempts must be a number from 0/);
    expect(() => client.subscribe("orders.created", () => undefined, { backoff: 250 as never })).toThrow(/backoff must be an object of durations/);
    expect(() => client.events("orders.created", { backoff: { maxDelay: 5 as never } })).toThrow(/backoff\.maxDelay must be a duration/);
    expect(() => client.events("orders.created", { backoff: { initialDelay: ms(5) } })).not.toThrow();
    expect(send).not.toHaveBeenCalled();
  });

  it("a load that fails ends the subscription with an error, and the next subscription loads again", async () => {
    const { publisher, transport } = server();
    const client = new cold.Client(transport);
    const onError = vi.fn();
    const refused = client.subscribe("orders.created", () => undefined, { onError });
    const next = client.events("orders.created")[Symbol.asyncIterator]();
    const item = next.next();
    item.catch(() => undefined);
    await subscribed(publisher);
    cold.load.fail();
    await expect(refused.ready).rejects.toMatchObject({ name: "SubscriptionError", code: "UNAVAILABLE", retryable: true });
    await expect(item).rejects.toMatchObject({ code: "UNAVAILABLE" });
    expect(await next.next()).toEqual({ value: undefined, done: true });
    expect(onError).toHaveBeenCalledTimes(1);
    await subscribed(publisher, 0);
  });

  it("a send that throws is a failure of the subscription, as after the load", async () => {
    const { transport } = server();
    transport.send = () => {
      throw new Error("closed");
    };
    cold.load.finish();
    const { ready } = new cold.Client(transport).subscribe("orders.created", () => undefined, { resubscribe: false });
    await expect(ready).rejects.toMatchObject({ code: "CONNECTION_CLOSED", message: "closed" });
  });
});
