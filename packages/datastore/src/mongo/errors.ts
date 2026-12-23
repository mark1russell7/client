/** The errors of the MongoDB adapter: which ones are a broken unique index, and their form as a refusal. */

import { isRecord } from "@mark1russell7/optional/read";
import { DatastoreRefusal } from "../contract/refusal.js";

/** The code of MongoDB for a duplicate key. */
const DUPLICATE_KEY = 11000;

/** This function tells if an error is a duplicate key of a unique index. With a field, the index has only this field. */
export function isDuplicateKey(error: unknown, field?: string): boolean {
  const { writeErrors } = (error ?? {}) as { writeErrors?: unknown };
  return [error, ...[writeErrors].flat()].some((one) => isRecord(one) && one["code"] === DUPLICATE_KEY && (field === undefined || Object.keys((one["keyPattern"] as object | undefined) ?? {}).join() === field));
}

/** This function gives a broken unique index as a refusal, or the error itself. */
export function refusalOf(error: unknown): unknown {
  if (isDuplicateKey(error)) return new DatastoreRefusal("BAD_ROWS", "A row breaks a rule of the catalog: a value of a key, a unique link or a pair is in the table two times");
  return error;
}
