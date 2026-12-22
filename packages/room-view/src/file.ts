/**
 * The read of a room file: the JSON of a room, a scene, a survey or a level. It reads each version of the room model.
 * The result is one scene with its findings, so the checks and the marks have one input. These functions change nothing.
 */

import {
  checkLayers,
  checkScene,
  expandLevel,
  expandSurvey,
  resultScene,
  SCENE_SCHEMA,
  type AddOn,
  type FileKind,
  type FindingLevel,
  type LayerFinding,
  type Scene,
  type SurveyCheckResult,
  type SurveyClosure,
} from "@mark1russell7/room-view";
import { readRecord, type RecordRead } from "@mark1russell7/room-view/schema";

/**
 * The part of the check that gives a finding.
 *
 * - `form`: the file is not a record that the room model reads.
 * - `read`: the read of an old version.
 * - `survey`: the walk of a survey, or a connection of a level.
 * - `room`: the room and its objects.
 * - `layer`: a layer of an add-on.
 */
export const ROOM_FINDING_PARTS = ["form", "read", "survey", "room", "layer"] as const;

/** A part of the check of a room file. */
export type RoomFindingPart = (typeof ROOM_FINDING_PARTS)[number];

/** One finding of a room file. */
export interface RoomFinding {
  readonly part: RoomFindingPart;
  readonly level: FindingLevel;
  readonly code: string;
  /** The `id` of the record with the fault. A finding of the full file has an empty text. */
  readonly at: string;
  readonly message: string;
  /** The kind of the record, for example `wall`. Only the part `room` has it. */
  readonly record?: string;
  /** The name of the layer, for example `electrical/1`. */
  readonly layer?: string;
  /** The `id` of the room of a level. */
  readonly room?: string;
  /** The `id` of the second record of the fault. */
  readonly other?: string;
}

/** The scene of a room file, with the findings of the read and of the expansion. */
export interface RoomFile {
  readonly kind: FileKind;
  /** The version of the format in the file. */
  readonly version: 1 | 2;
  /** The record in the current version. */
  readonly record: Extract<RecordRead, { ok: true }>["record"];
  /** The scene of the record. A room gives a scene with no objects. A survey and a level give their expansion. */
  readonly scene: Scene;
  /** The findings of the parts `read` and `survey`, and the layers that the expansion did not carry. */
  readonly findings: readonly RoomFinding[];
}

/** The result of `readRoomFile`: the file, or the faults of its form. */
export type RoomFileRead = { readonly ok: true; readonly file: RoomFile } | { readonly ok: false; readonly errors: readonly string[] };

/** This function gives a number with 3 decimals at most. */
function show(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}

function layerFinding(finding: LayerFinding): RoomFinding {
  return { ...plain(finding), part: "layer" } as RoomFinding;
}

/** This function removes the fields with no value, so a finding is the same before and after JSON. */
function plain<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, field]) => field !== undefined)) as Partial<T>;
}

/** This function gives the finding of a walk that is not closed. */
function closureFindings(closure: SurveyClosure, unit: string, room?: string): readonly RoomFinding[] {
  if (closure.closed) return [];
  const message = `The walk${room === undefined ? "" : ` of the room "${room}"`} is not closed: its end is ${show(closure.gap)} ${unit} from its start, and its turns miss one full turn by ${show(closure.turn)} degrees.`;
  return [{ part: "survey", level: "error", code: "walk-open", at: "", message, ...(room === undefined ? {} : { room }) }];
}

/** This function gives a finding for each check of a survey that names a side that the survey does not have. */
function checkFindings(checks: readonly SurveyCheckResult[], room?: string): readonly RoomFinding[] {
  return checks
    .filter((check) => check.model === undefined)
    .map((check) => ({ part: "survey", level: "error", code: "check-side", at: check.id, message: `The check "${check.id}" names a side that the survey does not have.`, ...(room === undefined ? {} : { room }) }));
}

/**
 * This function reads the JSON of a room file and gives its scene.
 *
 * @param value - The JSON of a room, a scene, a survey or a level.
 * @param addOns - The add-ons that read the layers. The scene keeps a layer of no add-on, but a survey and a level do not carry it.
 */
export function readRoomFile(value: unknown, addOns: readonly AddOn<unknown>[] = []): RoomFileRead {
  const read = readRecord(value, addOns);
  if (!read.ok) return read;
  const findings: RoomFinding[] = read.findings.map((finding) => ({ ...plain(finding), part: "read", at: "" }) as RoomFinding);
  const file = (scene: Scene): RoomFileRead => ({ ok: true, file: { kind: read.kind, version: read.version, record: read.record, scene, findings } });
  if (read.kind === "room") return file({ schema: SCENE_SCHEMA, ...(read.record.name === undefined ? {} : { name: read.record.name }), room: read.record });
  if (read.kind === "scene") return file(read.record);
  if (read.kind === "survey") {
    const result = expandSurvey(read.record, { addOns });
    findings.push(...closureFindings(result.closure, read.record.unit), ...checkFindings(result.checks), ...result.layerFindings.map(layerFinding));
    return file(resultScene(result));
  }
  const result = expandLevel(read.record, { addOns });
  for (const room of result.rooms) findings.push(...closureFindings(room.result.closure, read.record.unit, room.id), ...checkFindings(room.result.checks, room.id));
  for (const connection of result.connections) {
    if (connection.fits) continue;
    const why = connection.fault === undefined ? `its two openings are ${show(connection.gap ?? 0)} ${read.record.unit} apart and ${show(connection.turn ?? 0)} degrees from parallel` : `it has the fault "${connection.fault}"`;
    findings.push({ part: "survey", level: connection.fault === undefined ? "warning" : "error", code: "connection-fit", at: connection.id, message: `The connection "${connection.id}" does not fit: ${why}.` });
  }
  findings.push(...result.layerFindings.map(layerFinding));
  return file(resultScene(result));
}

/** This function gives each finding of a room file: the read, the survey, the room with its objects, and the layers. */
export function checkRoomFile(file: RoomFile, addOns: readonly AddOn<unknown>[] = []): readonly RoomFinding[] {
  const core = checkScene(file.scene).map((finding) => ({ ...plain(finding), part: "room" }) as RoomFinding);
  return [...file.findings, ...core, ...checkLayers(file.scene, addOns).map(layerFinding)];
}
