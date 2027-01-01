/**
 * The procedures `structures.choice.*` as data. An import of this file registers nothing.
 *
 * `choice` of `@mark1russell7/structures` makes a finite set from a list of names. The set is an object with functions, and
 * JSON cannot carry it. So each call gives the list of the names, and the procedure makes the set for the call. The
 * library makes each decision: the order, the names that a list can have, and the names that are in the set.
 */

import { choice } from "@mark1russell7/structures/catalog";
import { createProcedure, defineModule, registerModules, PROCEDURE_REGISTRY, PURE_EFFECTS, type AnyProcedure, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import * as z from "zod";

/** The set that the library makes from a list of names. */
type NameSet = ReturnType<typeof choice<string>>;

/** This function makes the set of a call. Its name is in no result, only in the text of an error. */
const setOf = (names: readonly string[]): NameSet => choice("the list", names);

/**
 * This check refuses a list that the library refuses: a name that is in it two times. The message does not repeat the text of
 * the library, because that text has the name, and the span of the call holds the message.
 */
const isSet = (names: readonly string[], ctx: z.RefinementCtx): void => {
  try {
    setOf(names);
  } catch {
    // With `continue: false`, the check of the names of an operation does not start for a list that is not a set.
    ctx.addIssue({ code: "custom", message: "Each name can be in the list one time only", continue: false });
  }
};

const NamesSchema = z.array(z.string()).min(1).superRefine(isSet).describe("The names of the set, in their order. Each name is in the list one time.");

/** This function makes the check that each of the fields `keys` is a name of the list. */
const areNames =
  <K extends string>(...keys: readonly K[]) =>
  (input: { readonly names: readonly string[] } & Readonly<Record<K, string>>, ctx: z.RefinementCtx): void => {
    const { carrier } = setOf(input.names);
    for (const key of keys) {
      if (!carrier.contains(input[key])) ctx.addIssue({ code: "custom", path: [key], message: "The value is not in the list of the names" });
    }
  };

const ListSchema = z.strictObject({ names: NamesSchema });
const OneSchema = z.strictObject({ names: NamesSchema, value: z.string().describe("A name of the list") }).superRefine(areNames("value"));
const TwoSchema = z
  .strictObject({
    names: NamesSchema,
    a: z.string().describe("A name of the list"),
    b: z.string().describe("A second name of the list. It can be equal to the first."),
  })
  .superRefine(areNames("a", "b"));
const AnySchema = z.strictObject({ names: NamesSchema, value: z.unknown().describe("A JSON value of any type") });

const NameSchema = z.string().describe("A name of the list");

const meta = (description: string) => ({ description, tags: ["structures", "choice"], output: "json" as const, effects: PURE_EFFECTS });

const describeProcedure = createProcedure()
  .path(["structures", "choice", "describe"])
  .input(ListSchema)
  .output(
    z.object({
      elements: z.array(z.string()).describe("The names, in their order"),
      bottom: z.string().describe("The first name: the identity of join"),
      top: z.string().describe("The last name: the identity of meet"),
    }),
  )
  .meta(meta("Give the names of a finite set in their order, with the first name and the last name"))
  .handler(async ({ names }: z.output<typeof ListSchema>) => {
    const set = setOf(names);
    return { elements: [...set.carrier.elements], bottom: set.join.identity.value, top: set.meet.identity.value };
  })
  .build();

const containsProcedure = createProcedure()
  .path(["structures", "choice", "contains"])
  .input(AnySchema)
  .output(z.boolean().describe("True when the value is a name of the list"))
  .meta(meta("Tell whether a value is a name of a finite set"))
  .handler(async ({ names, value }: z.output<typeof AnySchema>) => setOf(names).carrier.contains(value as string))
  .build();

const leqProcedure = createProcedure()
  .path(["structures", "choice", "leq"])
  .input(TwoSchema)
  .output(z.boolean().describe("True when a is b, or when a comes before b"))
  .meta(meta("Tell whether the first of two names is not after the second in the order of a finite set"))
  .handler(async ({ names, a, b }: z.output<typeof TwoSchema>) => setOf(names).leq.apply(a, b))
  .build();

/** This function makes the procedure of `meet` or of `join`. */
const sideProcedure = (side: "meet" | "join", description: string): AnyProcedure =>
  createProcedure()
    .path(["structures", "choice", side])
    .input(TwoSchema)
    .output(NameSchema)
    .meta(meta(description))
    .handler(async ({ names, a, b }: z.output<typeof TwoSchema>) => setOf(names)[side].op.apply(a, b))
    .build();

/** This function makes the procedure of `next` or of `previous`. */
const stepProcedure = (step: "next" | "previous", description: string): AnyProcedure =>
  createProcedure()
    .path(["structures", "choice", step])
    .input(OneSchema)
    .output(z.string().nullable().describe("A name of the list, or null at the end of the list"))
    .meta(meta(description))
    .handler(async ({ names, value }: z.output<typeof OneSchema>) => setOf(names)[step].apply(value) ?? null)
    .build();

const encodeProcedure = createProcedure()
  .path(["structures", "choice", "encode"])
  .input(OneSchema)
  .output(NameSchema)
  .meta(meta("Write a value of a finite set as its name"))
  .handler(async ({ names, value }: z.output<typeof OneSchema>) => setOf(names).names.encode.apply(value) as string)
  .build();

const decodeProcedure = createProcedure()
  .path(["structures", "choice", "decode"])
  .input(AnySchema)
  .output(
    z.discriminatedUnion("tag", [
      z.object({ tag: z.literal("ok"), value: NameSchema }),
      z.object({ tag: z.literal("err"), error: z.string().describe("The reason, with the list of the names") }),
    ]),
  )
  .meta(meta("Read a JSON value as a name of a finite set. A value that is not a name gives the reason, and no error"))
  .handler(async ({ names, value }: z.output<typeof AnySchema>) => setOf(names).names.decode.apply(value as string))
  .build();

/** The procedures `structures.choice.*`: one for each operation of a finite set of names. */
export const structuresModule: ProcedureModule = defineModule("@procedures/structures", [
  describeProcedure,
  containsProcedure,
  leqProcedure,
  sideProcedure("meet", "Give the first of two names in the order of a finite set"),
  sideProcedure("join", "Give the second of two names in the order of a finite set"),
  stepProcedure("next", "Give the name after a name in the order of a finite set"),
  stepProcedure("previous", "Give the name before a name in the order of a finite set"),
  encodeProcedure,
  decodeProcedure,
]);

export default structuresModule;

/** This function registers the procedures of `@procedures/structures` in a registry. The default is the global registry. */
export function registerStructuresProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [structuresModule]);
}
