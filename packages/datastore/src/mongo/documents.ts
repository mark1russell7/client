/** The documents of the MongoDB adapter: the small steps of the document family, as calls of one collection. */

import type { QueryCell } from "@mark1russell7/coeval/query";
import { ObjectId, type Collection, type Db, type Document, type Filter } from "mongodb";
import { DatastoreRefusal } from "../contract/refusal.js";
import { documentFamily, type DocumentRecord, type DocumentRecords, type FamilyDocuments, type WriteOutcome } from "../document/family.js";
import type { DocumentForm } from "../document/form.js";
import { recordOfIndex } from "../document/steps.js";
import { documentCollection, OWN_FIELDS } from "./definitions.js";
import { isDuplicateKey } from "./errors.js";
import { pipelineOf, type PipelineRow } from "./query.js";

/** One document as the server keeps it: the fields of the document and the own fields of the adapter. */
interface Stored extends Document {
  readonly _id: string;
  readonly _version: string;
  readonly _ends?: Date;
  readonly _at?: Date;
}

/** The code of MongoDB for a document that breaks the validator of its collection. */
const BAD_DOCUMENT = 121;
/** The last time that a date can have. */
const LAST = 8.64e15;

const dateOf = (time: number): Date => new Date(Math.max(-LAST, Math.min(LAST, time)));

const toStored = ({ id, value, version, ends, at }: DocumentRecord): Stored => ({
  ...value,
  _id: id,
  _version: version,
  ...(ends === undefined ? {} : { _ends: dateOf(ends) }),
  ...(at === undefined ? {} : { _at: dateOf(at) }),
});

const fromStored = ({ _id: id, _version: version, _ends: ends, _at: at, ...value }: Stored): DocumentRecord => ({
  id,
  value,
  version,
  ...(ends === undefined ? {} : { ends: ends.getTime() }),
  ...(at === undefined ? {} : { at: at.getTime() }),
});

/** This filter gives the documents whose time did not end. A document with no end is one of them. */
const live = (now: number): Filter<Stored> => ({ _ends: { $not: { $lte: dateOf(now) } } });

/** This function gives a cell of an answer. The number -0 becomes 0. */
const cellOfAnswer = (cell: QueryCell | null): QueryCell | null => (typeof cell === "number" ? cell + 0 : cell);

/** This function gives the result of a write that the server refused, or throws its error. */
function outcomeOf(error: unknown): WriteOutcome {
  if (isDuplicateKey(error)) return isDuplicateKey(error, OWN_FIELDS.id) ? "there" : "key";
  if ((error as { code?: unknown } | null | undefined)?.code === BAD_DOCUMENT) throw new DatastoreRefusal("BAD_ROWS", "A document breaks a rule of the catalog: the validator of the collection refuses it");
  throw error;
}

/** This function gives the documents of one collection as the small steps of the family. */
function mongoRecords(documents: () => Collection<Stored>, form: () => DocumentForm, now: () => number): DocumentRecords {
  const read = async (filter: Filter<Stored>, sort: Record<string, 1 | -1 | { $meta: string }>, limit: number): Promise<DocumentRecord[]> => (await documents().find(filter).sort(sort).limit(limit).toArray()).map((one) => fromStored(one as Stored));
  const inTime = (): boolean => form().timeField !== undefined;
  return {
    read: async (id) => {
      // A collection in the order of the time can hold an ended document and a new one with one id.
      const [found] = await read({ _id: id }, inTime() ? { _at: -1 } : { _id: 1 }, 1);
      return found;
    },
    insert: async (record) => {
      // A collection in the order of the time has no unique index, so the read finds the id. Two programs that write one id at one time make two documents.
      if (inTime() && (await documents().findOne({ _id: record.id, ...live(now()) })) !== null) return "there";
      try {
        await documents().insertOne(toStored(record));
        return "done";
      } catch (error) {
        return outcomeOf(error);
      }
    },
    overwrite: async (record, version) => {
      const { _id, ...rest } = toStored(record);
      try {
        const { matchedCount } = await documents().replaceOne({ _id, ...(version === undefined ? {} : { _version: version }) }, rest, { upsert: version === undefined });
        return version === undefined || matchedCount > 0 ? "done" : "missing";
      } catch (error) {
        return outcomeOf(error);
      }
    },
    remove: async (id, version) => (await documents().deleteOne({ _id: id, ...(version === undefined ? {} : { _version: version }) })).deletedCount > 0,
    sweep: async (time) => {
      // The server removes the blocks of old documents itself.
      if (!inTime()) await documents().deleteMany({ _ends: { $lte: dateOf(time) } });
    },
    // The ids with one prefix are together in the order of the ids, so the page starts at the prefix and stops at the first different id.
    page: async ({ prefix = "", after, limit }, time) =>
      (await read({ _id: { $gte: prefix, ...(after === undefined ? {} : { $gt: after }) }, ...live(time) }, { _id: 1 }, limit)).filter(({ id }) => id.startsWith(prefix)),
    search: (words, limit, time) => read({ $text: { $search: words.join(" "), $diacriticSensitive: true }, ...live(time) }, { score: { $meta: "textScore" } }, limit),
    span: ({ from, to, limit }, time) =>
      read({ _at: { ...(from === undefined ? { $exists: true } : { $gte: dateOf(from) }), ...(to === undefined ? {} : { $lt: dateOf(to) }) }, ...live(time) }, { _at: 1, _id: 1 }, limit),
    indexes: async () =>
      (await documents().listIndexes().toArray()).flatMap(({ name }) => {
        const id = recordOfIndex(String(name));
        return id === undefined ? [] : [{ id, kind: String(name).split(":")[1] as "key" | "value" | "text" }];
      }),
    // A sort or a group of many documents can need more memory than one step has, so the server can use its disk.
    query: async (plan, time) => (await documents().aggregate<PipelineRow>([{ $match: live(time) }, ...pipelineOf(plan)], { allowDiskUse: true }).toArray()).map(({ row }) => row.map(cellOfAnswer)),
  };
}

/** This function gives the documents of a container in a database. The form gives the name of the collection, so the first use finds it. */
export function mongoDocuments(db: Db, form: () => DocumentForm, prefix: string, now: () => number): FamilyDocuments {
  let collection: Collection<Stored> | undefined;
  return documentFamily(mongoRecords(() => (collection ??= db.collection<Stored>(documentCollection(form(), prefix))), form, now), form, { now, version: () => new ObjectId().toHexString() });
}
