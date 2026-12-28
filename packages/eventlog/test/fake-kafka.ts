/**
 * A Kafka server for the tests: the calls that the adapter uses, on one server with topics in memory. It reads and writes
 * the bytes with its own code, and not with the code of the adapter. No workflow starts a real server yet.
 */

import type { Socket } from "node:net";
import { startServer, type FakeServer } from "./fake-brokers.js";

/** One record of a fake topic. The records of one produce are one batch. */
interface FakeRecord {
  readonly offset: number;
  readonly batch: number;
  readonly key: string;
  readonly value: string | undefined;
  readonly headers: readonly (readonly [string, string])[];
}

/** The changes of a fake Kafka server. */
export interface FakeKafkaOptions {
  readonly password?: string | undefined;
  /**
   * This function gives another answer of a call, for example `Fetch probe-events`. An empty text gives no answer at all,
   * and a number is the error code of the answer.
   */
  readonly answer?: ((call: string) => string | undefined) | undefined;
  /** The highest version of Fetch that the server has. */
  readonly fetchVersion?: number;
  /** The settings of a topic that differ from the ones of its creation. */
  readonly settings?: Readonly<Record<string, string>>;
  readonly partitions?: number;
  /** This function gives the count of the last records that a read does not see yet, because a copy does not have them. */
  readonly hidden?: (() => number) | undefined;
  /** The address of a second server of the cluster, which leads each partition. The cluster then has no controller yet. */
  readonly leader?: { readonly host: string; readonly port: number } | undefined;
}

/** A fake Kafka server. */
export interface FakeKafka extends FakeServer {
  /**
   * This function removes each record that has a later record of its key, and with `tombstones` also the tombstones. The last
   * batch stays, because Kafka does not compact the file that it writes to.
   */
  compact(options?: { readonly tombstones?: boolean }): void;
  /** This function makes a topic shorter, as a new leader that did not have the last records. */
  truncate(topic: string, end: number): void;
  /** This function gives the records of a topic. */
  records(topic: string): readonly FakeRecord[];
}

const CALLS: Readonly<Record<number, readonly [name: string, version: number]>> = { 0: ["Produce", 3], 1: ["Fetch", 4], 3: ["Metadata", 4], 17: ["SaslHandshake", 1], 18: ["ApiVersions", 0], 19: ["CreateTopics", 4], 32: ["DescribeConfigs", 1], 36: ["SaslAuthenticate", 0] };

/** The CRC-32C of each half byte, one bit after the other. */
const HALF_BYTES: Uint32Array = Uint32Array.from({ length: 16 }, (_unused, half) => {
  let crc = half;
  for (let bit = 0; bit < 4; bit += 1) crc = crc & 1 ? (crc >>> 1) ^ 0x82f63b78 : crc >>> 1;
  return crc;
});

/** The CRC-32C of bytes, one half byte after the other. The steps differ from the ones of the adapter, so a fault there does not repeat here. */
function checksum(bytes: Uint8Array): number {
  let crc = ~0;
  for (let at = 0; at < bytes.length; at += 1) {
    crc ^= bytes[at]!;
    crc = (crc >>> 4) ^ HALF_BYTES[crc & 0xf]!;
    crc = (crc >>> 4) ^ HALF_BYTES[crc & 0xf]!;
  }
  return ~crc >>> 0;
}

/** A cursor over the bytes of a request. */
class Input {
  private at = 0;
  readonly bytes: Buffer;
  constructor(bytes: Buffer) {
    this.bytes = bytes;
  }
  take(size: number): Buffer {
    if (size < 0 || this.at + size > this.bytes.length) throw new Error("a bad frame");
    this.at += size;
    return this.bytes.subarray(this.at - size, this.at);
  }
  num(size: number): number {
    return size === 8 ? Number(this.take(8).readBigInt64BE()) : this.take(size).readIntBE(0, size);
  }
  str(): string | undefined {
    const size = this.num(2);
    return size < 0 ? undefined : this.take(size).toString();
  }
  zig(): number {
    let raw = 0n;
    for (let shift = 0n; ; shift += 7n) {
      const byte = BigInt(this.take(1)[0]!);
      raw |= (byte & 127n) << shift;
      if (byte < 128n) return Number((raw >> 1n) ^ -(raw & 1n));
    }
  }
  each<T>(read: () => T): T[] {
    const items: T[] = [];
    for (let count = this.num(4); count > 0; count -= 1) items.push(read());
    return items;
  }
}

const num = (size: number, value: number): Buffer => {
  const bytes = Buffer.alloc(size);
  if (size === 8) bytes.writeBigInt64BE(BigInt(value));
  else bytes.writeIntBE(value, 0, size);
  return bytes;
};
const str = (value: string | undefined): Buffer => (value === undefined ? num(2, -1) : Buffer.concat([num(2, Buffer.byteLength(value)), Buffer.from(value)]));
const many = (items: readonly Buffer[]): Buffer => Buffer.concat([num(4, items.length), ...items]);
const zig = (value: number): Buffer => {
  let raw = BigInt.asUintN(64, (BigInt(value) << 1n) ^ (BigInt(value) >> 63n));
  const bytes: number[] = [];
  for (; raw > 127n; raw >>= 7n) bytes.push(Number(raw & 127n) | 128);
  return Buffer.from([...bytes, Number(raw)]);
};
const zigBytes = (value: string | undefined): Buffer => (value === undefined ? zig(-1) : Buffer.concat([zig(Buffer.byteLength(value)), Buffer.from(value)]));

/** This function reads the batch of a produce, and throws for a batch that a real server refuses. */
function readBatch(data: Buffer): Omit<FakeRecord, "offset" | "batch">[] {
  const input = new Input(data);
  input.take(8);
  if (input.num(4) !== data.length - 12) throw new Error("a bad size of a batch");
  input.take(4);
  if (input.num(1) !== 2) throw new Error("a bad format");
  const crc = input.take(4).readUInt32BE();
  if (crc !== checksum(data.subarray(21))) throw new Error("a bad checksum");
  if (input.num(2) !== 0) throw new Error("a batch with attributes");
  const last = input.num(4);
  input.take(16);
  if (input.num(8) !== -1 || input.num(2) !== -1 || input.num(4) !== -1) throw new Error("a batch of a producer with an id");
  const records = input.each(() => {
    const record = new Input(input.take(input.zig()));
    if (record.num(1) !== 0) throw new Error("a record with attributes");
    record.zig();
    const delta = record.zig();
    const word = (): string | undefined => {
      const size = record.zig();
      return size < 0 ? undefined : record.take(size).toString();
    };
    const key = word()!;
    const value = word();
    const headers = Array.from({ length: record.zig() }, () => [word()!, word()!] as const);
    return { delta, key, value, headers };
  });
  if (records.length !== last + 1 || records.some((record, index) => record.delta !== index)) throw new Error("a bad order of a batch");
  return records.map(({ key, value, headers }) => ({ key, value, headers }));
}

/** This function writes one batch, as a server with the time of its own clock. */
function writeBatch(records: readonly FakeRecord[]): Buffer {
  const base = records[0]!.offset;
  const body = Buffer.concat([
    num(2, 8),
    num(4, records.at(-1)!.offset - base),
    num(8, 1),
    num(8, 1),
    num(8, -1),
    num(2, -1),
    num(4, -1),
    many(
      records.map(({ offset, key, value, headers }) => {
        const record = Buffer.concat([num(1, 0), zig(0), zig(offset - base), zigBytes(key), zigBytes(value), zig(headers.length), ...headers.flatMap(([name, word]) => [zigBytes(name), zigBytes(word)])]);
        return Buffer.concat([zig(record.length), record]);
      }),
    ),
  ]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(checksum(body));
  return Buffer.concat([num(8, base), num(4, body.length + 9), num(4, 0), num(1, 2), crc, body]);
}

/** This function starts a Kafka server. */
export async function startFakeKafka(options: FakeKafkaOptions = {}): Promise<FakeKafka> {
  const topics = new Map<string, { records: FakeRecord[]; end: number; readonly settings: Map<string, string> }>();
  const waiting = new Set<() => void>();
  let batches = 0;
  let port = 0;

  const read = (buffer: Buffer): { words: readonly string[]; body: Buffer; next: number } | undefined => {
    if (buffer.length < 4) return undefined;
    const next = 4 + buffer.readInt32BE();
    return buffer.length < next ? undefined : { words: [], body: buffer.subarray(4, next), next };
  };

  /** This function gives the batches from an offset. As a real server, it gives the first batch whole, and cuts the last one. */
  const batchesFrom = (records: readonly FakeRecord[], offset: number, bytes: number): Buffer => {
    const grouped = [...Map.groupBy(records, (record) => record.batch).values()].filter((batch) => batch.at(-1)!.offset >= offset);
    const written: Buffer[] = [];
    let size = 0;
    for (const batch of grouped) {
      if (size >= bytes) break;
      written.push(writeBatch(batch));
      size += written.at(-1)!.length;
    }
    return Buffer.concat(written).subarray(0, Math.max(bytes, written[0]?.length ?? 0));
  };

  const open = (socket: Socket): ((frame: { readonly body: Buffer }) => void) => {
    let allowed = options.password === undefined;
    return ({ body }) => {
      const input = new Input(body);
      const [api, version, id] = [input.num(2), input.num(2), input.num(4)];
      input.str();
      const [name, expected] = CALLS[api] ?? ["", -1];
      if (version !== expected) throw new Error("a bad version");
      if (!allowed && !name.startsWith("Sasl") && name !== "ApiVersions") throw new Error("a call before the login");
      const reply = (...parts: readonly Buffer[]): void => {
        const answer = Buffer.concat([num(4, id), ...parts]);
        if (!socket.destroyed) socket.write(Buffer.concat([num(4, answer.length), answer]));
      };
      /** This function gives the code of the answer, or `undefined` for no answer. */
      const codeOf = (topic = ""): number | undefined => {
        const changed = options.answer?.(`${name} ${topic}`.trim());
        return changed === undefined ? 0 : changed === "" ? undefined : Number(changed);
      };

      if (name === "ApiVersions") {
        const code = codeOf();
        const ranges = Object.entries(CALLS).map(([key, [call, high]]) => Buffer.concat([num(2, Number(key)), num(2, 0), num(2, call === "Fetch" ? (options.fetchVersion ?? 17) : high + 5)]));
        return code === undefined ? undefined : reply(num(2, code), many(ranges));
      }
      if (name === "SaslHandshake") return reply(num(2, input.str() === "PLAIN" ? 0 : 33), many([str("PLAIN")]));
      if (name === "SaslAuthenticate") {
        const [, , password] = input.take(input.num(4)).toString().split("\0");
        allowed = password === options.password;
        return reply(num(2, allowed ? 0 : 58), str(allowed ? undefined : "Authentication failed"), num(4, 0));
      }
      if (name === "Metadata") {
        const [topic] = input.each(() => input.str()!);
        if (input.num(1) !== 0) throw new Error("a call that makes a topic with no settings");
        const code = codeOf(topic);
        const known = topics.has(topic!);
        // A server alone gives an address that a client behind a tunnel cannot use.
        const servers = [[1, options.leader === undefined ? "fake.invalid" : "127.0.0.1", port] as const, ...(options.leader === undefined ? [] : [[2, options.leader.host, options.leader.port] as const])];
        const partition = Buffer.concat([num(2, 0), num(4, 0), num(4, servers.at(-1)![0]), many([num(4, 1)]), many([num(4, 1)])]);
        return code === undefined
          ? undefined
          : reply(num(4, 0), many(servers.map(([server, host, at]) => Buffer.concat([num(4, server), str(host), num(4, at), str(undefined)]))), str("cluster"), num(4, options.leader === undefined ? 1 : -1), many([Buffer.concat([num(2, code === 0 && !known ? 3 : code), str(topic), num(1, 0), many(known ? Array.from({ length: options.partitions ?? 1 }, () => partition) : [])])]));
      }
      if (name === "CreateTopics") {
        const [made] = input.each(() => {
          const topic = input.str()!;
          if (input.num(4) !== 1 || input.num(2) !== -1 || input.each(() => 0).length > 0) throw new Error("a bad topic");
          return [topic, new Map(input.each(() => [input.str()!, input.str()!] as const))] as const;
        });
        const [topic, settings] = made!;
        input.num(4);
        const before = topics.has(topic);
        const code = codeOf(topic) ?? 0;
        if (!before && code === 0) topics.set(topic, { records: [], end: 0, settings });
        return reply(num(4, 0), many([Buffer.concat([str(topic), num(2, before ? 36 : code), str(undefined)])]));
      }
      if (name === "DescribeConfigs") {
        const [asked] = input.each(() => {
          if (input.num(1) !== 2) throw new Error("a bad resource");
          return [input.str()!, input.each(() => input.str()!)] as const;
        });
        const [topic, names] = asked!;
        const settings = new Map([...topics.get(topic)!.settings, ...Object.entries(options.settings ?? {})]);
        const entries = names.map((one) => Buffer.concat([str(one), str(settings.get(one)), num(1, 0), num(1, 1), num(1, 0), many([Buffer.concat([str(one), str(settings.get(one)), num(1, 1)])])]));
        return reply(num(4, 0), many([Buffer.concat([num(2, codeOf(topic) ?? 0), str(undefined), num(1, 2), str(topic), many(entries)])]));
      }
      if (name === "Produce") {
        if (input.str() !== undefined || input.num(2) !== -1) throw new Error("a produce with no answer of each copy");
        input.num(4);
        const [sent] = input.each(() => [input.str()!, input.each(() => [input.num(4), input.take(input.num(4))] as const)[0]!] as const);
        const [name_, [partition, data]] = sent!;
        const code = codeOf(name_);
        if (code === undefined) return undefined;
        const topic = topics.get(name_)!;
        const base = topic.end;
        if (code === 0) {
          batches += 1;
          for (const record of readBatch(data)) topic.records.push({ ...record, batch: batches, offset: topic.end++ });
          for (const wake of waiting) wake();
        }
        return reply(many([Buffer.concat([str(name_), many([Buffer.concat([num(4, partition), num(2, code), num(8, code === 0 ? base : -1), num(8, -1)])])])]), num(4, 0));
      }
      // Fetch: an answer at once when the topic has a record, or a wait up to the time of the request.
      if (input.num(4) !== -1) throw new Error("a fetch of a server");
      const wait = input.num(4);
      input.num(4);
      input.num(4);
      input.num(1);
      const [topicName, [offset, bytes]] = input.each(() => [input.str()!, input.each(() => [input.num(4), input.num(8), input.num(4)].slice(1) as [number, number])[0]!] as const)[0]!;
      const code = codeOf(topicName);
      const topic = topics.get(topicName)!;
      const answer = (): void => {
        const short = offset > topic.end;
        const end = short ? -1 : topic.end - (options.hidden?.() ?? 0);
        clearTimeout(timer);
        waiting.delete(answer);
        reply(num(4, 0), many([Buffer.concat([str(topicName), many([Buffer.concat([num(4, 0), num(2, short ? 1 : code!), num(8, end), num(8, end), num(4, -1), (() => {
          const data = batchesFrom(topic.records.filter((record) => record.offset < end), offset, bytes);
          return Buffer.concat([num(4, data.length), data]);
        })()])])])]));
      };
      const timer = code === undefined || wait === 0 || topic.end !== offset ? undefined : setTimeout(answer, wait);
      if (code === undefined) return undefined;
      if (timer === undefined) return answer();
      waiting.add(answer);
      return undefined;
    };
  };

  const server = await startServer(read, open);
  port = server.port;
  return {
    ...server,
    records: (topic) => topics.get(topic)!.records,
    truncate(name, end) {
      const topic = topics.get(name)!;
      topic.records = topic.records.filter((record) => record.offset < end);
      topic.end = end;
    },
    compact({ tombstones = false } = {}) {
      for (const topic of topics.values()) {
        const last = new Map(topic.records.map((record) => [record.key, record.offset]));
        const written = topic.records.at(-1)?.batch;
        topic.records = topic.records.filter((record) => record.batch === written || (last.get(record.key) === record.offset && !(tombstones && record.value === undefined)));
      }
    },
  };
}
