/**
 * The tests of the procedures of `@procedures/layout-contract`. Each generated procedure gives the value of the function
 * of the home. The property tests compare the two on seeded cases. Their seeds come from
 * `rigor-generators`, so each run checks the same cases. The telemetry test holds the spans of a call.
 */

import * as home from "@mark1russell7/layout-contract";
import * as text from "@mark1russell7/layout-contract/text";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { layoutContractManifest, layoutContractTextManifest, layoutContractModule } from "./module.js";

const registry = createRegistry(layoutContractModule);
const call = async <T>(name: string, input: unknown): Promise<T> => {
  const path = ["layout", ...name.split(".")];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};
/** The JSON form of a value: a field with no value is not there. */
const json = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string, numRuns = 100): fc.Parameters<T> => ({ seed: seedOf(`layout-contract: ${name}`), numRuns });

const number = fc.integer({ min: -50, max: 50 });
const point = fc.record({ x: number, y: number });
const point3 = fc.record({ x: number, y: number, z: number });
const box = fc.record({ x: number, y: number, w: fc.integer({ min: 1, max: 30 }), h: fc.integer({ min: 1, max: 30 }) });
const INPUT = { schema: "layout-input/1", id: "two", set: "test", family: "pair", seed: 1, boxes: [{ id: "a", x: 0, y: 0, w: 10, h: 10 }, { id: "b", x: 20, y: 0, w: 10, h: 10 }], edges: [] } as unknown as home.LayoutInput;

describe("the generated procedures of layout-contract", () => {
  it("agrees with the home on the geometry of generated points and boxes", async () => {
    await fc.assert(
      fc.asyncProperty(point, point, point, point, async (a, b, c, d) => {
        expect(await call("segmentsCross", { a, b, c, d })).toBe(home.segmentsCross(a, b, c, d));
        expect(await call("pathOf", { points: [a, b, c, d] })).toEqual(json(home.pathOf([a, b, c, d])));
      }),
      params("segments"),
    );
    await fc.assert(
      fc.asyncProperty(fc.array(box, { minLength: 1, maxLength: 6 }), async (list) => {
        const boxes = list.map((one, at) => ({ id: `b${at}`, ...one }));
        expect(await call("countOverlaps", { boxes })).toBe(home.countOverlaps(boxes));
      }),
      params("countOverlaps"),
    );
  });

  it("agrees with the home on a rotation in three dimensions", async () => {
    await fc.assert(
      fc.asyncProperty(point3.filter((axis) => home.length3(axis) > 0), fc.integer({ min: -6, max: 6 }), point3, async (axis, angle, at) => {
        const rotation = await call<home.Rotation3>("rotationAbout", { axis, angle });
        const turned = await call<home.Point3>("rotatePoint3", { rotation, point: at });
        // The JSON form has no negative zero
        expect(turned).toEqual(json(home.rotatePoint3(home.rotationAbout(axis, angle), at)));
        expect(home.length3(turned)).toBeCloseTo(home.length3(at), 6);
      }),
      params("rotation"),
    );
  });

  it("gives each cell of a Hilbert curve one time", async () => {
    const side = 8;
    const cells = new Set<string>();
    for (let index = 0; index < side * side; index += 1) {
      const [x, y] = await call<[number, number]>("hilbertCell", { index, side });
      expect(await call("hilbertIndex", { x, y, side })).toBe(index);
      cells.add(`${x},${y}`);
    }
    expect(cells.size).toBe(side * side);
  });

  it("checks a layout input and gives its hash", async () => {
    expect(await call("checkInput", { input: INPUT })).toEqual([]);
    expect(await call("checkInput", { input: { ...INPUT, boxes: [INPUT.boxes[0], INPUT.boxes[0]] } })).not.toEqual([]);
    expect(await call("documentHash", { doc: INPUT })).toBe(home.documentHash(INPUT));
    expect(await call("pictureOf", { input: INPUT })).toEqual(json(home.pictureOf(INPUT)));
  });

  it("refuses an input that is not in the schema", async () => {
    await expect(call("hilbertCell", { index: "1", side: 8 })).rejects.toThrow();
    await expect(call("segmentsCross", { a: { x: 0 } })).rejects.toThrow();
  });
});

describe("layout.text.layout", () => {
  const measurer = text.createMeasurer((segment) => 8 * [...segment].length);

  it("gives the layout of the home for generated texts and widths", async () => {
    const words = fc.array(fc.constantFrom("a", "of", "the", "layout", "contract"), { minLength: 0, maxLength: 12 }).map((list) => list.join(" "));
    await fc.assert(
      fc.asyncProperty(words, fc.integer({ min: 20, max: 200 }), fc.constantFrom("greedy", "total-fit", "balanced"), async (value, wrapWidth, breaker) => {
        const options = { lineHeight: 10, wrapWidth, breaker } as const;
        expect(await call("text.layout", { text: value, advances: { other: 8 }, options })).toEqual(json(text.layoutText(value, { ...options, font: "f", measurer })));
      }),
      params("text layout"),
    );
  });

  it("reads the width of each character", async () => {
    const answer = await call("text.layout", { text: "iim", advances: { characters: { i: 3, m: 11 }, other: 100 }, options: { lineHeight: 10, padding: 2 } });
    expect(answer).toMatchObject({ lines: ["iim"], widths: [17], lineCount: 1, height: 10, truncated: false });
    expect(await call("text.layout", { text: "é", advances: { characters: { e: 1 }, other: 5 }, options: { lineHeight: 10 } })).toMatchObject({ widths: [5] });
  });

  it("cuts a text that is too long", async () => {
    expect(await call("text.layout", { text: "one two three four", advances: { other: 8 }, options: { lineHeight: 10, wrapWidth: 60, maxLines: 1 } })).toMatchObject({ lineCount: 1, truncated: true });
  });

  it("refuses a negative width", async () => {
    await expect(call("text.layout", { text: "a", advances: { other: -1 }, options: { lineHeight: 10 } })).rejects.toThrow();
  });
});

describe("the coverage of the home", () => {
  it("has a procedure with no effect or an exemption for each function of each entry", () => {
    const functionsOf = (entry: object): string[] => Object.entries(entry).flatMap(([name, value]) => (typeof value === "function" && !/^class\b/.test(Function.prototype.toString.call(value)) ? [name] : [])).sort();
    for (const [manifest, entry] of [[layoutContractManifest, home], [layoutContractTextManifest, text]] as const) {
      expect([...manifest.procedures, ...manifest.exempt].map(({ name }) => name).sort()).toEqual(functionsOf(entry));
      for (const procedure of manifest.procedures) expect(procedure.effects, procedure.name).toEqual({ reads: [], writes: [] });
    }
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span can hold it. */
  const SECRET = "s3cr3t-fixture";
  const PATH = ["layout", "text", "graphemesOf"];
  const NAME = PATH.join(".");
  const INPUT = { text: SECRET };
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });

  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  it("gives a client span and a server span, with no value of the input", async () => {
    const client = new Client({ transport: new LocalTransport({ registry }) });
    expect(await client.call<unknown, unknown>(pathToMethod(PATH), INPUT)).toEqual(text.graphemesOf(SECRET));
    await outputValue(await invokePath(PATH, INPUT, { registry, interceptors: [tracingInterceptor({ onSpan: () => undefined })] }), PATH);

    const all = await capture.spans();
    const named = all.filter((span) => span.instrumentationScope.name === "@procedures/client" && span.name === NAME);
    for (const kind of [SpanKind.CLIENT, SpanKind.SERVER]) {
      const [span, ...more] = named.filter((one) => one.kind === kind);
      expect(more, SpanKind[kind]).toEqual([]);
      expect(span?.attributes["rpc.method"], SpanKind[kind]).toBe(NAME);
    }
    for (const span of all) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
