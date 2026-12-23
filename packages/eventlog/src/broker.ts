/**
 * The contract of a message broker, small enough that each broker can hold it. `openBrokerLog` makes a log on it.
 *
 * - A broker has topics. A topic is a list of records with a key, a body and a position. A later record has a higher position.
 * - `publish` writes a record only when the last record of its key is the expected one. Thus a second send of an event
 *   writes nothing, for an unlimited time, and two writers of one document do not lose a change.
 * - A topic with `latest` keeps only the last record of each key. The log keeps its positions, dead letters and settings there.
 * - A ring tells the other processes that a topic has new records. It holds no data, and a lost ring only delays a reader.
 *
 * `createMemoryBroker` is the reference. This module has no browser and no Node import.
 */

import { type SwitchValueId } from "./options.js";

/** One record of a topic. */
export interface BrokerRecord {
  /** The position in the topic, from 1. The positions can have gaps. */
  readonly position: number;
  readonly key: string;
  readonly body: string;
}

/**
 * The answer of a publish.
 *
 * - `published`: the broker has the record at `position`.
 * - `held`: the last record of the key is not the expected one, and nothing changed. `record` is the last record. It is
 *   absent when another process removed it in that time.
 */
export type PublishResult = { readonly kind: "published"; readonly position: number } | { readonly kind: "held"; readonly record?: BrokerRecord | undefined };

/** One topic of a broker. */
export interface BrokerTopic {
  /** This function adds a record when the last record of the key is at `expected`. The value 0 expects no record. */
  publish(key: string, body: string, expected: number): Promise<PublishResult>;
  /** This function gives the last record of a key. */
  last(key: string): Promise<BrokerRecord | undefined>;
  /** This function gives the first records after a position, in order. Only a topic with no record after it gives an empty list. */
  read(after: number, limit: number): Promise<readonly BrokerRecord[]>;
  /** This function removes records by their positions. A record that is not there changes nothing. */
  remove(records: readonly Pick<BrokerRecord, "key" | "position">[]): Promise<void>;
  /** This function gives the highest position that the topic gave. A removal does not lower it. */
  head(): Promise<number>;
}

/** The names of the topics of a log. */
export type BrokerTopicName = "events" | "consumers" | "letters" | "state";

/** A connection to a broker for one log. */
export interface Broker {
  /** The name of the system, for example `nats`. The telemetry has it as `messaging.system`. */
  readonly name: string;
  /** What the broker holds before the answer of a publish. */
  readonly durability: readonly SwitchValueId<"durability">[];
  /** This function opens a topic, and makes it when the broker does not have it. */
  topic(name: BrokerTopicName, options: { readonly latest: boolean }): Promise<BrokerTopic>;
  /** This function rings the other processes. */
  ring(): Promise<void>;
  /** This function sets the function that starts at each ring. A broker can also give the rings of this process. */
  onRing(listener: () => void): Promise<void>;
  close(): Promise<void>;
}

/** This function makes a broker in the memory of this process. Two logs on one broker are two processes of one log. */
export function createMemoryBroker(): Broker {
  const topics = new Map<BrokerTopicName, BrokerTopic>();
  const listeners = new Set<() => void>();

  const open = (latest: boolean): BrokerTopic => {
    const records = new Map<number, BrokerRecord>();
    const keys = new Map<string, number>();
    let head = 0;
    const lastOf = (key: string): BrokerRecord | undefined => records.get(keys.get(key) ?? 0);
    return {
      publish(key, body, expected) {
        const before = lastOf(key);
        if ((before?.position ?? 0) !== expected) return Promise.resolve({ kind: "held", record: before });
        head += 1;
        if (latest) records.delete(expected);
        records.set(head, { position: head, key, body });
        keys.set(key, head);
        return Promise.resolve({ kind: "published", position: head });
      },
      last: (key) => Promise.resolve(lastOf(key)),
      // A map keeps the order of its inserts, which is the order of the positions.
      read: (after, limit) => Promise.resolve([...records.values()].filter((record) => record.position > after).slice(0, limit)),
      remove(gone) {
        for (const { key, position } of gone) {
          records.delete(position);
          if (keys.get(key) === position) keys.delete(key);
        }
        return Promise.resolve();
      },
      head: () => Promise.resolve(head),
    };
  };

  return {
    name: "memory",
    durability: ["memory"],
    topic(name, { latest }) {
      const topic = topics.get(name) ?? open(latest);
      topics.set(name, topic);
      return Promise.resolve(topic);
    },
    ring() {
      for (const listener of listeners) listener();
      return Promise.resolve();
    },
    onRing(listener) {
      listeners.add(listener);
      return Promise.resolve();
    },
    close: () => Promise.resolve(),
  };
}
