/**
 * The hand-written procedures `quantity.schema.*`. The entry `/schema` of `@mark1russell7/quantity` gives Zod schemas, and
 * JSON cannot carry a Zod schema. Each procedure gives the JSON Schema of draft 2020-12 of the same schema.
 *
 * The first call loads the entry, so an import of this package does not load it.
 */

import { KIND_NAMES } from "@mark1russell7/quantity";
import { createProcedure, type AnyProcedure } from "@procedures/client";
import * as z from "zod";

const KindSchema = z.enum([...KIND_NAMES, "derived"]).describe("A kind of unit, for example time or money. The kind derived is a unit with no name of its own.");

const KindsSchema = z.union([KindSchema, z.array(KindSchema).min(1)]).describe("The kinds that the schema accepts: one kind or a list. Without the field, it accepts each kind.");

const UnitInputSchema = z.strictObject({ kinds: KindsSchema.optional() });

const QuantityInputSchema = z.strictObject({
  kinds: KindsSchema.optional(),
  options: z
    .strictObject({
      positive: z.boolean().optional().describe("The amount is more than zero, for example a price."),
      nonnegative: z.boolean().optional().describe("The amount is zero or more, for example the fat in a food."),
    })
    .optional()
    .describe("The limits of the amount."),
});

const JsonSchemaOutput = z
  .record(z.string(), z.unknown())
  .describe("A JSON Schema of draft 2020-12. Its keywords unit and quantity name the kinds, with a vertical line between two kinds.");

const PURE = { reads: [], writes: [] } as const;

/** This function gives the JSON form of a schema of the home. */
const jsonForm = (schema: z.ZodType): Record<string, unknown> => ({ ...schema.toJSONSchema() });

const unitSchemaProcedure = createProcedure()
  .path(["quantity", "schema", "unitSchema"])
  .input(UnitInputSchema)
  .output(JsonSchemaOutput)
  .meta({ description: "Give the JSON Schema of a canonical unit of some kinds", output: "json", effects: PURE })
  .handler(async ({ kinds }: z.output<typeof UnitInputSchema>) => jsonForm((await import("@mark1russell7/quantity/schema")).unitSchema(kinds)))
  .build();

const quantitySchemaProcedure = createProcedure()
  .path(["quantity", "schema", "quantitySchema"])
  .input(QuantityInputSchema)
  .output(JsonSchemaOutput)
  .meta({ description: "Give the JSON Schema of an amount with its unit, for some kinds and with a limit of the amount", output: "json", effects: PURE })
  .handler(async ({ kinds, options }: z.output<typeof QuantityInputSchema>) => {
    const { quantitySchema } = await import("@mark1russell7/quantity/schema");
    const limits = {
      ...(options?.positive === undefined ? {} : { positive: options.positive }),
      ...(options?.nonnegative === undefined ? {} : { nonnegative: options.nonnegative }),
    };
    return jsonForm(quantitySchema(kinds, limits));
  })
  .build();

const extentSchemaProcedure = createProcedure()
  .path(["quantity", "schema", "extentSchema"])
  .input(UnitInputSchema)
  .output(JsonSchemaOutput)
  .meta({ description: "Give the JSON Schema of an amount with its unit, or of no limit (the value infinite)", output: "json", effects: PURE })
  .handler(async ({ kinds }: z.output<typeof UnitInputSchema>) => jsonForm((await import("@mark1russell7/quantity/schema")).extentSchema(kinds)))
  .build();

/** The hand-written procedures `quantity.schema.*`: the JSON Schemas of a unit, an amount and an extent. */
export const quantitySchemaProcedures: readonly AnyProcedure[] = [unitSchemaProcedure, quantitySchemaProcedure, extentSchemaProcedure];
