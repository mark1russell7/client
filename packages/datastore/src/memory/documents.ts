/** The documents of the memory adapter: a map of the records of one container, in the order of their writes. */

import { canonicalJson } from "@mark1russell7/rigor-generators";
import { wordsOf } from "../contract/documents.js";
import { copyOf } from "../copy.js";
import { keyText, valuesAt } from "../document/check.js";
import type { DocumentRecord, DocumentRecords, WriteOutcome } from "../document/family.js";
import type { DocumentForm } from "../document/form.js";

/** This function compares two texts by their code points. */
function byCodePoint(a: string, b: string): number {
  const [left, right] = [[...a], [...b]];
  for (const [n, sign] of left.entries()) {
    if (n >= right.length) return 1;
    if (sign !== right[n]) return sign.codePointAt(0)! - right[n]!.codePointAt(0)!;
  }
  return left.length - right.length;
}

/** This function makes the empty records of a container. No method waits, so each method is one step. */
export function memoryRecords(form: () => DocumentForm): DocumentRecords {
  const records = new Map<string, DocumentRecord>();
  const live = (now: number): DocumentRecord[] => [...records.values()].filter(({ ends }) => ends === undefined || ends > now);
  /** This function tells if a different record has the values of a key of a record. */
  const takesKey = ({ id, value }: DocumentRecord): boolean =>
    form().keys.some(({ fields }) => {
      const text = keyText(fields, value);
      return text !== undefined && [...records.values()].some((other) => other.id !== id && keyText(fields, other.value) === text);
    });
  /** This function removes the oldest records until the container has its size. */
  const cut = (): void => {
    const { sizeLimit } = form();
    if (sizeLimit === undefined) return;
    const sizes = [...records.values()].map(({ id, value }) => ({ id, bytes: canonicalJson(value).length }));
    let bytes = sizes.reduce((sum, one) => sum + one.bytes, 0);
    // The newest record stays, also when it is larger than the limit.
    for (const one of sizes.slice(0, -1)) {
      if (bytes <= sizeLimit.bytes && records.size <= (sizeLimit.records ?? Number.POSITIVE_INFINITY)) return;
      records.delete(one.id);
      bytes -= one.bytes;
    }
  };
  const save = (record: DocumentRecord): WriteOutcome => {
    if (takesKey(record)) return "key";
    records.set(record.id, copyOf(record));
    cut();
    return "done";
  };
  return {
    read: async (id) => {
      const found = records.get(id);
      return found && copyOf(found);
    },
    insert: async (record) => (records.has(record.id) ? "there" : save(record)),
    replace: async (record, version) => (version !== undefined && records.get(record.id)?.version !== version ? "missing" : save(record)),
    remove: async (id) => records.delete(id),
    sweep: async (now) => {
      for (const { id, ends } of [...records.values()]) if (ends !== undefined && ends <= now) records.delete(id);
    },
    page: async ({ prefix = "", after, limit }, now) =>
      copyOf(
        live(now)
          .filter(({ id }) => id.startsWith(prefix) && (after === undefined || byCodePoint(id, after) > 0))
          .sort((a, b) => byCodePoint(a.id, b.id))
          .slice(0, limit),
      ),
    search: async (words, limit, now) => {
      const fields = form().indexes.flatMap((index) => (index.kind === "text" ? index.fields : []));
      const has = (value: unknown): boolean => fields.some((field) => valuesAt(value, field).some((text) => wordsOf(String(text)).some((word) => words.includes(word))));
      return copyOf(live(now).filter(({ value }) => has(value)).slice(0, limit));
    },
    span: async ({ from = Number.NEGATIVE_INFINITY, to = Number.POSITIVE_INFINITY, limit }, now) =>
      copyOf(
        live(now)
          .filter(({ at }) => at !== undefined && at >= from && at < to)
          .sort((a, b) => a.at! - b.at!)
          .slice(0, limit),
      ),
    indexes: async () => [],
  };
}
