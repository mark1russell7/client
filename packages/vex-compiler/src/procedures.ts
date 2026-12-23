/**
 * The hand-written procedures of `@procedures/vex-compiler`: `vex.compiler.emitModule` and
 * `vex.compiler.emitSheetModule`. The functions of the home take domains, and a domain holds
 * functions. Here each domain has its name, and the maps of a sheet are records.
 */

import type { Envelope, Expr } from "@mark1russell7/vex";
import { emitModule, emitSheetModule, type Emitted, type ModuleOptions, type SheetModuleOptions } from "@mark1russell7/vex-compiler/module";
import { createProcedure, type AnyProcedure } from "@procedures/client";
import { DOMAIN_NAMES, domainsOf } from "@procedures/vex/domains";
import * as z from "zod";

const PURE = { reads: [], writes: [] };

const FormulaSchema = z.looseObject({});

const KindSchema = z.string().describe("The kind of a value: number, string, boolean, or domain:Name for a value of a domain.");
const ValueKindSchema = z.union([KindSchema, z.looseObject({ list: z.unknown().describe("The kind of the items. An item can be a list too.") })]).describe("The kind of a value, or of a list of values.");
const kinds = z.record(z.string(), ValueKindSchema);

/** The options of the two printers. */
const options = {
  schema: z
    .object({ fields: kinds.optional().describe("The kind of each field of the records."), vars: kinds.optional().describe("The kind of each variable of the run.") })
    .describe("The kinds of the fields and of the variables. A module reads only these names."),
  domains: z.array(z.enum(DOMAIN_NAMES)).min(1).optional().describe("The domains of the ops, by name and in order. The default is Num, Bool and Text."),
  name: z.string().optional().describe("The name of the function that the module exports. The default is run."),
  space: z.enum(["array", "tree", "graph"]).optional().describe("The space of the records. The default is array."),
  maxStep: z.enum(["A", "B", "C"]).optional().describe("The highest step of the language that the call accepts. The default is B."),
  fuse: z.boolean().optional().describe("False for the code without the fusion of the list ops. The default is true."),
  lists: z.enum(["envelope", "plain"]).optional().describe("The form of the lists of the input and of the result. The default is envelope."),
  keys: z.boolean().optional().describe("True when the run takes the keys of the records as its last argument. The default is false."),
  faults: z.enum(["value", "throw"]).optional().describe("What the module does with an exception that no function of a domain gives. The default is value."),
};

/** The input of `vex.compiler.emitModule`. */
const EmitModuleInputSchema = z.object({ program: FormulaSchema.describe("The formula: an expression, or a document of a formula."), ...options });

/** The input of `vex.compiler.emitSheetModule`. */
const EmitSheetModuleInputSchema = z.object({
  columns: z.record(z.string(), FormulaSchema).describe("The formula of each column, by the name of the column."),
  cells: z.record(z.string(), z.record(z.string(), FormulaSchema)).optional().describe("The formula of a cell with its own formula, by the column and then by the key."),
  kinds: kinds.optional().describe("The kind of the values of a column that a formula reads before its own formula prints."),
  budget: z.number().optional().describe("The budget of the stack of a run, in estimated frames. The default is 3000."),
  ...options,
});

/** The output of the two procedures. */
const EmittedSchema = z.union([
  z.object({ ok: z.literal(true), source: z.string().describe("The source of the ES module.") }),
  z.object({ ok: z.literal(false), reason: z.string().describe("The reason that the formula has no module.") }),
]);

/** This function gives the options of the home: the domains have their functions, and a field with no value is not there. */
function moduleOptions({ domains, ...rest }: Pick<z.infer<typeof EmitModuleInputSchema>, keyof typeof options>): ModuleOptions {
  const given = Object.fromEntries(Object.entries(rest).filter(([, value]) => value !== undefined));
  return { ...given, domains: domainsOf(domains) } as unknown as ModuleOptions;
}

const mapOf = (record: Readonly<Record<string, unknown>>): Map<string, Expr> => new Map(Object.entries(record)) as Map<string, Expr>;

const emitModuleProcedure: AnyProcedure = createProcedure()
  .path(["vex", "compiler", "emitModule"])
  .input(EmitModuleInputSchema)
  .output(EmittedSchema)
  .meta({ description: "Print a formula as the source of a standalone ES module, or give the reason that it has none", output: "json", effects: PURE })
  .handler(async ({ program, ...rest }: z.infer<typeof EmitModuleInputSchema>): Promise<Emitted> => emitModule(program as unknown as Expr | Envelope, moduleOptions(rest)))
  .build();

const emitSheetModuleProcedure: AnyProcedure = createProcedure()
  .path(["vex", "compiler", "emitSheetModule"])
  .input(EmitSheetModuleInputSchema)
  .output(EmittedSchema)
  .meta({ description: "Print the formula columns of a sheet as the source of a standalone ES module, or give the reason that they have none", output: "json", effects: PURE })
  .handler(async ({ columns, cells, kinds: columnKinds, budget, ...rest }: z.infer<typeof EmitSheetModuleInputSchema>): Promise<Emitted> => {
    const sheet = {
      ...moduleOptions(rest),
      ...(cells === undefined ? {} : { cells: new Map(Object.entries(cells).map(([column, own]) => [column, mapOf(own)])) }),
      ...(columnKinds === undefined ? {} : { kinds: columnKinds }),
      ...(budget === undefined ? {} : { budget }),
    };
    return emitSheetModule(mapOf(columns), sheet as SheetModuleOptions);
  })
  .build();

/** The hand-written procedures of the package. */
export const handWrittenProcedures: readonly AnyProcedure[] = [emitModuleProcedure, emitSheetModuleProcedure];
