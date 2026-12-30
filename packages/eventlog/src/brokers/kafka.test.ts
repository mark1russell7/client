// The adapter of Kafka on the server of the tests: races, removals, the compaction, and each answer that is an error.
import { connect, createServer, type AddressInfo, type Socket } from "node:net";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { afterEach, describe, expect, it, vi } from "vitest";
import { startServer } from "../../test/fake-brokers.js";
import { startFakeKafka, type FakeKafka, type FakeKafkaOptions } from "../../test/fake-kafka.js";
import { type Broker, type BrokerRecord, type BrokerTopic } from "../broker.js";
import { crc32c, decodeBatches, encodeBatch, int16, int32, kafkaReader, list, text, type KafkaEntry } from "./kafka-format.js";
import { connectKafka } from "./kafka.js";

const stops: (() => unknown)[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  for (const stop of stops.splice(0).reverse()) await stop();
});

async function start(options?: FakeKafkaOptions): Promise<FakeKafka> {
  const server = await startFakeKafka(options);
  stops.push(server.close);
  return server;
}

async function open(port: number, timeoutMs = 2_000): Promise<Broker> {
  const broker = await connectKafka({ host: "127.0.0.1", port, log: "probe", timeoutMs });
  stops.push(() => broker.close());
  return broker;
}

/** This function opens the events of a log on its own connection, as another process does. */
const events = async (server: FakeKafka, timeoutMs?: number): Promise<BrokerTopic> => (await open(server.port, timeoutMs)).topic("events", { latest: false });

/** This function starts a second address of a server. It gives the bytes of `target`, so a test can count its connections and cut them. */
async function startDoor(): Promise<{ readonly port: number; target: number; used: number; cut(): void; close(): Promise<void> }> {
  const sockets = new Set<Socket>();
  const cut = (): void => sockets.forEach((socket) => void socket.destroy());
  const listener = createServer((socket) => {
    door.used += 1;
    const other = connect(door.target, "127.0.0.1");
    socket.pipe(other).pipe(socket);
    for (const one of [socket, other]) {
      sockets.add(one);
      one.on("error", () => undefined).on("close", () => (socket.destroy(), other.destroy()));
    }
  });
  await new Promise<void>((resolve) => listener.listen(0, "127.0.0.1", resolve));
  const close = (): Promise<void> => new Promise((resolve) => (listener.close(() => resolve()), cut()));
  stops.push(close);
  const door = { port: (listener.address() as AddressInfo).port, target: 0, used: 0, cut, close };
  return door;
}

const row = (position: number, key: string, body: string): BrokerRecord => ({ position, key, body });

/** The code of the error of a call. */
const codeOf = (work: Promise<unknown>): Promise<unknown> => work.then(() => "no error", (error: { readonly code?: unknown }) => error.code);

describe("the record batch of Kafka", () => {
  it("has the checksum CRC-32C, by the check value of its catalog", () => {
    expect(crc32c(Buffer.from("123456789"))).toBe(0xe3069283);
  });

  it("gives each record again, and leaves a part of a batch for the next read", () => {
    const entries = [
      { key: "a", headers: { expected: "0" }, value: "é€😀" },
      { key: "b", headers: {}, value: "" },
      { key: "c", headers: { __proto__x: "1" }, value: undefined },
      { key: "d", headers: {}, value: "x".repeat(70_000) },
    ];
    const batch = encodeBatch(entries, 1_800_000_000_000);
    const read = decodeBatches(Buffer.concat([batch, batch.subarray(0, 40)]));
    expect(read.records.map(({ offset, key, headers, value }) => ({ offset, key, headers: { ...headers }, value }))).toEqual(entries.map((entry, offset) => ({ offset, ...entry })));
    expect(read.next).toBe(4);
    expect(decodeBatches(batch.subarray(0, 40))).toEqual({ records: [], next: undefined });
  });

  it("refuses a changed byte, a compression and an old format", () => {
    const changed = (change: (batch: Buffer) => void): (() => unknown) => {
      const batch = encodeBatch([{ key: "a", headers: {}, value: "body" }], 1);
      change(batch);
      return () => decodeBatches(batch);
    };
    expect(changed((batch) => (batch[batch.length - 2]! ^= 1))).toThrow("a wrong checksum");
    expect(changed((batch) => (batch[16] = 1))).toThrow("not of the format 2");
    expect(
      changed((batch) => {
        batch[22] = 4;
        batch.writeUInt32BE(crc32c(batch.subarray(21)), 17);
      }),
    ).toThrow("a compression");
  });

  it("reads the absent words of a record, and passes the batch that ends a transaction", () => {
    const strange = { key: undefined, headers: { name: undefined }, value: "body" } as unknown as KafkaEntry;
    const batch = encodeBatch([strange], 1);
    expect(decodeBatches(batch).records.map(({ key, headers }) => ({ key, headers: { ...headers } }))).toEqual([{ key: "", headers: { name: "" } }]);
    batch[22] = 0x20;
    batch.writeUInt32BE(crc32c(batch.subarray(21)), 17);
    expect(decodeBatches(batch)).toEqual({ records: [], next: 1 });
  });

  it("reads no field after the end of an answer", () => {
    expect(() => kafkaReader(Buffer.from([0, 9, 65])).text()).toThrow(RangeError);
    expect(() => kafkaReader(Buffer.from([0])).int32()).toThrow(RangeError);
  });
});

describe("the log on Kafka", () => {
  it("lets one of two writers win each race", async () => {
    const server = await start();
    const writers = [await events(server), await events(server), await events(server)];
    let position = 0;
    for (let round = 0; round < 20; round += 1) {
      const answers = await Promise.all(writers.map((topic, index) => topic.publish("key", `${String(round)}-${String(index)}`, position)));
      const won = answers.flatMap((answer) => (answer.kind === "published" ? [answer.position] : []));
      expect(won).toHaveLength(1);
      const winner = answers.findIndex((answer) => answer.kind === "published");
      for (const answer of answers) if (answer.kind === "held") expect(answer.record).toEqual(row(won[0]!, "key", `${String(round)}-${String(winner)}`));
      position = won[0]!;
    }
    for (const topic of writers) expect(await topic.read(0, 100)).toHaveLength(20);
  });

  it("makes its topic one time when two processes open the log at one moment", async () => {
    const server = await start();
    const [one, two] = await Promise.all([await open(server.port), await open(server.port)].map((broker) => broker.topic("events", { latest: false })));
    expect(await one!.publish("a", "one", 0)).toEqual({ kind: "published", position: 1 });
    // The second process learns the position of the first one before it refuses.
    expect(await two!.publish("a", "two", 1)).toEqual({ kind: "published", position: 2 });
    expect(await two!.publish("none", "body", 5)).toEqual({ kind: "held", record: undefined });
  });

  it("reads a log that is larger than one answer", async () => {
    const server = await start();
    const topic = await events(server);
    const bodies = ["a", "b", "c", "d"].map((letter) => letter.repeat(600_000));
    for (const [index, body] of bodies.entries()) await topic.publish(String(index), body, 0);
    const rows = bodies.map((body, index) => row(index + 1, String(index), body));
    for (const one of [topic, await events(server)]) {
      expect(await one.read(0, 10)).toEqual(rows);
      expect(await one.read(1, 2)).toEqual(rows.slice(1, 3));
    }
  });

  it("writes nothing for a removal of an event that is not there", async () => {
    const server = await start();
    const topic = await events(server);
    await topic.publish("a", "one", 0);
    await topic.remove([{ key: "a", position: 1 }]);
    const count = server.records("probe-events").length;
    await topic.remove([{ key: "a", position: 1 }, { key: "b", position: 1 }]);
    expect(server.records("probe-events")).toHaveLength(count);
  });

  it("waits for a record that a copy does not have yet, up to the time limit", async () => {
    let hidden = 0;
    let reads = 0;
    const server = await start({ hidden: () => ((reads += 1) > 3 ? 0 : hidden) });
    const topic = await events(server, 300);
    hidden = 1;
    reads = 0;
    expect(await topic.publish("a", "one", 0)).toEqual({ kind: "published", position: 1 });
    expect(reads).toBe(4);
    reads = Number.NEGATIVE_INFINITY;
    expect(await codeOf(topic.publish("b", "two", 0))).toBe("TIMEOUT");
    reads = 4;
    expect((await topic.last("b"))?.body).toBe("two");
  });

  it("gives an error, and not an empty log, when the topic lost its records", async () => {
    const server = await start();
    const topic = await events(server);
    await topic.publish("a", "one", 0);
    (server.records("probe-events") as unknown[]).length = 0;
    expect(await codeOf(topic.read(0, 10))).toBe("PROTOCOL");
    expect(await codeOf(topic.last("a"))).toBe("PROTOCOL");
    expect(await codeOf((await events(server)).head())).toBe("PROTOCOL");
  });

  it.each([["the process", performance], ["the computer", Date]] as const)("reads the topic again after a stop of %s that is longer than the stay of a tombstone", async (_, clock) => {
    const server = await start();
    const [topic, asleep] = [await events(server), await events(server)];
    await topic.publish("a", "one", 0);
    await topic.publish("b", "two", 0);
    expect(await asleep.read(0, 10)).toHaveLength(2);
    const real = clock.now.bind(clock);
    vi.spyOn(clock, "now").mockImplementation(() => real() + 691_200_000);
    await topic.remove([{ key: "a", position: 1 }]);
    await topic.publish("c", "three", 0);
    server.compact({ tombstones: true });
    // Nothing in the topic tells of the event of the key a now, so an old state keeps it for all time.
    (server.records("probe-events") as unknown[]).splice(0, 100, ...server.records("probe-events").filter((record) => !record.key.endsWith("a")));
    expect(await asleep.last("a")).toBeUndefined();
    expect((await asleep.read(0, 10)).map((record) => record.key)).toEqual(["b", "c"]);
  });

  it("removes a body from the disk, and a new process has the same state after the compaction", async () => {
    const server = await start();
    const topic = await events(server);
    expect(await topic.publish("a", "secret", 0)).toEqual({ kind: "published", position: 1 });
    expect(await topic.publish("a", "stays", 1)).toEqual({ kind: "published", position: 2 });
    expect(await topic.publish("b", "gone too", 0)).toEqual({ kind: "published", position: 3 });
    await topic.remove([{ key: "a", position: 1 }, { key: "b", position: 3 }]);
    server.compact({ tombstones: true });

    expect(JSON.stringify(server.records("probe-events"))).not.toMatch(/secret|gone too/u);
    for (const one of [topic, await events(server)]) {
      expect(await one.read(0, 10)).toEqual([row(2, "a", "stays")]);
      expect(await one.last("a")).toEqual(row(2, "a", "stays"));
      expect(await one.last("b")).toBeUndefined();
      expect(await one.head()).toBe(3);
    }
  });

  it("keeps only the last body of a key in a topic of the last records", async () => {
    const server = await start();
    const topic = await (await open(server.port)).topic("state", { latest: true });
    let position = 0;
    for (let n = 0; n < 5; n += 1) {
      const answer = await topic.publish("k", `body ${String(n)}`, position);
      if (answer.kind === "published") position = answer.position;
    }
    await expect.poll(() => (server.compact(), server.records("probe-state").filter((record) => record.value?.startsWith("body")).length)).toBe(1);
    const fresh = await (await open(server.port)).topic("state", { latest: true });
    expect(await fresh.last("k")).toEqual(row(position, "k", "body 4"));
  });

  it("makes a topic that the compaction keeps whole for its slow readers", async () => {
    const server = await start();
    await events(server);
    await expect(events(server)).resolves.toBeDefined();
    for (const [name, value] of [["cleanup.policy", "delete"], ["min.compaction.lag.ms", "0"], ["compression.type", "zstd"]] as const) {
      await expect(events(await start({ settings: { [name]: value } }))).rejects.toThrow(`The Kafka topic has another value of ${name}`);
    }
    await expect(events(await start({ partitions: 2 }))).rejects.toThrow("The Kafka topic has 2 partitions, and a log has one.");
  });

  it("tells that a new put counts after a stop of more than one day", async () => {
    const server = await start();
    const topic = await events(server);
    await topic.publish("a", "one", 0);
    const real = performance.now.bind(performance);
    vi.spyOn(performance, "now").mockImplementation(() => real() + 172_800_000);
    expect(await topic.publish("b", "two", 0)).toEqual({ kind: "published", position: 2 });
  });

  it("keeps the calls of the other topics when Kafka refuses the settings of one", async () => {
    const server = await start({ answer: (call) => (call === "DescribeConfigs probe-events" ? "29" : undefined) });
    const broker = await open(server.port);
    const [refused, opened] = await Promise.all([codeOf(broker.topic("events", { latest: false })), codeOf(broker.topic("state", { latest: true }))]);
    expect([refused, opened]).toEqual(["REFUSED", "no error"]);
  });

  it("gives a log record of severity WARN when Kafka refuses the removal of an old body", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    stops.push(async () => {
      unregister();
      await capture.shutdown();
    });
    let writes = 0;
    const server = await start({ answer: (call) => (call.startsWith("Produce") && (writes += 1) === 3 ? "29" : undefined) });
    const topic = await (await open(server.port)).topic("state", { latest: true });
    await topic.publish("k", "one", 0);
    expect(await topic.publish("k", "two", 1)).toEqual({ kind: "published", position: 2 });
    await expect.poll(async () => (await capture.logRecords()).map((record) => [record.severityText, record.attributes["messaging.operation.name"], record.attributes["error.type"]])).toEqual([["WARN", "tidy", "BrokerError"]]);
    // The next write removes the body that stays.
    await topic.publish("k", "three", 2);
    await expect.poll(() => (server.compact(), server.records("probe-state").filter((record) => ["one", "two"].includes(record.value ?? "")).length)).toBe(0);
  });

  it("refuses a server that is too old", async () => {
    const server = await start({ fetchVersion: 3 });
    await expect(open(server.port)).rejects.toThrow("The server is not Kafka 2.4 or later.");
  });

  it("goes to the server that leads the partition, and stays off the other one", async () => {
    const second = await startDoor();
    const server = await start({ leader: { host: "127.0.0.1", port: second.port } });
    second.target = server.port;

    const topic = await events(server);
    expect(await topic.publish("a", "one", 0)).toEqual({ kind: "published", position: 1 });
    expect(await topic.read(0, 10)).toEqual([row(1, "a", "one")]);
    expect(second.used).toBe(1);
  });

  it("asks another server of the cluster when the server of the address is gone", async () => {
    const [address, leader] = [await startDoor(), await startDoor()];
    const server = await start({ leader: { host: "127.0.0.1", port: leader.port } });
    address.target = leader.target = server.port;
    const broker = await open(address.port);
    const topic = await broker.topic("events", { latest: false });
    await topic.publish("a", "one", 0);

    await address.close();
    leader.cut();
    // The cut ends the connection to the leader, so the process must ask for the leader again.
    await expect.poll(() => codeOf(topic.publish("b", "two", 0))).toBe("no error");
    await expect(broker.ring()).resolves.toBeUndefined();
    expect(await topic.read(0, 10)).toEqual([row(1, "a", "one"), row(2, "b", "two")]);
    await broker.close();
    expect(await codeOf(broker.ring())).toBe("DISCONNECTED");
  });

  it("removes the marks of old removals at a later removal, so the topic does not grow for all time", async () => {
    const server = await start();
    const topic = await events(server);
    const real = performance.now.bind(performance);
    let later = 0;
    vi.spyOn(performance, "now").mockImplementation(() => real() + later);
    for (let round = 0; round < 6; round += 1) {
      for (let n = 0; n < 20; n += 1) {
        const answer = await topic.publish(`${String(round)}-${String(n)}`, "body", 0);
        if (answer.kind === "published") await topic.remove([{ key: `${String(round)}-${String(n)}`, position: answer.position }]);
      }
      later += 700_000;
    }
    // Only the last 20 removals, and a few records around them, are younger than ten minutes.
    await expect.poll(() => (server.compact({ tombstones: true }), server.records("probe-events").length)).toBeLessThan(30);
    const fresh = await events(server);
    expect(await fresh.read(0, 10)).toEqual([]);
    expect(await fresh.head()).toBe(await topic.head());
  });

  it("reads the topic again when it is shorter than before, and the ring goes on", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    stops.push(async () => {
      unregister();
      await capture.shutdown();
    });
    const server = await start();
    const broker = await open(server.port);
    const topic = await broker.topic("events", { latest: false });
    for (const [index, key] of ["a", "b", "c"].entries()) expect(await topic.publish(key, key, 0)).toEqual({ kind: "published", position: index + 1 });
    let rings = 0;
    await broker.onRing(() => (rings += 1));

    server.truncate("probe-events", 1);
    expect(await topic.last("c")).toBeUndefined();
    expect(await topic.read(0, 10)).toEqual([row(1, "a", "a")]);
    expect((await capture.logRecords()).filter((record) => record.attributes["messaging.operation.name"] === "read").map((record) => [record.severityText, record.attributes["error.type"]])).toEqual([["WARN", "BrokerError"]]);
    await expect.poll(() => rings, { timeout: 5_000 }).toBeGreaterThan(0);
    const before = rings;
    expect(await topic.publish("d", "d", 0)).toEqual({ kind: "published", position: 2 });
    await expect.poll(() => rings, { timeout: 5_000 }).toBeGreaterThan(before);
    // An empty topic is not shorter than its first record.
    server.truncate("probe-events", 0);
    expect(await topic.head()).toBe(0);
  });

  it.each([
    [6, "DISCONNECTED"],
    [7, "TIMEOUT"],
    [10, "REFUSED"],
  ])("gives the error code of the answer %i, and works again after it", async (answer, code) => {
    let call: string | undefined;
    const server = await start({ answer: (one) => (one === call ? String(answer) : undefined) });
    const topic = await events(server, 300);
    call = "Produce probe-events";
    expect(await codeOf(topic.publish("a", "one", 0))).toBe(code);
    call = "Fetch probe-events";
    expect(await codeOf(topic.read(0, 10))).toBe(code);
    call = undefined;
    expect(await topic.publish("a", "one", 0)).toEqual({ kind: "published", position: 1 });
  });

  it("waits for a partition that has no leader yet", async () => {
    let refused = 3;
    const server = await start({ answer: (call) => (call === "Metadata probe-events" && (refused -= 1) >= 0 ? "5" : undefined) });
    const topic = await events(server);
    expect(refused).toBeLessThan(0);
    expect(await topic.head()).toBe(0);
  });

  it.each([5, 6])("does the call again on the leader after the answer %i, and writes one record", async (answer) => {
    let refused = 0;
    let call: string | undefined;
    const server = await start({ answer: (one) => (one === call && (refused -= 1) >= 0 ? String(answer) : undefined) });
    const topic = await events(server);
    [call, refused] = ["Produce probe-events", 2];
    expect(await topic.publish("a", "one", 0)).toEqual({ kind: "published", position: 1 });
    expect(refused).toBeLessThan(0);
    [call, refused] = ["Fetch probe-events", 2];
    expect(await topic.read(0, 10)).toEqual([row(1, "a", "one")]);
    expect(refused).toBeLessThan(0);
    expect(server.records("probe-events")).toHaveLength(1);
  });

  it.each([19, 20])("does not repeat a write after the answer %i, because the record can be in the topic", async (answer) => {
    let calls = 0;
    const server = await start({ answer: (call) => (call === "Produce probe-events" && (calls += 1) > 0 ? String(answer) : undefined) });
    const topic = await events(server);
    expect(await codeOf(topic.publish("a", "one", 0))).toBe("DISCONNECTED");
    expect(calls).toBe(1);
  });

  it("gives the refusal of a topic at once", async () => {
    const server = await start({ answer: (call) => (call.startsWith("Metadata") ? "29" : undefined) });
    await expect(events(server)).rejects.toThrow("Kafka refused a topic with the code 29.");
  });

  it("gives an error for an answer with no topic", async () => {
    const calls = [0, 1, 3, 19, 32].map((api) => Buffer.concat([int16(api), int16(0), int16(9)]));
    const bodies = [Buffer.concat([int16(0), list(calls)]), Buffer.concat([int32(0), list([]), text("cluster"), int32(1), list([])])];
    const server = await startServer(
      (buffer) => (buffer.length === 0 ? undefined : { words: [], body: buffer, next: buffer.length }),
      (socket) => ({ body }) => {
        const answer = Buffer.concat([body.subarray(8, 12), bodies.shift()!]);
        socket.write(Buffer.concat([int32(answer.length), answer]));
      },
    );
    stops.push(server.close);
    expect(await codeOf((await open(server.port, 500)).topic("events", { latest: false }))).toBe("PROTOCOL");
  });

  it("gives an error for a partition that never gets a leader", async () => {
    const server = await start({ answer: (call) => (call.startsWith("Metadata") ? "5" : undefined) });
    expect(await codeOf(events(server, 200))).toBe("DISCONNECTED");
  });

  it.each([
    ["an answer that nobody asked for", [0, 0, 0, 4, 0, 0, 0, 99]],
    ["a bad size", [127, 255, 255, 255]],
    ["a field after the end", [0, 0, 0, 5, 0, 0, 0, 1, 0]],
  ])("closes a connection that gives %s", async (_name, bytes) => {
    const server = await startServer(
      (buffer) => (buffer.length === 0 ? undefined : { words: [], body: buffer, next: buffer.length }),
      (socket) => () => void socket.write(Buffer.from(bytes)),
    );
    stops.push(server.close);
    expect(await codeOf(open(server.port, 500))).toBe("PROTOCOL");
    await expect.poll(() => server.sockets.size).toBe(0);
  });

  it("rings for a record of another process, also after a cut", async () => {
    let refused = true;
    const server = await start({ answer: (call) => (refused && call.startsWith("Fetch") ? "10" : undefined) });
    const listener = await open(server.port);
    let rings = 0;
    expect(await codeOf(listener.onRing(() => (rings += 1)))).toBe("REFUSED");
    refused = false;
    const writer = await events(server);
    await listener.onRing(() => (rings += 1));
    await writer.publish("a", "one", 0);
    await expect.poll(() => rings).toBeGreaterThan(0);

    for (const socket of server.sockets) socket.destroy();
    const before = rings;
    await expect.poll(() => codeOf(writer.publish("b", "two", 0))).toBe("no error");
    await expect.poll(() => rings).toBeGreaterThan(before);
  });

  it("writes a log record for each failure of the ring, and waits longer before each next try", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    stops.push(async () => {
      unregister();
      await capture.shutdown();
    });
    const failures = async (): Promise<number> => (await capture.logRecords()).filter((record) => record.attributes["messaging.operation.name"] === "listen" && record.severityText === "WARN").length;
    let refused = false;
    /** The time of each refused read at the server. */
    const times: number[] = [];
    const server = await start({ answer: (call) => (refused && call.startsWith("Fetch") ? (times.push(performance.now()), "29") : undefined) });
    // The limit of 400 ms makes a read of the ring wait at the server for 200 ms.
    const listener = await open(server.port, 400);
    let rings = 0;
    await listener.onRing(() => (rings += 1));
    const writer = await events(server);
    refused = true;
    await expect.poll(failures, { timeout: 5_000 }).toBeGreaterThanOrEqual(4);
    // A timer can end a little early.
    for (const [index, least] of [50, 100, 200].entries()) expect(times[index + 1]! - times[index]!).toBeGreaterThan(200 + least - 5);
    refused = false;
    await writer.publish("a", "one", 0);
    await expect.poll(() => rings, { timeout: 5_000 }).toBeGreaterThan(0);
    // A close in the wait after a failure ends the ring, and it is not a failure.
    const before = await failures();
    refused = true;
    await expect.poll(failures, { timeout: 5_000, interval: 5 }).toBeGreaterThan(before);
    await listener.close();
    const all = await failures();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(await failures()).toBe(all);
  });
});
