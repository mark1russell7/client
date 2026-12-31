/**
 * The broker Kafka, on its own protocol over TCP. The server is Kafka 2.4 or later. Kafka 4 is in this range.
 *
 * - A topic is one Kafka topic `<log>-<topic>` with one partition, so all records have one order. The position 7 is the offset 6.
 * - Kafka has no conditional publish. Each process writes its record with the position that it expects, and then reads the
 *   topic up to that record. The order of the partition decides, so each process gives the same verdict (`kafka-index.ts`).
 * - Kafka removes no record at a position. A removal writes a tombstone, and the compaction then removes the body. A read
 *   gives the record no more from the tombstone. The body leaves the disk approximately one day later, at a later append.
 *   Kafka does not compact the file that it writes to, and only an append starts a new file.
 * - A process reads each topic one time when it opens it. It keeps one small entry for each record in its memory, and no
 *   body of an event. Thus the open of a large log takes a long time.
 * - The mark of a removed event stays for ten minutes or more. A later removal of the same process then removes it too.
 * - The address has one server, and the open of the broker needs it. After that, each server of the cluster can answer.
 * - Kafka has no message that it does not keep. A ring is a wait for the next record, on a second connection.
 * - Each copy in sync has the record in its memory before the answer, and the disk has it later. Thus the durability is `file`.
 *
 * TLS is not in this version. The login is SASL PLAIN.
 */

import { randomBytes } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";
import { chunk } from "@mark1russell7/collections";
import { backoffDelay, doublingBackoff } from "@mark1russell7/service/backoff";
import { type Broker, type BrokerRecord, type BrokerTopic, type BrokerTopicName } from "../broker.js";
import { decodeBatches, encodeBatch, int16, int32, int64, int8, kafkaReader, list, sized, text, type KafkaBytes, type KafkaEntry, type KafkaReader, type KafkaRecord } from "./kafka-format.js";
import { logBrokerFailure, observeBroker } from "../telemetry.js";
import { createKafkaIndex, logKey, NAME_LETTERS } from "./kafka-index.js";
import { BrokerError, DEFAULT_TIMEOUT_MS, logName, openWire, type BrokerAddress, type Wire, type WireSession } from "./wire.js";

/** The port of a Kafka server. */
export const KAFKA_PORT: number = 9092;

/** A call of the protocol: its number, and its version with no compact fields. */
type Api = readonly [key: number, version: number];
const PRODUCE: Api = [0, 3];
const FETCH: Api = [1, 4];
const METADATA: Api = [3, 4];
const SASL_HANDSHAKE: Api = [17, 1];
const API_VERSIONS: Api = [18, 0];
const CREATE_TOPICS: Api = [19, 4];
const DESCRIBE_CONFIGS: Api = [32, 1];
const SASL_AUTHENTICATE: Api = [36, 0];

/** The codes of Kafka that this module knows. */
const OUT_OF_RANGE = 1;
const NO_TOPIC = 3;
const TOO_LATE = 7;
const TOPIC_EXISTS = 36;
/** The codes of a partition whose leader moves, or that has too few copies in sync. The caller can call again. */
const NO_LEADER = 5;
const NOT_THE_LEADER = 6;
const MOVES: readonly number[] = [NO_TOPIC, NO_LEADER, NOT_THE_LEADER, 9, 19, 20, 41];

/**
 * The settings of a topic. The compaction must not remove a record that a slow reader needs. Thus a new record stays for
 * one hour, and a tombstone stays for a week. The clock is the one of the server.
 */
const SETTINGS: Readonly<Record<string, string>> = {
  "cleanup.policy": "compact",
  "compression.type": "uncompressed",
  "delete.retention.ms": "604800000",
  "max.compaction.lag.ms": "86400000",
  "message.timestamp.type": "LogAppendTime",
  "min.compaction.lag.ms": "3600000",
};

/** After this time with no read, a process reads the topic again from its start. It is shorter than the stay of a tombstone. */
const STALE_MS: number = 86_400_000;

/** The most bytes of one read, of one answer, and the most records of one removal. */
const READ_BYTES: number = 1_048_576;
const MOST_BYTES: number = 268_435_456;
const MOST_REMOVED: number = 500;

/** The pause before a call again. */
const PAUSE_MS: number = 50;

/** The wait of the ring after each failure. Without a ring, a follow reads at its own times, so a long wait loses no event. */
const RING_BACKOFF = doublingBackoff(PAUSE_MS, 5_000);

/** The host and the port of a server. */
type Place = readonly [host: string, port: number];

/** The protocol of one connection. */
interface KafkaSession extends WireSession {
  /** This function sends a request, and reads its answer. */
  request<T>(api: Api, body: KafkaBytes, read: (reader: KafkaReader) => T): Promise<T>;
}

/** The error of a server that does not lead the partition. That server did nothing, so the same call can go to the leader. */
class LeaderMoved extends BrokerError {}

/** This function throws for a code of Kafka that is an error. The code 0 is no error. */
function check(code: number, call: string): void {
  if (code === 0) return;
  if (code === NO_LEADER || code === NOT_THE_LEADER) throw new LeaderMoved("DISCONNECTED", `The Kafka partition was not ready for ${call}: code ${String(code)}.`);
  if (code === TOO_LATE) throw new BrokerError("TIMEOUT", `Kafka gave no answer to ${call} in its time limit.`);
  if (MOVES.includes(code)) throw new BrokerError("DISCONNECTED", `The Kafka partition was not ready for ${call}: code ${String(code)}.`);
  throw new BrokerError("REFUSED", `Kafka refused ${call} with the code ${String(code)}.`);
}

/** This function gives the entry of an answer, because each call of this module asks for one topic. */
function only<T>([entry]: readonly T[]): T {
  if (entry === undefined) throw new BrokerError("PROTOCOL", "Kafka gave an answer with no entry.");
  return entry;
}

/** This function makes the protocol of one connection. */
function kafkaSession(write: (data: Buffer) => void, { user, password = "" }: BrokerAddress): KafkaSession {
  const waiting = new Map<number, { read(reader: KafkaReader): void; reject(error: BrokerError): void }>();
  let buffer: Buffer = Buffer.alloc(0);
  let sent = 0;

  const request: KafkaSession["request"] = ([key, version], body, read) =>
    new Promise((resolve, reject) => {
      sent += 1;
      waiting.set(sent, { read: (reader) => resolve(read(reader)), reject });
      write(sized(Buffer.concat([int16(key), int16(version), int32(sent), text("eventlog"), body])));
    });

  return {
    request,
    async start() {
      const [code, ranges] = await request(API_VERSIONS, Buffer.alloc(0), (reader) => [reader.int16(), reader.list(() => [reader.int16(), reader.int16(), reader.int16()] as const)] as const);
      const held = ([key, version]: Api): boolean => ranges.some(([api, low, high]) => api === key && low <= version && version <= high);
      const calls = [PRODUCE, FETCH, METADATA, CREATE_TOPICS, DESCRIBE_CONFIGS, ...(user === undefined ? [] : [SASL_HANDSHAKE, SASL_AUTHENTICATE])];
      if (code !== 0 || !calls.every(held)) throw new BrokerError("REFUSED", "The server is not Kafka 2.4 or later.");
      if (user === undefined) return;
      check(await request(SASL_HANDSHAKE, text("PLAIN"), (reader) => reader.int16()), "the login with PLAIN");
      // The text of the answer can quote the user, so the error has only the code.
      check(await request(SASL_AUTHENTICATE, sized(Buffer.from(`\0${user}\0${password}`)), (reader) => reader.int16()), "the login");
    },
    end(error) {
      for (const one of waiting.values()) one.reject(error);
      waiting.clear();
    },
    receive(part) {
      buffer = Buffer.concat([buffer, part]);
      while (buffer.length >= 4) {
        const size = buffer.readInt32BE(0);
        if (size < 4 || size > MOST_BYTES) throw new BrokerError("PROTOCOL", "Kafka gave an answer with a bad size.");
        if (buffer.length < 4 + size) return;
        const reader = kafkaReader(buffer.subarray(4, 4 + size));
        buffer = buffer.subarray(4 + size);
        const id = reader.int32();
        const one = waiting.get(id);
        if (one === undefined) throw new BrokerError("PROTOCOL", "Kafka gave an answer that nobody asked for.");
        // The request stays in the list until its answer is good, so a bad answer rejects it with the connection.
        one.read(reader);
        waiting.delete(id);
      }
    },
  };
}

/** This function opens a log on Kafka. It does the login, so a bad address or a bad password is an error here. */
export async function connectKafka(address: BrokerAddress): Promise<Broker> {
  const log = logName(address.log);
  const { timeoutMs = DEFAULT_TIMEOUT_MS } = address;
  const open = (host: string, port: number): Wire<KafkaSession> => openWire({ host, port, timeoutMs, session: (write) => kafkaSession(write, address) });
  const port = address.port ?? KAFKA_PORT;
  const first = open(address.host, port);
  /** The connection to each other server of the cluster, and the connection of the ring. */
  const others = new Map<string, Wire<KafkaSession>>();
  const stop = new AbortController();
  const wireOf = (name: string, host: string, at: number): Wire<KafkaSession> => {
    stop.signal.throwIfAborted();
    const wire = others.get(name) ?? open(host, at);
    others.set(name, wire);
    return wire;
  };

  const nameOf = ([host, at]: Place): string => `${host}:${String(at)}`;
  const home: Place = [address.host, port];
  const serverWire = (place: Place): Wire<KafkaSession> => (nameOf(place) === nameOf(home) ? first : wireOf(nameOf(place), ...place));
  /** The servers of the cluster that this process knows. The one that answered last is first. */
  let known: ReadonlyMap<string, Place> = new Map([[nameOf(home), home]]);
  /** This function does work that each server can do. It asks the next server after an error, and gives the first error when all fail. */
  const anyServer = async <T>(work: (session: KafkaSession, place: Place) => Promise<T>): Promise<T> => {
    const errors: unknown[] = [];
    for (const place of known.values()) {
      try {
        const answer = await serverWire(place).use((session) => work(session, place));
        known = new Map([[nameOf(place), place], ...known]);
        return answer;
      } catch (error) {
        errors.push(error);
      }
    }
    throw errors[0];
  };

  /** This function gives the server that leads the partition of a topic, and the server that makes topics. With the code 0, the leader is there. */
  const metadata = (topic: string): Promise<{ readonly code: number; readonly leader: Place | undefined; readonly controller: Place; readonly partitions: number }> =>
    anyServer((session, asked) =>
      session.request(METADATA, Buffer.concat([list([text(topic)]), int8(0)]), (reader) => {
        reader.int32();
        const servers = new Map(reader.list(() => [reader.int32(), [String(reader.text()), reader.int32()], reader.text()] as const).map(([id, place]) => [id, place as Place] as const));
        reader.text();
        const controller = reader.int32();
        // A cluster of one server can be behind a tunnel, where its own address is not good. The address that gave this answer is.
        const place = (id: number | undefined): Place | undefined => (servers.size === 1 ? asked : servers.get(id ?? -1));
        if (servers.size > 1) known = new Map([...known, ...[...servers.values()].map((one) => [nameOf(one), one] as const)]);
        const topics = reader.list(() => {
          const code = reader.int16();
          reader.text();
          reader.int8();
          const partitions = reader.list(() => {
            const problem = reader.int16();
            reader.int32();
            const leader = reader.int32();
            reader.list(() => reader.int32());
            reader.list(() => reader.int32());
            return { problem, leader };
          });
          const leader = place(partitions[0]?.leader);
          const problem = [code, ...partitions.map((one) => one.problem), leader === undefined ? NO_LEADER : 0].find((one) => one !== 0);
          return { code: problem ?? 0, leader, partitions: partitions.length };
        });
        return { ...only(topics), controller: place(controller) ?? asked };
      }),
    );

  /** This function makes the topic when the cluster does not have it, waits for its leader, and gives the leader. */
  const leaderOf = async (topic: string): Promise<Place> => {
    const end = performance.now() + timeoutMs;
    for (;;) {
      const { code, leader, controller, partitions } = await metadata(topic);
      if (code === 0) {
        if (partitions !== 1) throw new BrokerError("REFUSED", `The Kafka topic has ${String(partitions)} partitions, and a log has one.`);
        return leader!;
      }
      if (code === NO_TOPIC) {
        const settings = Object.entries(SETTINGS).map(([name, value]) => Buffer.concat([text(name), text(value)]));
        // The copies -1 is the default of the cluster.
        const body = Buffer.concat([list([Buffer.concat([text(topic), int32(1), int16(-1), list([]), list(settings)])]), int32(timeoutMs), int8(0)]);
        const made = await serverWire(controller).use((session) =>
          session.request(CREATE_TOPICS, body, (reader) => {
            reader.int32();
            return only(reader.list(() => [reader.text(), reader.int16(), reader.text()] as const))[1];
          }),
        );
        if (made !== TOPIC_EXISTS) check(made, "a new topic");
      } else if (!MOVES.includes(code)) check(code, "a topic");
      if (performance.now() > end) check(code, "a topic");
      await pause(PAUSE_MS);
    }
  };

  /** This function refuses a topic with other settings, because Kafka can then remove an event. */
  const checkSettings = async (topic: string): Promise<void> => {
    const names = Object.keys(SETTINGS);
    const body = Buffer.concat([list([Buffer.concat([int8(2), text(topic), list(names.map(text))])]), int8(0)]);
    // A throw in the reader closes the connection for each other call, so the check of the code comes after it.
    const [code, found] = await anyServer((session) =>
      session.request(DESCRIBE_CONFIGS, body, (reader) => {
        reader.int32();
        return only(reader.list(() => {
          const problem = reader.int16();
          reader.text();
          reader.int8();
          reader.text();
          const entries = reader.list(() => {
            const entry = [reader.text(), reader.text()] as const;
            reader.bytes(3);
            reader.list(() => [reader.text(), reader.text(), reader.int8()]);
            return entry;
          });
          return [problem, entries] as const;
        }));
      }),
    );
    check(code, "the settings of a topic");
    const wrong = names.find((name) => new Map(found).get(name) !== SETTINGS[name]);
    if (wrong !== undefined) throw new BrokerError("REFUSED", `The Kafka topic has another value of ${wrong} than ${SETTINGS[wrong]!}.`);
  };

  /**
   * This function reads the topic from an offset. It gives the end of the topic too. A topic that is shorter than the offset
   * lost records, or a person made it again. The answer is then `lost`.
   */
  const fetch = (wire: Wire<KafkaSession>, topic: string, offset: number, { bytes, waitMs }: { readonly bytes: number; readonly waitMs: number }): Promise<{ readonly end: number; readonly records: readonly KafkaRecord[]; readonly next: number | undefined; readonly lost: boolean }> =>
    wire.use((session) =>
      session.request(FETCH, Buffer.concat([int32(-1), int32(waitMs), int32(1), int32(READ_BYTES), int8(0), list([Buffer.concat([text(topic), list([Buffer.concat([int32(0), int64(offset), int32(bytes)])])])])]), (reader) => {
        reader.int32();
        const partitions = reader.list(() => {
          reader.text();
          return reader.list(() => {
            reader.int32();
            const code = reader.int16();
            const end = reader.int64();
            reader.int64();
            // The list of the transactions is absent, because the read does not ask for it.
            reader.int32();
            return { code, end, data: reader.bytes(Math.max(0, reader.int32()))! };
          });
        });
        return only(partitions.flat());
      }).then(({ code, end, data }) => {
        const lost = code === OUT_OF_RANGE && offset > 0;
        if (!lost) check(code, "a read");
        return { end, lost, ...decodeBatches(data) };
      }),
    );

  /** This function gives the offset after a page. The file that Kafka writes to has a record, so a page before the end is not empty. */
  const nextOf = ({ next }: { readonly next: number | undefined }): number => {
    if (next === undefined) throw new BrokerError("PROTOCOL", "The Kafka topic lost a record.");
    return next;
  };

  /** The server that leads each topic. After an error, the next call asks for the leader again. */
  const leaders = new Map<string, Promise<Place>>();
  /**
   * This function does work on the server that leads a topic. When that server is not the leader, it asks for the leader and
   * does the work again, up to the time limit. A new topic has this state for a short time, and a cluster has it after each move.
   */
  const onLeader = async <T>(topic: string, work: (server: Place) => Promise<T>): Promise<T> => {
    const end = performance.now() + timeoutMs;
    for (;;) {
      const known = leaders.get(topic) ?? leaderOf(topic);
      leaders.set(topic, known);
      const server = await known.catch((error: unknown) => {
        leaders.delete(topic);
        throw error;
      });
      try {
        return await work(server);
      } catch (error) {
        leaders.delete(topic);
        if (!(error instanceof LeaderMoved) || performance.now() > end) throw error;
      }
      await pause(PAUSE_MS);
    }
  };

  const openTopic = async (name: BrokerTopicName, latest: boolean): Promise<BrokerTopic> => {
    const topic = `${log}-${name}`;
    await onLeader(topic, () => checkSettings(topic));
    const index = createKafkaIndex({ latest, now: () => performance.now() });
    /** The next offset of the index, the records that wait for the end of a read, and the time of the last whole read. */
    let next = 0;
    let partial: KafkaRecord[] = [];
    let offset = 0;
    const clocks = (): readonly [number, number] => [performance.now(), Date.now()];
    let readAt = clocks();
    /** The first clock stops while the computer sleeps, and a person can set the second one. A long time on one of them is a long time. */
    const isStale = (): boolean => clocks().some((time, clock) => time - readAt[clock]! > STALE_MS);

    const read = (from: number, bytes: number): ReturnType<typeof fetch> => onLeader(topic, (server) => fetch(serverWire(server), topic, from, { bytes, waitMs: 0 }));

    /** This function makes the next read start at the first record of the topic. */
    const restart = (): void => {
      index.clear();
      [next, offset, partial] = [0, 0, []];
    };
    /** This function takes all records up to the end of the topic. A cut keeps the records that it has. */
    const follow = async (): Promise<void> => {
      if (isStale()) restart();
      const started = clocks();
      for (let end = Number.POSITIVE_INFINITY; offset < end; ) {
        const page = await read(offset, READ_BYTES);
        if (page.lost) {
          logBrokerFailure({ system: "kafka", topic: name, operation: "read" }, new BrokerError("PROTOCOL", "The Kafka topic is shorter than at the last read."));
          restart();
          continue;
        }
        end = page.end;
        if (offset >= end) break;
        const from = offset;
        offset = nextOf(page);
        // A topic of events can be larger than the memory, and its index has no use for a body. An absent value is a tombstone.
        const records = page.records.filter((record) => record.offset >= from);
        partial.push(...(latest ? records : records.map((record) => ({ ...record, value: record.value === undefined ? undefined : "" }))));
      }
      index.apply(partial);
      [next, partial, readAt] = [offset, [], started];
    };
    let running: Promise<void> = Promise.resolve();
    let queued: Promise<void> | undefined;
    /** This function takes each record that the topic has. The calls of one moment share one read. */
    const sync = (): Promise<void> => {
      queued ??= running.catch(() => undefined).then(() => {
        queued = undefined;
        running = follow();
        return running;
      });
      return queued;
    };
    /** This function waits until the index has a position. */
    const reach = async (position: number): Promise<void> => {
      const end = performance.now() + timeoutMs;
      for (await sync(); next < position; await sync()) {
        if (performance.now() > end) throw new BrokerError("TIMEOUT", "Kafka did not give a record that it has.");
        await pause(PAUSE_MS);
      }
    };

    /** This function writes records one after the other, and gives the position of the last one. */
    const produce = (entries: readonly KafkaEntry[]): Promise<number> => {
      const body = Buffer.concat([text(undefined), int16(-1), int32(timeoutMs), list([Buffer.concat([text(topic), list([Buffer.concat([int32(0), sized(encodeBatch(entries, Date.now()))])])])])]);
      return onLeader(topic, (server) =>
        serverWire(server).use(async (session) => {
          const answers = await session.request(PRODUCE, body, (reader) => reader.list(() => [reader.text(), reader.list(() => [reader.int32(), reader.int16(), reader.int64(), reader.int64()] as const)] as const));
          const [, code, first] = only(answers.flatMap(([, partitions]) => partitions));
          check(code, "a record");
          return first + entries.length;
        }),
      );
    };
    const newName = (): string => randomBytes((NAME_LETTERS * 3) / 4).toString("base64url");
    /** This function removes the records that the keys do not need. A failure is a log record, and it leaves them for the next time. */
    const tidy = (keys: Iterable<string>): void => {
      const entries = [...keys].flatMap((key) => index.tidy(key, newName));
      if (entries.length > 0) void observeBroker({ system: "kafka", topic: name, operation: "tidy" }, () => produce(entries)).catch(() => undefined);
    };

    const lastOf = async (key: string): Promise<BrokerRecord | undefined> => {
      const put = index.last(key);
      if (put === undefined) return undefined;
      const { position } = put;
      const body = put.body ?? (await read(position - 1, 1)).records.find((record) => record.offset === position - 1)?.value;
      if (body === undefined) throw new BrokerError("PROTOCOL", "The Kafka topic lost a record.");
      return { position, key, body };
    };
    const last = async (key: string): Promise<BrokerRecord | undefined> => {
      await sync();
      return lastOf(key);
    };

    return {
      last,
      async publish(key, body, expected) {
        // An old answer of the index can only refuse too much, so the topic gives the answer again.
        if ((index.last(key)?.position ?? 0) !== expected) {
          const record = await last(key);
          if ((record?.position ?? 0) !== expected) return { kind: "held", record };
        }
        const record = `${newName()}${key}`;
        index.watch(record);
        let position: number;
        let counts: boolean;
        try {
          position = await produce([{ key: record, headers: { expected: String(expected) }, value: body }]);
          await reach(position);
        } finally {
          counts = index.verdict(record);
        }
        if (latest || !counts) tidy([key]);
        return counts ? { kind: "published", position } : { kind: "held", record: await last(key) };
      },
      async read(after, limit) {
        await sync();
        const found: BrokerRecord[] = [];
        for (let from = after; from < next && found.length < limit; ) {
          const page = await read(from, READ_BYTES);
          for (const { offset: at, key, value } of page.records) {
            if (at >= from && found.length < limit && index.isLive(at + 1)) found.push({ position: at + 1, key: logKey(key), body: value! });
          }
          from = nextOf(page);
        }
        return found;
      },
      async remove(gone) {
        await sync();
        for (const part of chunk(gone, MOST_REMOVED)) {
          const entries = part.flatMap(({ key, position }) => index.removal(key, position, newName));
          if (entries.length === 0) continue;
          await reach(await produce(entries));
          // A removal takes more old marks than it writes new ones, so the count of the marks does not grow for all time.
          tidy(new Set([...part.map((one) => one.key), ...index.due(2 * MOST_REMOVED)]));
        }
      },
      async head() {
        await sync();
        return index.head();
      },
    };
  };
  const topics = new Map<BrokerTopicName, Promise<BrokerTopic>>();

  /** This function rings at each new record of the events. After a cut it connects again. */
  const listen = async (start: number, ring: () => void): Promise<void> => {
    const topic = `${log}-events`;
    let failures = 0;
    for (let offset = start; !stop.signal.aborted; ) {
      try {
        const { end, lost } = await onLeader(topic, ([host, at]) => fetch(wireOf("ring", host, at), topic, offset, { bytes: 1, waitMs: Math.min(1_000, Math.floor(timeoutMs / 2)) }));
        if (lost || end > offset) ring();
        // The next read of a topic that is shorter than before gives its end.
        offset = lost ? 0 : Math.max(offset, end);
        failures = 0;
      } catch (error) {
        if (stop.signal.aborted) return;
        logBrokerFailure({ system: "kafka", topic: "events", operation: "listen" }, error);
        others.get("ring")?.close();
        others.delete("ring");
        failures += 1;
        await pause(backoffDelay(RING_BACKOFF, failures), undefined, { signal: stop.signal, ref: false }).catch(() => undefined);
      }
    }
  };
  const listeners = new Set<() => void>();
  let listening: Promise<void> | undefined;

  try {
    await first.use(() => Promise.resolve());
  } catch (error) {
    first.close();
    throw error;
  }

  return {
    name: "kafka",
    durability: ["memory", "file"],
    topic(name, { latest }) {
      const opened = topics.get(name) ?? openTopic(name, latest);
      topics.set(name, opened);
      opened.catch(() => topics.delete(name));
      return opened;
    },
    // The record of the append rings the other processes, so only a closed connection is an error here.
    ring: () => anyServer(() => Promise.resolve()),
    async onRing(listener) {
      listeners.add(listener);
      listening ??= (async () => {
        const topic = `${log}-events`;
        const { end } = await onLeader(topic, (server) => fetch(serverWire(server), topic, 0, { bytes: 1, waitMs: 0 }));
        void listen(end, () => {
          for (const one of listeners) one();
        });
      })().catch((error: unknown) => {
        listening = undefined;
        throw error;
      });
      await listening;
    },
    close() {
      stop.abort(new BrokerError("DISCONNECTED", "The broker is closed."));
      first.close();
      for (const wire of others.values()) wire.close();
      return Promise.resolve();
    },
  };
}
