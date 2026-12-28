/**
 * The switch of the backends: one address picks the log, and no code of a producer or a consumer changes.
 *
 * | Address | Log |
 * |---|---|
 * | `memory:` | The memory of this process |
 * | `sqlite:<path>` | One SQLite file |
 * | `nats://[user:password@]host[:4222]/<log>` | NATS JetStream |
 * | `redis://[user:password@]host[:6379]/<log>` | Redis Streams |
 * | `kafka://[user:password@]host[:9092]/<log>` | Kafka |
 *
 * This module uses the network and the files of Node.js.
 */

import { openDatabase } from "@mark1russell7/sqlite";
import { type EventBackend } from "./backend.js";
import { type Broker } from "./broker.js";
import { openBrokerLog } from "./broker-log.js";
import { connectKafka } from "./brokers/kafka.js";
import { connectNats } from "./brokers/nats.js";
import { connectRedis } from "./brokers/redis.js";
import { type BrokerAddress } from "./brokers/wire.js";
import { createDoorbell, type Doorbell } from "./doorbell.js";
import { openLog } from "./log.js";
import { openMemoryLog, type MemoryLogOptions } from "./memory-log.js";
import { countRing } from "./telemetry.js";

export { connectKafka, KAFKA_PORT } from "./brokers/kafka.js";
export { connectNats, NATS_PORT } from "./brokers/nats.js";
export { connectRedis, REDIS_PORT } from "./brokers/redis.js";
export { BrokerError, DEFAULT_TIMEOUT_MS, type BrokerAddress, type BrokerErrorCode } from "./brokers/wire.js";

/** The options of `openEventBackend`. */
export interface EventBackendOptions extends MemoryLogOptions {
  /** The address of the log. It can hold a password, so do not write it to a log record. */
  readonly address: string;
  /** The time limit of one call of a broker, in ms. */
  readonly timeoutMs?: number | undefined;
}

/** An open log with its doorbell. The two are the input of a subscription, of a follow and of `eventlogProcedures`. */
export interface OpenEventBackend {
  readonly log: EventBackend;
  /** The doorbell rings at each append of this process, and with a broker also at each append of another process. */
  readonly doorbell: Doorbell;
  close(): Promise<void>;
}

/** The function that connects to each broker. */
const CONNECT: ReadonlyMap<string, (address: BrokerAddress) => Promise<Broker>> = new Map([
  ["nats:", connectNats],
  ["redis:", connectRedis],
  ["kafka:", connectKafka],
]);

/** This function reads the address of a broker. */
function brokerAddress(url: URL, timeoutMs: number | undefined): BrokerAddress {
  const text = (part: string): string | undefined => (part === "" ? undefined : decodeURIComponent(part));
  // The host of an IPv6 address has brackets in a URL, and not in a socket.
  return { host: url.hostname.replace(/^\[(.*)\]$/u, "$1"), port: url.port === "" ? undefined : Number(url.port), user: text(url.username), password: text(url.password), log: url.pathname.slice(1), timeoutMs };
}

/** This function opens the log of an address. It rejects for a type that asks for more than the backend holds. */
export async function openEventBackend(options: EventBackendOptions): Promise<OpenEventBackend> {
  const { address, timeoutMs, allowWeaker, ...shared } = options;
  const doorbell = createDoorbell();
  const onAppend = (): void => {
    countRing();
    doorbell.ring();
    options.onAppend?.();
  };
  if (address === "memory:") return { log: openMemoryLog({ ...shared, allowWeaker, onAppend }), doorbell, close: () => Promise.resolve() };
  if (address.startsWith("sqlite:")) {
    const db = openDatabase(address.slice("sqlite:".length));
    try {
      return { log: openLog({ ...shared, db, onAppend }), doorbell, close: () => Promise.resolve(db.close()) };
    } catch (error) {
      db.close();
      throw error;
    }
  }
  const url = URL.canParse(address) ? new URL(address) : undefined;
  const connect = CONNECT.get(url?.protocol ?? "");
  if (url === undefined || connect === undefined) throw new Error("The address of an event log starts with memory:, sqlite:, nats://, redis:// or kafka://.");
  const broker = await connect(brokerAddress(url, timeoutMs));
  try {
    return { log: await openBrokerLog({ ...shared, allowWeaker, onAppend, broker }), doorbell, close: () => broker.close() };
  } catch (error) {
    await broker.close();
    throw error;
  }
}
