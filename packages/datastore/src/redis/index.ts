/**
 * The entry `@procedures/datastore/redis`: an adapter that keeps the containers of the shape `key` in Redis or Valkey. It
 * keeps no tables and no files.
 *
 * - The adapter imports no client. It gets `send`, a function that sends one command, and `subscribe` for the feed.
 * - The key of the server is the id of the container, a colon and the key. The option `prefixOf` gives a different start.
 * - A container has one kind of value: a string with a JSON text, a hash, a list, a set, a sorted set or a stream.
 * - A script tests the version of a value and writes in one step. The version is a hash of the value.
 * - A list of keys uses `SCAN` with small steps. Thus the server answers other clients during a list. The command `KEYS` stops them, so the adapter does not send it.
 */

import { StorageListeners } from "@procedures/collections";
import type { StoreAdapter, StoreContainer } from "../contract/adapter.js";
import type { CapabilityLine, CapabilityList } from "../contract/capabilities.js";
import type { EntryChange, StorePage } from "../contract/key-space.js";
import { listWithoutTables, WITHOUT_TABLES } from "../contract/no-tables.js";
import { compareNames } from "../contract/order.js";
import { DatastoreRefusal } from "../contract/refusal.js";
import { keyFamily, type KeyRecords } from "../key/family.js";
import { REDIS_KINDS, type RedisKind } from "./kinds.js";
import { redisNative } from "./native.js";
import { ADD, READ, WRITE } from "./scripts.js";

export { REDIS_KINDS, type RedisKind, type RedisKindRecord } from "./kinds.js";

/** This function makes a line that a contract test shows. */
const line = (how: string): CapabilityLine => ({ level: "store", how, evidence: "contract" });

/** The capability list of the Redis adapter with the option `subscribe`. */
export const REDIS_CAPABILITIES: CapabilityList = listWithoutTables({
  "key-value": line("A key of the server has the value of one key, in the kind of its container."),
  "key-scan": line("SCAN reads the keys in small steps, and the adapter sorts the names of a page."),
  "key-expiry": line("The server removes a key at the end of its time."),
  "key-swap": line("A script tests the hash of the value and writes in one step."),
  "key-count": line("A script tests that the value is a number and adds to it in one step. The kind of the container is a string."),
  "key-feed": { ...line("The server tells each change of a key. The connection gets no change from before its start."), needs: "The setting notify-keyspace-events of the server, for example KEA." },
  "native-read": { ...line("A text is a script. The server does it with EVAL_RO, and it refuses each command that writes."), needs: "Redis 7 or later, or Valkey." },
  "native-write": line("The server does the script as one step, after the caller confirms it. A script that fails keeps the writes before the error."),
});

/** The adapter has no `subscribe`, so it has no feed. */
const NO_FEED: CapabilityLine = { level: "none", how: "The adapter is open without the option subscribe.", evidence: "contract" };

/** The options of `redisAdapter`. */
export interface RedisAdapterOptions {
  /**
   * This function sends one command and gives its reply in the form of the protocol RESP2. For example, it is
   * `(words) => client.sendCommand([...words])` for the package `redis`.
   */
  readonly send: (words: readonly string[]) => Promise<unknown>;
  /** This function starts `PSUBSCRIBE` for a pattern on its own connection, and gives a function that ends it. */
  readonly subscribe?: ((pattern: string, listener: (channel: string, message: string) => void) => Promise<() => void>) | undefined;
  /** The number of the database of the connection. The feed needs it. The default is 0. */
  readonly database?: number | undefined;
  /** This function gives the start of each key of a container. The default is the id of the container and a colon. */
  readonly prefixOf?: ((container: StoreContainer) => string) | undefined;
  /** The kind of the values of a container, by its id. The default is `string`. */
  readonly kinds?: Readonly<Record<string, RedisKind>> | undefined;
  /** The reason why the store is open for reads only. */
  readonly readOnly?: string | undefined;
  /** This function ends the connection. Without it, the caller ends it. */
  readonly close?: (() => Promise<void>) | undefined;
}

/** The number of keys that the server looks at in one step of a list. */
const SCAN_STEP = "1000";

/** The events of the server that remove a key, and the events that do not change its value. */
const REMOVES: ReadonlySet<string> = new Set(["del", "expired", "evicted", "rename_from"]);
const NO_CHANGE: ReadonlySet<string> = new Set(["expire", "persist", "new"]);

/** This function gives a pattern of the server that finds one text only. */
const exactly = (text: string): string => text.replace(/[*?[\]\\]/g, "\\$&");

/** This function gives the records of one container of a server. */
export function redisRecords({ send, subscribe, database = 0 }: RedisAdapterOptions, start: string, kind: RedisKind): KeyRecords {
  const { textOf, commandsOf, title } = REDIS_KINDS[kind];
  const script = (text: string, name: string, ...words: readonly string[]): Promise<unknown> => send(["EVAL", text, "1", start + name, ...words]);
  return {
    read: async (name) => {
      const found = (await script(READ, name, kind)) as [version: string, reply: unknown] | null;
      if (found === null) return undefined;
      const [version, reply] = found;
      return { version, text: textOf(reply) };
    },
    write: async (name, text, { ms, expected }) => {
      const commands = text === undefined ? [] : commandsOf(text);
      if (commands === undefined) throw new DatastoreRefusal("BAD_ROWS", `The value of a key does not have the form of the kind ${kind}: ${title}`);
      const done = await script(WRITE, name, kind, expected === undefined ? "" : (expected ?? "-"), String(ms ?? ""), ...commands.flatMap((words) => [String(words.length), ...words]));
      return done === -1 ? "conflict" : done === 1;
    },
    names: async ({ prefix = "", after, limit }: StorePage) => {
      let names = new Set<string>();
      let cursor = "0";
      do {
        const [next, keys] = (await send(["SCAN", cursor, "MATCH", `${exactly(start + prefix)}*`, "COUNT", SCAN_STEP, "TYPE", kind])) as [string, string[]];
        cursor = next;
        for (const key of keys) {
          const name = key.slice(start.length);
          if (after === undefined || compareNames(name, after) > 0) names.add(name);
        }
        // The adapter keeps the first names only, so a large key space does not fill the memory.
        if (cursor === "0" || names.size > 10 * limit) names = new Set([...names].sort(compareNames).slice(0, limit));
      } while (cursor !== "0");
      return [...names];
    },
    ...(kind === "string" && {
      add: async (name: string, by: number, ms: number | undefined) => {
        const sum = await script(ADD, name, kind, String(by), String(ms ?? ""));
        return sum === null ? undefined : Number(sum);
      },
    }),
    ...(subscribe && {
      observe: async (listener) => {
        const channel = `__keyspace@${database}__:`;
        let last = Promise.resolve();
        // The set gives a fault of the listener to the host, so the feed goes on.
        const listeners = new StorageListeners<EntryChange>();
        const remove = listeners.add(listener);
        const stop = await subscribe(`${exactly(channel + start)}*`, (own, event) => {
          if (NO_CHANGE.has(event)) return;
          const name = own.slice(channel.length + start.length);
          last = last
            .then(async () => {
              // A write of a hash or a list removes the key first. Then the key is there again, and the next event tells the write.
              const isGone = REMOVES.has(event);
              if (!(isGone && (await send(["EXISTS", start + name])) === 1)) listeners.emit({ type: isGone ? "delete" : "set", name });
            })
            .catch(() => undefined);
        });
        return () => {
          remove();
          stop();
        };
      },
    }),
  };
}

/** This function makes an adapter of a Redis or a Valkey server. */
export function redisAdapter(options: RedisAdapterOptions): StoreAdapter {
  const { prefixOf = ({ id }) => `${id}:`, kinds = {}, readOnly, subscribe, close } = options;
  return {
    ...WITHOUT_TABLES,
    system: "redis",
    capabilities: subscribe === undefined ? { ...REDIS_CAPABILITIES, "key-feed": NO_FEED } : REDIS_CAPABILITIES,
    ...(readOnly !== undefined && { readOnly }),
    native: redisNative(options.send),
    keySpace: (container) => keyFamily(redisRecords(options, prefixOf(container), kinds[container.id] ?? "string")),
    close: async () => close?.(),
  };
}
