/**
 * The procedures of @procedures/electrical as data. Importing this file registers nothing.
 *
 * - `electrical.circuits` gives the known load of each circuit of a room file against its limit.
 *
 * The package is also an add-on of @procedures/room-view: `electricalRoomAddOn` gives the electrical layer to the
 * procedures `room.*`. The `./register` entry registers the two parts.
 */

import { circuitStates, ELECTRICAL_SCHEMA, type CircuitState, type LoadOptions } from "@mark1russell7/electrical";
import { electricalAddOn } from "@mark1russell7/electrical/add-on";
import { electricalAddOnMarks } from "@mark1russell7/electrical/marks";
import { createProcedure, defineModule, registerModules, PROCEDURE_REGISTRY, PURE_EFFECTS, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { readRoomFile, roomAddOn, type RoomAddOn } from "@procedures/room-view";
import * as z from "zod";
import { observed } from "./telemetry.js";

/** This function gives the electrical add-on for `createRoomViewModule`, with the options of the limits and the levels. */
export function electricalRoomAddOn(options: LoadOptions = {}): RoomAddOn {
  return roomAddOn(electricalAddOn(options), electricalAddOnMarks(options));
}

const part = z.number().gt(0).max(1);

const ElectricalCircuitsInputSchema = z.object({
  file: z.unknown().describe("The JSON of a room file with an electrical layer: a room, a scene, a survey or a level"),
  continuousLoad: part.optional().describe("The part of a breaker that a continuous load can use. The default is 0.8"),
  near: part.optional().describe("The part of a limit from which a circuit is near it. The default is 0.8"),
});

const ElectricalCircuitsOutputSchema = z.object({
  ok: z.boolean().describe("True when the file has an electrical layer that the add-on reads"),
  errors: z.array(z.string()).describe("The reasons why there is no electrical layer"),
  circuits: z.array(
    z.object({
      circuit: z.string(),
      watts: z.number().describe("The known load: the watts of its feeds and its other load"),
      limit: z.number().optional().describe("The limit in watts. A circuit with no limit has none"),
      ratio: z.number().optional().describe("The known load as a part of the limit"),
      level: z.string().describe("The level of the known load, for example near"),
      missing: z.array(z.string()).describe("The feeds with no watts. With one or more, the true load can be above watts"),
      outlets: z.array(z.string()),
      feeds: z.array(z.string()),
      objects: z.array(z.string()),
    }),
  ),
});

/** The input of `electrical.circuits`. */
export interface ElectricalCircuitsInput extends LoadOptions {
  /** The JSON of a room file with an electrical layer. */
  readonly file: unknown;
}

/** The output of `electrical.circuits`. */
export interface ElectricalCircuitsOutput {
  /** This value is true when the file has an electrical layer that the add-on reads. */
  readonly ok: boolean;
  /** The reasons why there is no electrical layer. */
  readonly errors: readonly string[];
  /** The known load of each circuit. A circuit with no limit has no field `limit` and no field `ratio`. */
  readonly circuits: readonly CircuitState[];
}

/** The handler of `electrical.circuits`. */
export function electricalCircuits(input: ElectricalCircuitsInput): Promise<ElectricalCircuitsOutput> {
  return observed("electrical.circuits", (note): ElectricalCircuitsOutput => {
    const options: LoadOptions = { continuousLoad: input.continuousLoad, near: input.near };
    const addOn = electricalAddOn(options);
    const refused = (errors: readonly string[]): ElectricalCircuitsOutput => {
      note({ "electrical.ok": false });
      return { ok: false, errors, circuits: [] };
    };
    const read = readRoomFile(input.file, [addOn]);
    if (!read.ok) return refused(read.errors);
    const layers = read.file.scene.layers ?? {};
    if (!Object.hasOwn(layers, ELECTRICAL_SCHEMA)) {
      const lost = read.file.findings.filter((finding) => finding.layer === ELECTRICAL_SCHEMA).map((finding) => finding.message);
      return refused(lost.length > 0 ? lost : [`The file has no layer "${ELECTRICAL_SCHEMA}".`]);
    }
    const layer = addOn.parse(layers[ELECTRICAL_SCHEMA]);
    if (!layer.ok) return refused(layer.errors);
    const circuits = circuitStates(layer.layer, options);
    note({ "electrical.ok": true, "electrical.circuit.count": circuits.length });
    return { ok: true, errors: [], circuits };
  });
}

const circuitsProcedure = createProcedure()
  .path(["electrical", "circuits"])
  .input(ElectricalCircuitsInputSchema)
  .output(ElectricalCircuitsOutputSchema)
  .meta({
    description: "Give the known load of each circuit of a room file against its limit, with the feeds of unknown power",
    tags: ["electrical", "room"],
    args: ["file"],
    shorts: {},
    output: "json",
    effects: PURE_EFFECTS,
  })
  .handler(async (input: ElectricalCircuitsInput) => (await electricalCircuits(input)) as z.infer<typeof ElectricalCircuitsOutputSchema>)
  .build();

export const electricalModule: ProcedureModule = defineModule("@procedures/electrical", [circuitsProcedure]);

export default electricalModule;

/**
 * This function registers the procedures of @procedures/electrical in a registry. The default is the
 * global registry. It does not register the add-on: the `./register` entry does.
 */
export function registerElectricalProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [electricalModule]);
}
