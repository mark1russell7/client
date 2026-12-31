/** The documents of a container over the keys of a store, for an adapter that has keys and no documents of its own. */

import type { CapabilityId, CapabilityLine } from "../contract/capabilities.js";
import type { DocumentEntry, DocumentValue, StoreDocuments } from "../contract/documents.js";
import type { StoreKeySpace } from "../contract/key-space.js";

const line = (how: string): CapabilityLine => ({ level: "store", how, evidence: "contract" });

/** The lines of the capability list for `keyDocuments`. They go over the lines of the adapter that has the keys. */
export const KEY_DOCUMENT_LINES: Readonly<Partial<Record<CapabilityId, CapabilityLine>>> = {
  "document-value": line("The store keeps each document as the JSON value of a key."),
  "document-list": line("The index of the keys gives the documents in the order of their ids."),
  "document-swap": line("One step tests the version of the key and writes."),
  "document-expiry": line("The time limit of a document is the time limit of its key."),
};

/**
 * This function gives the documents of a container over the keys with the same id. The core checks each document before it
 * comes here.
 *
 * A key has no time limit of 0. So a write of a document whose end is in the past removes the document of that id, and no
 * read finds it.
 *
 * @param keys - The keys of the container. A store with no list of its keys gives documents with no list.
 * @param now - The clock of the store, in milliseconds.
 */
export function keyDocuments(keys: StoreKeySpace, now: () => number = Date.now): StoreDocuments {
  const entry = (id: string, { value, version }: { readonly value: unknown; readonly version: string }): DocumentEntry => ({ id, value: value as DocumentValue, version });
  return {
    get: async (id) => {
      const found = await keys.get(id);
      return found && entry(id, found);
    },
    set: async (id, value, { seconds, from, expectedVersion }) => {
      const expected = expectedVersion === undefined ? {} : { expectedVersion };
      if (seconds === undefined) return keys.set(id, value, expected);
      // A key counts its time from its write, and the time of a document can start at one of its fields
      const left = from === undefined ? seconds : (from + seconds * 1000 - now()) / 1000;
      if (left > 0) return keys.set(id, value, { ...expected, seconds: left });
      await keys.delete(id, expected);
    },
    delete: (id, options = {}) => keys.delete(id, options),
    ...(keys.entries === undefined ? {} : { list: async (page) => (await keys.entries!(page)).map((one) => entry(one.key, one)) }),
  };
}
