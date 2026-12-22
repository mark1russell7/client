/**
 * The procedures of @procedures/room-view as data. Importing this file registers nothing.
 *
 * - `room.read` reads a room file of any version, and gives the record in the current version.
 * - `room.check` gives each finding of a room file: its form, its survey, its room, its objects and its layers.
 * - `room.marks` gives the marks of each layer, for a viewer.
 *
 * Each procedure takes the JSON of the file, so it reads no file and writes nothing. The core names no topic. The add-ons
 * come from the host (`createRoomViewModule`) or from the `./register` entry of each add-on package.
 */

import { layerMarks } from "@mark1russell7/room-view/marks";
import { createProcedure, defineModule, registerModules, PROCEDURE_REGISTRY, PURE_EFFECTS, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import * as z from "zod";
import { registeredRoomAddOns, type RoomAddOn } from "./add-ons.js";
import { checkRoomFile, readRoomFile, ROOM_FINDING_PARTS, type RoomFile, type RoomFinding } from "./file.js";
import { countFindings, observed } from "./telemetry.js";

const RoomFileInputSchema = z.object({
  file: z.unknown().describe("The JSON of a room file: a room, a scene, a survey or a level, in version 1 or 2"),
});

const kind = z.enum(["room", "scene", "survey", "level"]);
const version = z.union([z.literal(1), z.literal(2)]).describe("The version of the format in the file");

const finding = z.object({
  part: z.enum(ROOM_FINDING_PARTS).describe("The part of the check that gives the finding"),
  level: z.enum(["error", "warning"]),
  code: z.string(),
  at: z.string().describe("The id of the record with the fault. A finding of the full file has an empty text"),
  message: z.string(),
  record: z.string().optional().describe("The kind of the record, for example wall"),
  layer: z.string().optional().describe("The name of the layer, for example electrical/1"),
  room: z.string().optional().describe("The id of the room of a level"),
  other: z.string().optional().describe("The id of the second record of the fault"),
});

const RoomReadOutputSchema = z.object({
  ok: z.boolean().describe("True when the room model reads the file"),
  kind: kind.optional(),
  version: version.optional(),
  record: z.looseObject({ schema: z.string() }).optional().describe("The record in the current version"),
  layers: z.array(z.string()).describe("The names of the layers of the scene of the file"),
  findings: z.array(finding).describe("The faults of the form, or the findings of the read"),
});

const RoomCheckOutputSchema = z.object({
  ok: z.boolean().describe("True when the file has no finding of the level error"),
  kind: kind.optional(),
  version: version.optional(),
  errors: z.number().int(),
  warnings: z.number().int(),
  findings: z.array(finding),
});

const RoomMarksOutputSchema = z.object({
  ok: z.boolean().describe("True when the room model reads the file"),
  layers: z.array(
    z.object({
      layer: z.string(),
      marks: z.array(z.looseObject({ type: z.string(), record: z.string() })).describe("The marks in meters, with the z axis up"),
    }),
  ),
  unread: z.array(z.string()).describe("The layers with no marks: no add-on reads them, or their form has a fault"),
  findings: z.array(finding).describe("The faults of the form. room.check gives the other findings"),
});

/** The input of each procedure `room.*`. */
export interface RoomFileInput {
  /** The JSON of a room file: a room, a scene, a survey or a level, in version 1 or 2. */
  readonly file: unknown;
}

/** The output of `room.read`. */
export interface RoomReadOutput {
  /** This value is true when the room model reads the file. */
  readonly ok: boolean;
  /** The kind of the record. */
  readonly kind?: RoomFile["kind"];
  /** The version of the format in the file. */
  readonly version?: RoomFile["version"];
  /** The record in the current version. */
  readonly record?: RoomFile["record"];
  /** The names of the layers of the scene of the file. */
  readonly layers: readonly string[];
  /** The faults of the form, or the findings of the read. */
  readonly findings: readonly RoomFinding[];
}

/** The output of `room.check`. */
export interface RoomCheckOutput {
  /** This value is true when the file has no finding of the level `error`. */
  readonly ok: boolean;
  /** The kind of the record. */
  readonly kind?: RoomFile["kind"];
  /** The version of the format in the file. */
  readonly version?: RoomFile["version"];
  /** The count of the findings of the level `error`. */
  readonly errors: number;
  /** The count of the findings of the level `warning`. */
  readonly warnings: number;
  /** Each finding of the file. */
  readonly findings: readonly RoomFinding[];
}

/** The marks of one layer. */
export interface RoomLayerMarks {
  /** The name of the layer, for example `electrical/1`. */
  readonly layer: string;
  /** The marks in meters, with the z axis up. A viewer draws them. */
  readonly marks: readonly Mark[];
}

/** The output of `room.marks`. */
export interface RoomMarksOutput {
  /** This value is true when the room model reads the file. */
  readonly ok: boolean;
  /** The marks of each layer that an add-on draws. */
  readonly layers: readonly RoomLayerMarks[];
  /** The layers with no marks: no add-on reads them, or their form has a fault. */
  readonly unread: readonly string[];
  /** The faults of the form. `room.check` gives the other findings. */
  readonly findings: readonly RoomFinding[];
}

/** The type of a mark: the core of the room model gives it. */
type Mark = ReturnType<typeof layerMarks>[number];

/** This function gives the faults of the form of a file as findings. */
function formFindings(errors: readonly string[]): RoomFinding[] {
  return errors.map((message) => ({ part: "form", level: "error", code: "file-form", at: "", message }));
}

/** The settings of a host. */
export interface RoomViewModuleOptions {
  /** The add-ons of the host. The default is the list of the registered add-ons, at each call. */
  readonly addOns?: readonly RoomAddOn[];
}

/**
 * This function gives the module `room.*` with the add-ons of a host.
 *
 * ```ts
 * createRegistry(createRoomViewModule({ addOns: [electricalRoomAddOn()] }));
 * ```
 */
export function createRoomViewModule(options: RoomViewModuleOptions = {}): ProcedureModule {
  const all = (): readonly RoomAddOn[] => options.addOns ?? registeredRoomAddOns();
  const readers = (): readonly RoomAddOn["addOn"][] => all().map((each) => each.addOn);

  const read = createProcedure()
    .path(["room", "read"])
    .input(RoomFileInputSchema)
    .output(RoomReadOutputSchema)
    .meta({
      description: "Read a room file of any version: a room, a scene, a survey or a level, and give its record in the current version",
      tags: ["room"],
      args: ["file"],
      shorts: {},
      output: "json",
      effects: PURE_EFFECTS,
    })
    .handler(async (input: RoomFileInput) => (await observed("room.read", (note): RoomReadOutput => {
        const result = readRoomFile(input.file, readers());
        note({ "room.ok": result.ok });
        if (!result.ok) return { ok: false, layers: [], findings: formFindings(result.errors) };
        const { file } = result;
        const layers = Object.keys(file.scene.layers ?? {});
        note({ "room.file.kind": file.kind, "room.file.version": file.version, "room.layer.count": layers.length });
        return { ok: true, kind: file.kind, version: file.version, record: file.record, layers, findings: file.findings };
      })) as unknown as z.infer<typeof RoomReadOutputSchema>)
    .build();

  const check = createProcedure()
    .path(["room", "check"])
    .input(RoomFileInputSchema)
    .output(RoomCheckOutputSchema)
    .meta({
      description: "Check a room file: its form, the walk of a survey, the walls, the openings, the objects and each layer",
      tags: ["room", "check"],
      args: ["file"],
      shorts: {},
      output: "json",
      effects: PURE_EFFECTS,
    })
    .handler(async (input: RoomFileInput) => (await observed("room.check", (note): RoomCheckOutput => {
        const addOns = readers();
        const result = readRoomFile(input.file, addOns);
        const findings = result.ok ? [...checkRoomFile(result.file, addOns)] : formFindings(result.errors);
        const errors = findings.filter((each) => each.level === "error").length;
        note({ "room.ok": errors === 0, "room.finding.count": findings.length });
        countFindings(findings);
        const counts = { ok: errors === 0, errors, warnings: findings.length - errors, findings };
        if (!result.ok) return counts;
        note({ "room.file.kind": result.file.kind, "room.file.version": result.file.version });
        return { ...counts, kind: result.file.kind, version: result.file.version };
      })) as unknown as z.infer<typeof RoomCheckOutputSchema>)
    .build();

  const marks = createProcedure()
    .path(["room", "marks"])
    .input(RoomFileInputSchema)
    .output(RoomMarksOutputSchema)
    .meta({
      description: "Give the marks of each layer of a room file for a viewer: points, links and meters, in meters",
      tags: ["room", "marks"],
      args: ["file"],
      shorts: {},
      output: "json",
      effects: PURE_EFFECTS,
    })
    .handler(async (input: RoomFileInput) => (await observed("room.marks", (note): RoomMarksOutput => {
        const addOns = all();
        const readable = readers();
        const result = readRoomFile(input.file, readable);
        note({ "room.ok": result.ok });
        if (!result.ok) return { ok: false, layers: [], unread: [], findings: formFindings(result.errors) };
        const { scene } = result.file;
        const names = Object.keys(scene.layers ?? {});
        const drawn: RoomLayerMarks[] = [];
        for (const { addOn, marks: maker } of addOns) {
          if (maker === undefined || !names.includes(addOn.schema)) continue;
          if (!addOn.parse(scene.layers?.[addOn.schema]).ok) continue;
          drawn.push({ layer: addOn.schema, marks: layerMarks(scene, readable, [maker]) });
        }
        const read = new Set(drawn.map((each) => each.layer));
        const unread = names.filter((name) => !read.has(name));
        note({ "room.layer.count": names.length, "room.mark.count": drawn.reduce((sum, each) => sum + each.marks.length, 0), "room.layer.unread.count": unread.length });
        return { ok: true, layers: drawn, unread, findings: [] };
      })) as unknown as z.infer<typeof RoomMarksOutputSchema>)
    .build();

  return defineModule("@procedures/room-view", [read, check, marks]);
}

/** The default module: its add-ons are the registered add-ons, at each call. */
export const roomViewModule: ProcedureModule = createRoomViewModule();

export default roomViewModule;

/**
 * This function registers the procedures of @procedures/room-view in a registry. The default is the
 * global registry.
 */
export function registerRoomViewProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [roomViewModule]);
}
