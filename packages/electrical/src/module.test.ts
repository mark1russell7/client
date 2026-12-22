/** The tests of `electrical.circuits`, and of the electrical layer in the procedures `room.*`. */

import { circuitStates } from "@mark1russell7/electrical";
import { SAMPLE_ELECTRICAL_SCENE, SAMPLE_SCENE_LAYER } from "@mark1russell7/electrical/sample";
import { SAMPLE_ROOM, SAMPLE_SCENE } from "@mark1russell7/room-view/sample";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { createRoomViewModule, type RoomCheckOutput, type RoomMarksOutput, type RoomReadOutput } from "@procedures/room-view";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { electricalModule, electricalRoomAddOn, type ElectricalCircuitsOutput } from "./module.js";
import { ELECTRICAL_DURATION_METRIC, ELECTRICAL_SCOPE } from "./telemetry.js";

const registry = createRegistry(electricalModule, createRoomViewModule({ addOns: [electricalRoomAddOn()] }));
const call = async <T>(path: [string, string], input: unknown): Promise<T> => (await outputValue(await invokePath(path, input, { registry }), path)) as T;
const circuits = (file: unknown, options: object = {}) => call<ElectricalCircuitsOutput>(["electrical", "circuits"], { file, ...options });

describe("electrical.circuits", () => {
  it("gives the states that the library gives", async () => {
    const result = await circuits(SAMPLE_ELECTRICAL_SCENE);
    expect(result.ok).toBe(true);
    expect(result.circuits).toEqual(JSON.parse(JSON.stringify(circuitStates(SAMPLE_SCENE_LAYER))));
    // Circuit B has 1260 W of a limit of 1440 W, so it is near the limit
    expect(result.circuits.map(({ circuit, watts, limit, level }) => ({ circuit, watts, limit, level }))).toEqual([
      { circuit: "a", watts: 420, limit: 1440, level: "ok" },
      { circuit: "b", watts: 1260, limit: 1440, level: "near" },
    ]);
  });

  it("uses the options of the call", async () => {
    expect((await circuits(SAMPLE_ELECTRICAL_SCENE, { near: 0.9 })).circuits.map((each) => each.level)).toEqual(["ok", "ok"]);
    await expect(circuits(SAMPLE_ELECTRICAL_SCENE, { near: 2 })).rejects.toThrow();
  });

  it("gives the reason when the file has no electrical layer, or a layer with a fault", async () => {
    expect(await circuits(SAMPLE_SCENE)).toMatchObject({ ok: false, circuits: [], errors: ['The file has no layer "electrical/1".'] });
    expect((await circuits({ ...SAMPLE_SCENE, layers: { "electrical/1": { schema: "electrical/1", outlets: 1 } } })).errors[0]).toContain("outlets");
    expect((await circuits(null)).ok).toBe(false);
  });
});

describe("the electrical layer in room.*", () => {
  it("reads the old electrical records of a file of version 1", async () => {
    const wall = SAMPLE_ROOM.walls[0]!.id;
    const old = { ...SAMPLE_ROOM, schema: "room/1", outlets: [{ id: "o", wall, face: "left", offset: 2, height: 0.3, circuit: "a" }], circuits: [{ id: "a", limit: 1440 }] };
    expect(await call<RoomReadOutput>(["room", "read"], { file: old })).toMatchObject({ ok: true, kind: "scene", version: 1, layers: ["electrical/1"] });
    expect((await circuits(old)).circuits).toMatchObject([{ circuit: "a", limit: 1440, outlets: ["o"] }]);
  });

  it("checks the layer and gives its marks", async () => {
    const check = await call<RoomCheckOutput>(["room", "check"], { file: SAMPLE_ELECTRICAL_SCENE });
    expect(check.errors).toBe(0);
    expect(check.findings.filter((finding) => finding.code === "layer-unknown")).toEqual([]);
    const marks = await call<RoomMarksOutput>(["room", "marks"], { file: SAMPLE_ELECTRICAL_SCENE });
    expect(marks.unread).toEqual([]);
    const types = marks.layers[0]!.marks.map((mark) => mark.type);
    expect(["point", "link", "meter"].map((type) => types.filter((each) => each === type).length)).toEqual([7, 5, 2]);
  });
});

describe("telemetry", () => {
  const telemetry = captureTelemetry();
  beforeAll(() => telemetry.register());
  afterAll(() => telemetry.shutdown());

  it("gives the call a span and a duration, with no value of the file", async () => {
    await circuits(SAMPLE_ELECTRICAL_SCENE);
    const span = (await telemetry.spans()).find((each) => each.instrumentationScope.name === ELECTRICAL_SCOPE)!;
    expect(span.name).toBe("electrical.circuits");
    expect(span.attributes).toMatchObject({ "electrical.ok": true, "electrical.circuit.count": 2 });
    expect((await telemetry.metricPoints()).map((metric) => metric.name)).toContain(ELECTRICAL_DURATION_METRIC);
  });
});
