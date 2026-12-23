/** The records of text in memory. The memory adapter keeps its keys and the index of its files in them. */

import { StorageListeners } from "@procedures/collections";
import type { EntryChange, StorePage } from "../contract/key-space.js";
import { compareNames } from "../contract/order.js";
import type { KeyRecords, NamedText, StoredText } from "./family.js";

/** The clock of an adapter: the time in milliseconds. */
export type Clock = () => number;

/** This function makes empty records. No method waits before its last step, so each call is one step. */
export function memoryRecords(clock: Clock): KeyRecords {
  const records = new Map<string, StoredText & { readonly ends: number }>();
  const listeners = new StorageListeners<EntryChange>();
  let count = 0;
  /** This function gives a record whose time did not end. It removes a record whose time ended. */
  const find = (name: string): StoredText | undefined => {
    const found = records.get(name);
    if (found === undefined || found.ends > clock()) return found;
    records.delete(name);
    return undefined;
  };
  return {
    read: async (name) => find(name),
    write: async (name, text, { ms, expected }) => {
      const found = find(name);
      if (expected !== undefined && (found?.version ?? null) !== expected) return "conflict";
      if (text === undefined && found === undefined) return false;
      count += 1;
      if (text === undefined) records.delete(name);
      else records.set(name, { text, version: String(count), ends: ms === undefined ? Number.POSITIVE_INFINITY : clock() + ms });
      listeners.emit({ type: text === undefined ? "delete" : "set", name });
      return true;
    },
    page: async ({ prefix = "", after, limit }: StorePage) => {
      const names = [...records.keys()].filter((name) => name.startsWith(prefix) && (after === undefined || compareNames(name, after) > 0) && find(name) !== undefined);
      return names.sort(compareNames).slice(0, limit).map((name): NamedText => {
        const { text, version } = records.get(name)!;
        return { name, text, version };
      });
    },
    observe: async (listener) => listeners.add(listener),
  };
}
