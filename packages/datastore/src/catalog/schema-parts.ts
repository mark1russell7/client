/** The parts that the zod schemas of the records share: a name, a JSON document, and the fields of each record. */

import * as z from "zod";

/** This function gives the schema of a name. A name is not empty. */
export const name = (what: string): z.ZodString => z.string().min(1).describe(what);

/** A JSON document whose form a different package checks. */
export const document = (what: string): z.ZodRecord<z.ZodString, z.ZodUnknown> => z.record(z.string(), z.unknown()).describe(what);

/** The fields that each record has. */
export const COMMON: Readonly<Record<"dropped" | "by" | "at" | "changed", z.ZodType>> = {
  dropped: z.literal(true).optional().describe("True after a drop. The record stays, so its id and its stored name are not given again"),
  by: z.string().optional().describe("The person who made the record"),
  at: z.string().optional().describe("The time when the person made the record, as an ISO 8601 text"),
  changed: z.strictObject({ by: z.string(), at: z.string() }).optional().describe("The last change of the record"),
};
