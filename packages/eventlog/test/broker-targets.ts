/**
 * The brokers that the tests run on: a server of the tests for each protocol, and the real server when the environment
 * has its port. `EVENTLOG_NATS_PORT` is a NATS server with `-js`, and `EVENTLOG_REDIS_PORT` is a Redis server with
 * `appendonly yes` and `appendfsync always`. `EVENTLOG_KAFKA_PORT` is one Kafka server. CI starts the first two in `event-brokers.yml`.
 */

import { randomUUID } from "node:crypto";
import type { Broker } from "../src/index.js";
import { connectKafka, connectNats, connectRedis, type BrokerAddress } from "../src/brokers.js";
import { startFakeNats, startFakeRedis } from "./fake-brokers.js";
import { startFakeKafka } from "./fake-kafka.js";

/** One broker of the tests. */
export interface BrokerTarget {
  readonly name: string;
  readonly support: Pick<Broker, "name" | "durability">;
  /** This function gives the port of the server and the name of a new log on it. */
  start(): Promise<{ readonly port: number; readonly log: string; close(): Promise<void> }>;
  readonly connect: (address: BrokerAddress) => Promise<Broker>;
}

const NATS = { support: { name: "nats", durability: ["memory", "file"] }, connect: connectNats } as const;
const REDIS = { support: { name: "redis", durability: ["memory", "file", "sync"] }, connect: connectRedis } as const;
const KAFKA = { support: { name: "kafka", durability: ["memory", "file"] }, connect: connectKafka } as const;

/** This function gives the target of a real server, when the environment has its port. */
function real(name: string, port: string | undefined, broker: typeof NATS | typeof REDIS | typeof KAFKA): readonly BrokerTarget[] {
  return port === undefined ? [] : [{ ...broker, name, start: () => Promise.resolve({ port: Number(port), log: `probe-${randomUUID()}`, close: () => Promise.resolve() }) }];
}

export const BROKER_TARGETS: readonly BrokerTarget[] = [
  { ...NATS, name: "nats", start: async () => ({ log: "probe", ...(await startFakeNats()) }) },
  { ...REDIS, name: "redis", start: async () => ({ log: "probe", ...(await startFakeRedis({ settings: { appendonly: "yes", appendfsync: "always" } })) }) },
  { ...KAFKA, name: "kafka", start: async () => ({ log: "probe", ...(await startFakeKafka()) }) },
  ...real("nats server", process.env["EVENTLOG_NATS_PORT"], NATS),
  ...real("redis server", process.env["EVENTLOG_REDIS_PORT"], REDIS),
  ...real("kafka server", process.env["EVENTLOG_KAFKA_PORT"], KAFKA),
];
