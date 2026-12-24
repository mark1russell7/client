/**
 * The texts of a person on a replica set of MongoDB: one command as Extended JSON.
 *
 * - A text that reads is the command `aggregate`. It starts in a transaction with no commit. MongoDB refuses the stages `$out` and
 *   `$merge` in a transaction, and an aggregation has no other stage that writes. The adapter calls no different command for a read.
 * - A text that writes is each command that MongoDB takes in a transaction, for example `update`, `delete` or `insert`.
 * - The values are the variables `$$v1`, `$$v2` and so on. Each one is a literal, so no value is an operator.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { BSON, type Db, type Document, type MongoClient } from "mongodb";
import type { NativeRow, NativeValue, StoreNative } from "../contract/native.js";
import { refusedWrite } from "../contract/refusal.js";
import { refusalOf } from "./errors.js";

/** The code of MongoDB for a stage that a transaction does not take. */
const NOT_IN_TRANSACTION = 263;

/** This function makes the error of a text that is not a command. */
const badText = (message: string): Error => Object.assign(new Error(message), { code: "BAD_TEXT" });

/** This function gives the command of a text, with its values as variables. */
function commandOf(text: string, values: readonly NativeValue[]): Document {
  let command: unknown;
  try {
    command = BSON.EJSON.parse(text);
  } catch (error) {
    throw badText(`The text is not Extended JSON: ${(error as Error).message}`);
  }
  if (!isRecord(command)) throw badText('The text is one command as an object, for example {"aggregate": "people", "pipeline": []}');
  if (values.length === 0) return command;
  return { ...command, let: { ...(command["let"] as Document | undefined), ...Object.fromEntries(values.map((value, index) => [`v${index + 1}`, { $literal: value }])) } };
}

/** This function gives a document in the relaxed form of Extended JSON, so a date and an id of MongoDB keep their type. */
const rowOf = (document: unknown): NativeRow => BSON.EJSON.serialize(document as Document) as NativeRow;

/** This function gives the two sessions of a database on a replica set. */
export function mongoNative(client: MongoClient, db: Db): StoreNative {
  return {
    read: async (text, values, most) => {
      const { aggregate, pipeline, let: variables, ...more } = commandOf(text, values);
      const other = Object.keys(more);
      if (typeof aggregate !== "string" || !Array.isArray(pipeline) || other.length > 0) throw badText(`A text that reads is {"aggregate": "<collection>", "pipeline": [...]}, with "let" or without it${other.length === 0 ? "" : `. It has ${other.join(", ")}`}`);
      const session = client.startSession();
      try {
        session.startTransaction();
        const rows: NativeRow[] = [];
        for await (const document of db.collection(aggregate).aggregate(pipeline as Document[], { session, ...(variables !== undefined && { let: variables as Document }) })) if (rows.push(rowOf(document)) >= most) break;
        return { rows, changes: 0 };
      } catch (error) {
        if ((error as { readonly code?: unknown }).code === NOT_IN_TRANSACTION) throw refusedWrite(`. ${(error as Error).message}`);
        throw error;
      } finally {
        // The end of the session ends the open transaction with no commit.
        await session.endSession();
      }
    },
    write: async (text, values, most) => {
      const command = commandOf(text, values);
      const session = client.startSession();
      try {
        const reply = await session.withTransaction(async () => {
          const answer = await db.command(command, { session });
          // A command with a refused part has an answer with no error, and its transaction has no commit.
          const [fault] = (answer["writeErrors"] ?? []) as { readonly errmsg: string }[];
          if (fault !== undefined) throw refusalOf(Object.assign(new Error(fault.errmsg), fault));
          return answer;
        });
        const { n, lastErrorObject, value, cursor } = reply as { n?: number; lastErrorObject?: { n?: number }; value?: unknown; cursor?: { firstBatch: unknown[] } };
        return { rows: [value ?? cursor?.firstBatch ?? []].flat().slice(0, most).map(rowOf), changes: n ?? lastErrorObject?.n ?? 0 };
      } finally {
        await session.endSession();
      }
    },
  };
}
