/**
 * The tests of the procedures `room.*`. The add-on of the tests is made up: the core and this package name no topic.
 */

import { context, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import type { AddOn, Anchor } from "@mark1russell7/room-view";
import type { AddOnMarks } from "@mark1russell7/room-view/marks";
import { SAMPLE_LEVEL, SAMPLE_ROOM, SAMPLE_SCENE, SAMPLE_SURVEY } from "@mark1russell7/room-view/sample";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import fc from "fast-check";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { roomAddOn } from "./add-ons.js";
import { createRoomViewModule, type RoomCheckOutput, type RoomMarksOutput, type RoomReadOutput } from "./module.js";
import { ROOM_DURATION_METRIC, ROOM_FAILURE_EVENT, ROOM_FINDINGS_METRIC, ROOM_SCOPE } from "./telemetry.js";

/** A text that no span, point or log record can hold. */
const SECRET = "secret-name";

interface Sensors {
  readonly schema: "sensor/1";
  readonly sensors: readonly { readonly id: string; readonly anchor: Anchor }[];
}

const sensorAddOn: AddOn<Sensors> = {
  schema: "sensor/1",
  parse: (value) => {
    const layer = value as Partial<Sensors> | null;
    return Array.isArray(layer?.sensors) ? { ok: true, layer: layer as Sensors } : { ok: false, errors: ["The layer has no list of sensors."] };
  },
  anchors: (layer) => new Map(layer.sensors.map((sensor) => [sensor.id, sensor.anchor])),
  withAnchors: (layer, anchors) => ({ ...layer, sensors: layer.sensors.map((sensor) => ({ ...sensor, anchor: anchors.get(sensor.id) ?? sensor.anchor })) }),
  check: (layer) => (layer.sensors.length === 0 ? [{ level: "warning", code: "no-sensor", at: "", message: "The layer has no sensor." }] : []),
};

const sensorMarks: AddOnMarks<Sensors> = {
  schema: "sensor/1",
  marks: (layer, space) =>
    layer.sensors.flatMap((sensor) => {
      const frame = space.frame(sensor.anchor);
      return frame === undefined ? [] : [{ type: "point", record: `sensor/1:${sensor.id}`, kind: "sensor", level: "ok", label: sensor.id, frame: { at: frame.at, out: frame.out } } as const];
    }),
};

const registry = createRegistry(createRoomViewModule({ addOns: [roomAddOn(sensorAddOn, sensorMarks as unknown as AddOnMarks<Sensors>)] }));
const call = async <T>(name: string, file: unknown): Promise<T> => (await outputValue(await invokePath(["room", name], { file }, { registry }), ["room", name])) as T;

const wall = SAMPLE_ROOM.walls[0]!.id;
const layer = (id = SECRET): Sensors => ({ schema: "sensor/1", sensors: [{ id, anchor: { on: "wall", wall, face: "left", offset: 2, height: 1 } }] });
const withLayer = (value: unknown): unknown => ({ ...SAMPLE_SCENE, layers: { "sensor/1": value } });

describe("room.read", () => {
  it("reads each kind of file", async () => {
    for (const [file, kind] of [[SAMPLE_ROOM, "room"], [SAMPLE_SCENE, "scene"], [SAMPLE_SURVEY, "survey"], [SAMPLE_LEVEL, "level"]] as const) {
      const read = await call<RoomReadOutput>("read", file);
      expect(read).toMatchObject({ ok: true, kind, version: 2 });
      expect(read.record).toEqual(file);
    }
  });

  it("reads version 1 and gives the record in version 2", async () => {
    const read = await call<RoomReadOutput>("read", { ...SAMPLE_ROOM, schema: "room/1" });
    expect(read).toMatchObject({ ok: true, kind: "room", version: 1 });
    expect(read.record).toEqual(SAMPLE_ROOM);
  });

  it("names the layers of the file", async () => {
    expect((await call<RoomReadOutput>("read", withLayer(layer()))).layers).toEqual(["sensor/1"]);
  });

  it("gives a finding, not an error, for each value that is not a room file", async () => {
    await fc.assert(
      fc.asyncProperty(fc.jsonValue(), async (value) => {
        const read = await call<RoomReadOutput>("read", value);
        expect(read.ok).toBe(false);
        expect(read.findings.length).toBeGreaterThan(0);
        for (const finding of read.findings) expect(finding).toMatchObject({ part: "form", code: "file-form" });
      }),
      { seed: 1222, numRuns: 50 },
    );
  });
});

describe("room.check", () => {
  it("accepts the samples", async () => {
    for (const file of [SAMPLE_ROOM, SAMPLE_SCENE, SAMPLE_SURVEY, SAMPLE_LEVEL]) {
      const result = await call<RoomCheckOutput>("check", file);
      expect(result.findings.filter((finding) => finding.level === "error")).toEqual([]);
      expect(result.ok).toBe(true);
    }
  });

  it("gives the fault of the room, with the record", async () => {
    const result = await call<RoomCheckOutput>("check", { ...SAMPLE_ROOM, openings: [{ id: "d", wall: "none", kind: "door", offset: 0, width: 1, height: 2 }] });
    expect(result).toMatchObject({ ok: false, errors: 1, findings: [{ part: "room", code: "opening-wall", record: "opening", at: "d" }] });
  });

  it("tells a walk that is not closed", async () => {
    const [first, ...sides] = SAMPLE_SURVEY.sides;
    const result = await call<RoomCheckOutput>("check", { ...SAMPLE_SURVEY, openings: [], objects: [], sides: [{ ...first!, length: first!.length * 2 }, ...sides] });
    expect(result.ok).toBe(false);
    expect(result.findings).toContainEqual(expect.objectContaining({ part: "survey", code: "walk-open" }));
  });

  it("checks a layer with its add-on, and warns about a layer with no add-on", async () => {
    const far = { ...layer("a"), sensors: [{ id: "a", anchor: { on: "wall", wall: "none", face: "left", offset: 0, height: 0 } }] };
    expect((await call<RoomCheckOutput>("check", withLayer(far))).findings).toContainEqual(expect.objectContaining({ part: "layer", layer: "sensor/1", code: "anchor-wall", at: "a" }));
    expect((await call<RoomCheckOutput>("check", { ...SAMPLE_SCENE, layers: { "other/1": {} } })).findings).toContainEqual(expect.objectContaining({ part: "layer", layer: "other/1", code: "layer-unknown", level: "warning" }));
  });
});

describe("room.marks", () => {
  it("gives the marks of each layer that an add-on reads, and names the others", async () => {
    const result = await call<RoomMarksOutput>("marks", { ...SAMPLE_SCENE, layers: { "sensor/1": layer("a"), "other/1": {} } });
    expect(result).toMatchObject({ ok: true, layers: [{ layer: "sensor/1", marks: [{ type: "point", record: "sensor/1:a" }] }], unread: ["other/1"] });
  });

  it("names a layer with a fault of its form", async () => {
    expect(await call<RoomMarksOutput>("marks", withLayer({}))).toEqual({ ok: true, layers: [], unread: ["sensor/1"], findings: [] });
  });

  it("carries the layer of a survey to the room", async () => {
    const survey = { ...SAMPLE_SURVEY, layers: { "sensor/1": { ...layer("a"), sensors: [{ id: "a", anchor: { on: "wall", wall: SAMPLE_SURVEY.sides[0]!.id, face: "left", offset: 1, height: 1 } }] } } };
    expect((await call<RoomMarksOutput>("marks", survey)).layers[0]?.marks).toHaveLength(1);
  });
});

describe("roomAddOn", () => {
  it("refuses the marks of a different layer", () => {
    expect(() => roomAddOn(sensorAddOn, { ...sensorMarks, schema: "other/1" })).toThrow(RangeError);
  });
});

describe("telemetry", () => {
  const telemetry = captureTelemetry();
  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    telemetry.register();
  });
  beforeEach(() => telemetry.reset());
  afterAll(async () => {
    context.disable();
    await telemetry.shutdown();
  });

  it("gives each call a span and a duration, and counts the findings of a check", async () => {
    await call("read", withLayer(layer()));
    await call("check", { [SECRET]: SECRET });
    await call("marks", withLayer(layer()));
    const spans = (await telemetry.spans()).filter((span) => span.instrumentationScope.name === ROOM_SCOPE);
    expect(spans.map((span) => span.name)).toEqual(["room.read", "room.check", "room.marks"]);
    expect(spans[0]!.attributes).toMatchObject({ "room.ok": true, "room.file.kind": "scene", "room.file.version": 2, "room.layer.count": 1 });
    expect(spans[2]!.attributes).toMatchObject({ "room.mark.count": 1, "room.layer.unread.count": 0 });
    const all = await telemetry.metricPoints();
    expect(all.filter((point) => point.name === ROOM_DURATION_METRIC)).toHaveLength(3);
    const points = all.filter((point) => point.name === ROOM_FINDINGS_METRIC);
    expect(points.map((point) => point.attributes)).toEqual([{ "room.finding.part": "form", "room.finding.level": "error" }]);
    expect(JSON.stringify([spans.map((span) => [span.name, span.attributes, span.events]), all])).not.toContain(SECRET);
  });

  it("gives a failure the status ERROR and one log record", async () => {
    const broken = createRegistry(createRoomViewModule({ addOns: [roomAddOn({ ...sensorAddOn, check: () => { throw new TypeError(SECRET); } })] }));
    await expect((async () => outputValue(await invokePath(["room", "check"], { file: withLayer(layer()) }, { registry: broken }), ["room", "check"]))()).rejects.toThrow();
    const span = (await telemetry.spans()).find((each) => each.name === "room.check")!;
    expect(span.status.code).toBe(SpanStatusCode.ERROR);
    expect((await telemetry.logRecords()).filter((record) => record.eventName === ROOM_FAILURE_EVENT)).toHaveLength(1);
  });
});
