// What a process keeps in its memory when it opens a log on Kafka.
import { afterEach, describe, expect, it, vi } from "vitest";
import { startFakeKafka } from "../../test/fake-kafka.js";
import { type BrokerTopicName } from "../broker.js";
import { type KafkaRecord } from "./kafka-format.js";
import { connectKafka } from "./kafka.js";

/** Each record that the state of a topic got. */
const applied: KafkaRecord[] = [];
vi.mock("./kafka-index.js", async (original) => {
  const module = await original<typeof import("./kafka-index.js")>();
  return {
    ...module,
    createKafkaIndex: (options: Parameters<typeof module.createKafkaIndex>[0]) => {
      const index = module.createKafkaIndex(options);
      return {
        ...index,
        apply: (records: readonly KafkaRecord[]) => {
          applied.push(...records);
          index.apply(records);
        },
      };
    },
  };
});

const stops: (() => unknown)[] = [];
afterEach(async () => {
  for (const stop of stops.splice(0).reverse()) await stop();
});

describe("the open of a log on Kafka", () => {
  it("keeps no body of an event, and the bodies of a topic of the last records", async () => {
    const server = await startFakeKafka();
    stops.push(server.close);
    const open = async (name: BrokerTopicName): Promise<Awaited<ReturnType<Awaited<ReturnType<typeof connectKafka>>["topic"]>>> => {
      const broker = await connectKafka({ host: "127.0.0.1", port: server.port, log: "probe" });
      stops.push(() => broker.close());
      return broker.topic(name, { latest: name !== "events" });
    };
    for (const name of ["events", "state"] as const) await (await open(name)).publish("a", "the body", 0);

    applied.length = 0;
    const events = await open("events");
    expect(await events.head()).toBe(1);
    expect(applied.map((record) => record.value)).toEqual([""]);
    expect(await events.last("a")).toMatchObject({ body: "the body" });
    expect(await events.read(0, 10)).toMatchObject([{ body: "the body" }]);

    applied.length = 0;
    expect(await (await open("state")).last("a")).toMatchObject({ body: "the body" });
    expect(applied.map((record) => record.value)).toEqual(["the body"]);
  });
});
