/** The procedure of the entry `@procedures/datastore/faults`: `datastore.fault.list`. It is pure. */

import { createProcedure, PURE_EFFECTS, type AnyProcedure } from "@procedures/client";
import * as z from "zod";
import { observed } from "../telemetry.js";
import { isPassing, STORE_REASONS, storeFaultText, type StoreReason } from "./index.js";

/** The input of `datastore.fault.list`. */
export interface FaultListInput {
  readonly effect: "read" | "nothing" | "unknown";
}

/** The output of `datastore.fault.list`. */
export interface FaultListOutput {
  readonly reasons: readonly {
    readonly reason: StoreReason;
    /** The words of a test of the store. */
    readonly text: string;
    /** The words of a failed call. The reason `ok` has none. */
    readonly message?: string;
    /** This field tells if the same call can be done again by itself. */
    readonly retryable: boolean;
    /** This field tells if the fault goes away by itself. */
    readonly passes: boolean;
  }[];
}

const REASONS = Object.keys(STORE_REASONS) as StoreReason[];

const InputSchema = z.strictObject({
  effect: z.enum(["read", "nothing", "unknown"]).default("read").describe("What the failed call did: it only read, it changed nothing, or it is not known if the store has the change"),
}) as unknown as z.ZodType<FaultListInput>;
const OutputSchema = z.object({
  reasons: z.array(
    z.object({
      reason: z.enum(REASONS),
      text: z.string().describe("The words of a test of the store"),
      message: z.string().optional().describe("The words of a failed call"),
      retryable: z.boolean().describe("The same call can be done again by itself"),
      passes: z.boolean().describe("The fault goes away by itself"),
    }),
  ),
}) as unknown as z.ZodType<FaultListOutput>;

const faultList = ({ effect }: FaultListInput): FaultListOutput => ({
  reasons: REASONS.map((reason) => ({ reason, text: STORE_REASONS[reason], passes: isPassing(reason), ...(reason === "ok" ? { retryable: false } : storeFaultText(reason, effect)) })),
});

/** The procedures of the faults of a store. */
export const faultProcedures: readonly AnyProcedure[] = [
  createProcedure()
    .path(["datastore", "fault", "list"])
    .input(InputSchema)
    .output(OutputSchema)
    .meta({
      description: "List the reasons for which a store does not answer, with the words for a person, the next step, and if the same call can be done again. The telemetry and the errors of a store have the reason as one word",
      tags: ["datastore", "fault"],
      args: [],
      shorts: {},
      output: "json",
      effects: PURE_EFFECTS,
    })
    .handler(async (input: FaultListInput) => observed("datastore.fault.list", async () => faultList(input), () => ({ outcome: "ok" })))
    .build(),
];
