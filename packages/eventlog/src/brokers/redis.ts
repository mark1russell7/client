/**
 * The broker Redis Streams, on the protocol RESP3 over TCP. The server is Redis 7 or later, or a server that agrees with it.
 *
 * - A topic is three keys: the stream, the last position of each key, and the counter of the positions. The entry of the
 *   position 7 has the id `7-0`.
 * - Each conditional write is one Lua script, so no other client can write between its check and its write.
 * - All keys have the hash tag `{<log>}`, so a cluster keeps them on one node.
 * - A ring is an empty message on the channel `<log>:ring`.
 * - Redis keeps the data in its memory. Only with `appendonly yes` and `appendfsync always` does the disk have a record
 *   before the answer. The connection reads the two settings, and then the durability is `sync`. Each other setting is `memory`.
 */

import { type Broker, type BrokerRecord, type BrokerTopic } from "../broker.js";
import { type SwitchValueId } from "../options.js";
import { BrokerError, logName, openWire, type BrokerAddress, type WireSession } from "./wire.js";

/** The port of a Redis server. */
export const REDIS_PORT: number = 6379;

/** The highest count of entries of one read, so one answer stays small. */
const MOST_ENTRIES: number = 100;

/**
 * The script of a publish. KEYS: the stream, the positions of the keys, the counter. ARGV: the key, the body, the
 * expected position, and 1 for a topic that keeps only the last record of a key.
 */
export const PUBLISH_SCRIPT: string = `local last = redis.call('HGET', KEYS[2], ARGV[1]) or '0'
if last ~= ARGV[3] then
  if last == '0' then return {0} end
  return {0, tonumber(last), redis.call('XRANGE', KEYS[1], last .. '-0', last .. '-0')[1][2][4]}
end
local position = redis.call('INCR', KEYS[3])
redis.call('XADD', KEYS[1], position .. '-0', 'key', ARGV[1], 'body', ARGV[2])
redis.call('HSET', KEYS[2], ARGV[1], position)
if ARGV[4] == '1' and last ~= '0' then redis.call('XDEL', KEYS[1], last .. '-0') end
return {1, position}`;

/** The script that gives the last record of a key: its position and its body. KEYS: the stream, the positions. ARGV: the key. */
export const LAST_SCRIPT: string = `local last = redis.call('HGET', KEYS[2], ARGV[1])
if not last then return {} end
return {tonumber(last), redis.call('XRANGE', KEYS[1], last .. '-0', last .. '-0')[1][2][4]}`;

/** The script that removes records. KEYS: the stream, the positions. ARGV: a position and a key for each record. */
export const REMOVE_SCRIPT: string = `for i = 1, #ARGV, 2 do
  redis.call('XDEL', KEYS[1], ARGV[i] .. '-0')
  if redis.call('HGET', KEYS[2], ARGV[i + 1]) == ARGV[i] then redis.call('HDEL', KEYS[2], ARGV[i + 1]) end
end
return 0`;

/** The count of the records of one call of the script that removes. A script stops each other client of the server. */
const MOST_REMOVED: number = 500;

/** A value of RESP3. A map is a list of its keys and values in turn. */
type RespValue = string | number | null | RespError | RespPush | readonly RespValue[];

/** An error of one command. */
class RespError {
  readonly text: string;
  constructor(text: string) {
    this.text = text;
  }
}

/** A message that is no answer of a command. */
class RespPush {
  readonly items: readonly RespValue[];
  constructor(items: readonly RespValue[]) {
    this.items = items;
  }
}

/** This function reads one value at a position. It gives the value and the position after it, or `undefined` for a part of a value. */
function readValue(buffer: Buffer, at: number): readonly [RespValue, number] | undefined {
  const end = buffer.indexOf("\r\n", at);
  if (end < 0) return undefined;
  const text = buffer.toString("utf8", at + 1, end);
  const start = end + 2;
  switch (String.fromCharCode(buffer[at]!)) {
    case "+":
      return [text, start];
    case "-":
      return [new RespError(text), start];
    case ":":
      return [Number(text), start];
    case "_":
      return [null, start];
    case "$": {
      const size = Number(text);
      return buffer.length < start + size + 2 ? undefined : [buffer.toString("utf8", start, start + size), start + size + 2];
    }
    case "*":
      return readItems(buffer, start, Number(text), (items) => items);
    case "%":
      return readItems(buffer, start, Number(text) * 2, (items) => items);
    case ">":
      return readItems(buffer, start, Number(text), (items) => new RespPush(items));
    default:
      throw new BrokerError("PROTOCOL", "The server gave a value of an unknown type.");
  }
}

/** This function reads the items of a list. */
function readItems(buffer: Buffer, start: number, count: number, make: (items: readonly RespValue[]) => RespValue): readonly [RespValue, number] | undefined {
  const items: RespValue[] = [];
  let at = start;
  while (items.length < count) {
    const one = readValue(buffer, at);
    if (one === undefined) return undefined;
    items.push(one[0]);
    at = one[1];
  }
  return [make(items), at];
}

/** The protocol of one connection. */
interface RedisSession extends WireSession {
  /** This function sends a command. The answers come in the order of the commands. */
  command(...words: readonly (string | number)[]): Promise<RespValue>;
}

/** This function makes the protocol of one connection. */
function redisSession(write: (data: string) => void, { user = "default", password, log }: BrokerAddress, ring: () => void): RedisSession {
  const waiting: { resolve(value: RespValue): void; reject(error: BrokerError): void }[] = [];
  let buffer: Buffer = Buffer.alloc(0);

  const command = (...words: readonly (string | number)[]): Promise<RespValue> => {
    write(encode(words));
    return new Promise((resolve, reject) => void waiting.push({ resolve, reject }));
  };
  return {
    command,
    async start() {
      await command("HELLO", 3, ...(password === undefined ? [] : ["AUTH", user, password]));
      // The server answers a subscription with a push, so no command waits for it.
      write(encode(["SUBSCRIBE", `${log}:ring`]));
    },
    end(error) {
      for (const one of waiting.splice(0)) one.reject(error);
    },
    receive(chunk) {
      buffer = Buffer.concat([buffer, chunk]);
      let at = 0;
      for (let one = readValue(buffer, at); one !== undefined; one = readValue(buffer, at)) {
        const [value] = one;
        at = one[1];
        if (value instanceof RespPush) {
          if (value.items[0] === "message") ring();
          continue;
        }
        const next = waiting.shift();
        // The text of an error can quote the arguments of the command, so the error has only its first word.
        if (value instanceof RespError) next?.reject(new BrokerError("REFUSED", `Redis refused the command: ${value.text.split(" ", 1)[0]!}`));
        else next?.resolve(value);
      }
      buffer = buffer.subarray(at);
    },
  };
}

/** This function gives the bytes of a command. */
function encode(words: readonly (string | number)[]): string {
  return `*${String(words.length)}\r\n${words.map((word) => `$${String(Buffer.byteLength(String(word)))}\r\n${String(word)}\r\n`).join("")}`;
}

/** This function reads an answer that is a list. */
function listOf(value: RespValue): readonly RespValue[] {
  if (!Array.isArray(value)) throw new BrokerError("PROTOCOL", "Redis gave an answer that is not a list.");
  return value as readonly RespValue[];
}

/** This function opens a log on Redis Streams. It does the login, so a bad address or a bad password is an error here. */
export async function connectRedis(address: BrokerAddress): Promise<Broker> {
  const log = logName(address.log);
  const listeners = new Set<() => void>();
  const ring = (): void => {
    for (const listener of listeners) listener();
  };
  const wire = openWire({ host: address.host, port: address.port ?? REDIS_PORT, timeoutMs: address.timeoutMs, session: (write) => redisSession(write, address, ring) });
  const command = (...words: readonly (string | number)[]): Promise<RespValue> => wire.use((session) => session.command(...words));

  /** This function reads one setting. A server that refuses the command gives no setting. */
  const setting = async (name: string): Promise<RespValue | undefined> => {
    try {
      return listOf(await command("CONFIG", "GET", name))[1];
    } catch (error) {
      if (error instanceof BrokerError && error.code === "REFUSED") return undefined;
      throw error;
    }
  };
  let durability: readonly SwitchValueId<"durability">[];
  try {
    // The login first, because its refusal is an error and not an absent setting.
    await wire.use(() => Promise.resolve());
    const synced = (await setting("appendonly")) === "yes" && (await setting("appendfsync")) === "always";
    durability = synced ? ["memory", "file", "sync"] : ["memory"];
  } catch (error) {
    wire.close();
    throw error;
  }

  return {
    name: "redis",
    durability,
    topic(name, { latest }): Promise<BrokerTopic> {
      const [stream, keys, counter] = [`{${log}}:${name}`, `{${log}}:${name}:keys`, `{${log}}:${name}:head`];
      return Promise.resolve({
        async publish(key, body, expected) {
          const [done, position, held] = listOf(await command("EVAL", PUBLISH_SCRIPT, 3, stream, keys, counter, key, body, expected, latest ? 1 : 0));
          if (done === 1) return { kind: "published", position: Number(position) };
          return { kind: "held", record: position === undefined ? undefined : { position: Number(position), key, body: String(held) } };
        },
        async last(key) {
          const [position, body] = listOf(await command("EVAL", LAST_SCRIPT, 2, stream, keys, key));
          return position === undefined ? undefined : { position: Number(position), key, body: String(body) };
        },
        async read(after, limit) {
          const entries = listOf(await command("XRANGE", stream, `${String(after + 1)}-0`, "+", "COUNT", Math.min(limit, MOST_ENTRIES)));
          return entries.map((entry): BrokerRecord => {
            const [id, fields] = listOf(entry);
            const [, key, , body] = listOf(fields!);
            return { position: Number.parseInt(String(id), 10), key: String(key), body: String(body) };
          });
        },
        async remove(gone) {
          for (let start = 0; start < gone.length; start += MOST_REMOVED) {
            await command("EVAL", REMOVE_SCRIPT, 2, stream, keys, ...gone.slice(start, start + MOST_REMOVED).flatMap(({ position, key }) => [position, key]));
          }
        },
        head: async () => Number((await command("GET", counter)) ?? 0),
      });
    },
    ring: async () => void (await command("PUBLISH", `${log}:ring`, "")),
    onRing(listener) {
      listeners.add(listener);
      return Promise.resolve();
    },
    close() {
      wire.close();
      return Promise.resolve();
    },
  };
}
