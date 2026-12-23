/**
 * Procedure: mongo.collections.moveSequence
 * Move a live collection of a document storage to a counter for each partition (roadmap CLI-104)
 */

import { createProcedure, ms, type Effects, type Procedure, type ProcedureContext } from "@procedures/client";
import { collectionName, databaseFor, type ScopeInput } from "../scope.js";
import { MongoDocumentStorage } from "../storage/document-storage.js";
import { scopeFields } from "./input-schemas.js";
import * as z from "zod";

// Input/Output types
interface MoveSequenceInput extends ScopeInput {
  /** Confirmation that each process that uses the collection is stopped */
  confirm: boolean;
  /** The collection of the sequence counters (default `__storage_counters`) */
  counters?: string | undefined;
  /** The option `writeLease` of the stores of the collection, in milliseconds (default 60000) */
  writeLeaseMs?: number | undefined;
}

interface MoveSequenceOutput {
  moved: boolean;
  start: number;
}

// Schemas
const moveSequenceInputSchema: z.ZodType<MoveSequenceInput> = z.object({
  ...scopeFields(),
  confirm: z.boolean().describe("Set to true when each process that uses the collection is stopped"),
  counters: z.string().min(1).optional().describe("The collection of the sequence counters (default __storage_counters)"),
  writeLeaseMs: z.number().int().min(1).optional().describe("The write lease of the stores of the collection, in milliseconds (default 60000)"),
});
const moveSequenceOutputSchema: z.ZodType<MoveSequenceOutput> = z.object({
  moved: z.boolean().describe("False when the collection had a counter for each partition before the call"),
  start: z.number().describe("The last number of the counter of the collection. The numbers of each partition go on above it"),
});

export const moveSequenceProcedure: Procedure<MoveSequenceInput, MoveSequenceOutput, { description: string; effects?: Effects }> = createProcedure()
  .path(["mongo", "collections", "moveSequence"])
  .input(moveSequenceInputSchema)
  .output(moveSequenceOutputSchema)
  .meta({
    description: "Move a stopped collection of a document storage to a counter for each partition",
    // A second call finds the move and changes nothing
    effects: { reads: ["mongo", "network"], writes: ["mongo", "network"], idempotent: true },
  })
  .handler(async (input: MoveSequenceInput, ctx: ProcedureContext) => {
    const collection = collectionName(input, ctx);
    if (!input.confirm) throw new Error("confirm must be true: stop each process that uses the collection, then move it");
    const db = await databaseFor(input, ctx);
    const storage = new MongoDocumentStorage({
      collection,
      db: () => db,
      sequence: "partition",
      ...(input.counters === undefined ? {} : { counters: input.counters }),
      ...(input.writeLeaseMs === undefined ? {} : { writeLease: ms(input.writeLeaseMs) }),
    });
    const { moved, start } = await storage.moveToPartitionSequence();
    return { moved, start };
  })
  .build();

export type { MoveSequenceInput, MoveSequenceOutput };
