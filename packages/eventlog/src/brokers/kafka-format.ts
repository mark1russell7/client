/**
 * The bytes of Kafka: the fields of a request and of an answer, and the record batch of the format 2.
 *
 * - Each request has a version with no compact fields. Kafka 4 still accepts these versions (KIP-896).
 * - A batch that this module writes has no compression, no producer id and no transaction.
 *
 * This module does no I/O.
 */

import { BrokerError } from "./wire.js";

/** One field or more of a request, as bytes. */
export type KafkaBytes = Buffer;

/** This function gives an integer of 1 byte. */
export function int8(value: number): KafkaBytes {
  const bytes = Buffer.alloc(1);
  bytes.writeInt8(value);
  return bytes;
}

/** This function gives an integer of 2 bytes. */
export function int16(value: number): KafkaBytes {
  const bytes = Buffer.alloc(2);
  bytes.writeInt16BE(value);
  return bytes;
}

/** This function gives an integer of 4 bytes. */
export function int32(value: number): KafkaBytes {
  const bytes = Buffer.alloc(4);
  bytes.writeInt32BE(value);
  return bytes;
}

/** This function gives an integer of 8 bytes. */
export function int64(value: number): KafkaBytes {
  const bytes = Buffer.alloc(8);
  bytes.writeBigInt64BE(BigInt(value));
  return bytes;
}

/** This function gives a text with its size in 2 bytes. An absent text has the size -1. */
export function text(value: string | undefined): KafkaBytes {
  if (value === undefined) return int16(-1);
  const bytes = Buffer.from(value);
  return Buffer.concat([int16(bytes.length), bytes]);
}

/** This function gives bytes with their size in 4 bytes. */
export function sized(value: Buffer): KafkaBytes {
  return Buffer.concat([int32(value.length), value]);
}

/** This function gives a list with its count in 4 bytes. */
export function list(items: readonly KafkaBytes[]): KafkaBytes {
  return Buffer.concat([int32(items.length), ...items]);
}

/** A reader of the fields of an answer. A field after the end of the bytes is a `RangeError`. */
export interface KafkaReader {
  /** This function gives the count of the bytes that the reader did not read. */
  rest(): number;
  int8(): number;
  int16(): number;
  int32(): number;
  int64(): number;
  /** This function reads an integer of a record: 7 bits in each byte, and the sign in the first bit. */
  varint(): number;
  text(): string | undefined;
  /** This function reads the next bytes. A negative size gives `undefined`. */
  bytes(size: number): Buffer | undefined;
  list<T>(read: () => T): readonly T[];
}

/** This function makes the reader of the bytes of an answer. */
export function kafkaReader(buffer: Buffer): KafkaReader {
  let at = 0;
  const step = (size: number): number => {
    at += size;
    return at - size;
  };
  const reader: KafkaReader = {
    rest: () => buffer.length - at,
    int8: () => buffer.readInt8(step(1)),
    int16: () => buffer.readInt16BE(step(2)),
    int32: () => buffer.readInt32BE(step(4)),
    int64: () => Number(buffer.readBigInt64BE(step(8))),
    varint() {
      let value = 0;
      let unit = 1;
      for (;;) {
        const byte = buffer.readUInt8(step(1));
        value += (byte & 0x7f) * unit;
        unit *= 128;
        if (byte < 0x80) return value % 2 === 0 ? value / 2 : -(value + 1) / 2;
      }
    },
    text: () => reader.bytes(reader.int16())?.toString("utf8"),
    bytes(size) {
      if (size < 0) return undefined;
      if (size > buffer.length - at) throw new RangeError("The answer ends before its field.");
      return buffer.subarray(step(size), at);
    },
    list: (read) => Array.from({ length: Math.max(0, reader.int32()) }, () => read()),
  };
  return reader;
}

/** This function gives an integer of a record. */
function varint(value: number): Buffer {
  const bytes: number[] = [];
  let rest = value < 0 ? -2 * value - 1 : 2 * value;
  for (; rest >= 128; rest = Math.floor(rest / 128)) bytes.push((rest % 128) + 128);
  return Buffer.from([...bytes, rest]);
}

/** The table of the CRC-32C, the checksum of a batch. `node:zlib` has only the CRC-32 of ZIP. */
const CRC_TABLE: Uint32Array = Uint32Array.from({ length: 256 }, (_unused, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? (value >>> 1) ^ 0x82f63b78 : value >>> 1;
  return value;
});

/** This function gives the CRC-32C (Castagnoli) of bytes. */
export function crc32c(bytes: Uint8Array): number {
  let value = 0xffffffff;
  // An index is approximately four times faster here than the iterator of the bytes, and each body goes through this loop.
  for (let at = 0; at < bytes.length; at += 1) value = CRC_TABLE[(value ^ bytes[at]!) & 0xff]! ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}

/** One record that goes to a topic. An absent value is a tombstone: the compaction then removes the records of the key. */
export interface KafkaEntry {
  readonly key: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly value: string | undefined;
}

/** One record of a topic. */
export interface KafkaRecord extends KafkaEntry {
  readonly offset: number;
}

/** This function gives the batch of some records. */
export function encodeBatch(entries: readonly KafkaEntry[], now: number): Buffer {
  const field = (value: string | undefined): Buffer => {
    if (value === undefined) return varint(-1);
    const bytes = Buffer.from(value);
    return Buffer.concat([varint(bytes.length), bytes]);
  };
  const records = entries.map(({ key, headers, value }, index) => {
    const named = Object.entries(headers);
    const body = Buffer.concat([int8(0), varint(0), varint(index), field(key), field(value), varint(named.length), ...named.flatMap(([name, word]) => [field(name), field(word)])]);
    return Buffer.concat([varint(body.length), body]);
  });
  // The checksum covers each field after it: the attributes, the last offset, the times, the producer and the records.
  const covered = Buffer.concat([int16(0), int32(entries.length - 1), int64(now), int64(now), int64(-1), int16(-1), int32(-1), list(records)]);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32c(covered));
  return Buffer.concat([int64(0), sized(Buffer.concat([int32(-1), int8(2), checksum, covered]))]);
}

/** This function reads the batches of an answer. The end of an answer can hold a part of a batch, which the next read gives. */
export function decodeBatches(buffer: Buffer): { readonly records: readonly KafkaRecord[]; readonly next: number | undefined } {
  const records: KafkaRecord[] = [];
  let next: number | undefined;
  const reader = kafkaReader(buffer);
  while (reader.rest() >= 12) {
    const base = reader.int64();
    const size = reader.int32();
    if (reader.rest() < size) break;
    const batch = kafkaReader(reader.bytes(size)!);
    batch.int32();
    if (batch.int8() !== 2) throw new BrokerError("PROTOCOL", "Kafka gave a batch that is not of the format 2.");
    const checksum = batch.int32() >>> 0;
    const covered = batch.bytes(batch.rest())!;
    if (crc32c(covered) !== checksum) throw new BrokerError("PROTOCOL", "Kafka gave a batch with a wrong checksum.");
    const inner = kafkaReader(covered);
    const attributes = inner.int16();
    // The compaction can remove the last record of a batch, so the batch has its own last offset.
    next = base + inner.int32() + 1;
    if ((attributes & 0x20) !== 0) continue;
    if ((attributes & 0x07) !== 0) throw new BrokerError("PROTOCOL", "Kafka gave a batch with a compression, and a topic of the log has none.");
    inner.bytes(30);
    for (let count = inner.int32(); count > 0; count -= 1) {
      const record = kafkaReader(inner.bytes(inner.varint())!);
      record.int8();
      record.varint();
      const offset = base + record.varint();
      const word = (): string | undefined => record.bytes(record.varint())?.toString("utf8");
      const key = word() ?? "";
      const value = word();
      const headers: Record<string, string> = Object.create(null) as Record<string, string>;
      for (let named = record.varint(); named > 0; named -= 1) headers[String(word())] = word() ?? "";
      records.push({ offset, key, headers, value });
    }
  }
  return { records, next };
}
