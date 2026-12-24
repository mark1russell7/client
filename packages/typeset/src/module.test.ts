/**
 * The tests of the procedures of `@procedures/typeset`. Each generated procedure gives the value of the function
 * of the home. The property tests compare the two on seeded cases. Their seeds come from
 * `rigor-generators`, so each run checks the same cases. The telemetry test holds the spans of a call.
 */

import * as home from "@mark1russell7/typeset/breaking";
import * as segmentation from "@mark1russell7/typeset/segmentation";
import * as bidi from "@mark1russell7/typeset/bidi";
import * as hyphen from "@mark1russell7/typeset/hyphen";
import * as hyphenEnUs from "@mark1russell7/typeset/hyphen/en-us";
import * as hyphenDe from "@mark1russell7/typeset/hyphen/de";
import * as hyphenEs from "@mark1russell7/typeset/hyphen/es";
import * as hyphenFr from "@mark1russell7/typeset/hyphen/fr";
import * as measurer from "@mark1russell7/typeset/measurer";
import * as fonts from "@mark1russell7/typeset/fonts";
import * as fontsInspect from "@mark1russell7/typeset/fonts/inspect";
import { exportsModule, type ExportsManifest } from "@procedures/compiler";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { typesetManifest, typesetSegmentationManifest, typesetBidiManifest, typesetHyphenManifest, typesetHyphenEnUsManifest, typesetHyphenDeManifest, typesetHyphenEsManifest, typesetHyphenFrManifest, typesetMeasurerManifest, typesetFontsManifest, typesetFontsInspectManifest, typesetModule } from "./module.js";

/** A width function: each character is 8 wide. A host gives the widths of its own font. */
const widthOf = (text: string): number => 8 * [...text].length;
/** A manifest with the pure procedure `fixture.widthOf`. A hook of a paragraph calls it. */
const fixtureManifest: ExportsManifest = {
  format: "procedures-exports/1",
  package: "fixture",
  version: "0.0.0",
  entry: ".",
  namespace: ["fixture"],
  $defs: {},
  procedures: [
    {
      name: "widthOf",
      path: ["fixture", "widthOf"],
      params: ["text"],
      input: { type: "object", properties: { text: { type: "string" } }, required: ["text"], additionalProperties: false },
      output: { type: "number" },
      effects: { reads: [], writes: [] },
    },
  ],
  exempt: [],
  others: { classes: [], values: 0, types: 0 },
};
const registry = createRegistry(typesetModule, exportsModule(fixtureManifest, { widthOf }, { name: "fixture" }));
const call = async <T>(name: string, input: unknown): Promise<T> => {
  const path = ["typeset", ...name.split(".")];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};
/** The JSON form of a value: a field with no value is not there. */
const json = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string, numRuns = 100): fc.Parameters<T> => ({ seed: seedOf(`typeset: ${name}`), numRuns });

const WIDTH_OF = { $proc: ["fixture", "widthOf"], input: { text: { $ref: "text" } }, $when: "$never" };
const HYPHENATE = { $proc: ["typeset", "hyphen", "enUs", "hyphenate"], input: { word: { $ref: "word" } }, $when: "$never" };
const TEXT = "The quick brown fox jumps over the extraordinary dog";
const words = fc.array(fc.stringMatching(/^[a-z]{1,12}$/), { minLength: 1, maxLength: 20 }).map((list) => list.join(" "));

describe("the paragraph and its lines", () => {
  it("makes a paragraph with the hooks as calls, as the home does with functions", async () => {
    const paragraph = await call<home.Paragraph>("breaking.paragraphOf", { text: TEXT, options: { widthOf: WIDTH_OF, hyphenate: HYPHENATE, stretch: 4, shrink: 2 } });
    expect(paragraph).toEqual(json(home.paragraphOf(TEXT, { widthOf, hyphenate: hyphenEnUs.hyphenate, stretch: 4, shrink: 2 })));
    expect(paragraph.items.some((item) => item.type === "penalty")).toBe(true);
  });

  it("gives the breaks of each breaker, and their lines, as the home does", async () => {
    await fc.assert(
      fc.asyncProperty(words, fc.integer({ min: 40, max: 400 }), fc.constantFrom("greedy", "total-fit", "balanced"), async (text, width, breaker) => {
        const paragraph = json(home.paragraphOf(text, { widthOf }));
        const breaks = home.breakers[breaker].breaks(paragraph, width);
        expect(await call("breaking.breaks", { paragraph, width, breaker })).toEqual(breaks);
        const lines = home.linesOf(paragraph, breaks);
        expect(await call("breaking.linesOf", { paragraph, breaks })).toEqual(lines);
        expect(await call("breaking.raggedness", { lines, width })).toBe(home.raggedness(lines, width));
        expect(lines.map((line) => line.text).join(" ")).toBe(text);
      }),
      params("breaks"),
    );
  });

  it("takes the total fit breaker by default, and the options of a breaker", async () => {
    const paragraph = json(home.paragraphOf(TEXT, { widthOf, hyphenate: hyphenEnUs.hyphenate }));
    const input = { paragraph, width: 100 };
    expect(await call("breaking.breaks", input)).toEqual(home.knuthPlass.breaks(paragraph, 100));
    const options = { linePenalty: 500, flaggedCost: 0 };
    expect(await call("breaking.breaks", { ...input, ...options })).toEqual(home.totalFit(options).breaks(paragraph, 100));
    expect(await call("breaking.breaks", { ...input, breaker: "balanced", steps: 2 })).toEqual(home.balancedBreaker({ steps: 2 }).breaks(paragraph, 100));
    await expect(call("breaking.breaks", { ...input, breaker: "none" })).rejects.toThrow();
  });
});

describe("the segments and the directions of a text", () => {
  it("gives the segments of the home for generated texts", async () => {
    await fc.assert(
      fc.asyncProperty(fc.string({ unit: "grapheme", maxLength: 30 }), async (text) => {
        expect(await call("segmentation.graphemes", { text })).toEqual(segmentation.graphemes(text));
        expect(await call("segmentation.wordBreaks", { text })).toEqual(segmentation.wordBreaks(text));
        expect(await call("segmentation.lineBreaks", { text })).toEqual(segmentation.lineBreaks(text));
        expect(await call("bidi.resolveText", { text })).toEqual(json(bidi.resolveText(text)));
      }),
      params("segments"),
    );
  });

  it("finds the places inside a Thai run with the hook as a call", async () => {
    const text = "ภาษาไทย ok";
    const complex = { $proc: ["typeset", "segmentation", "complexBreaks"], input: { run: { $ref: "run" } }, $when: "$never" };
    const places = await call<unknown[]>("segmentation.lineBreaks", { text, options: { complex } });
    expect(places).toEqual(segmentation.lineBreaks(text, { complex: segmentation.complexBreaks }));
    expect(places.length).toBeGreaterThan(segmentation.lineBreaks(text).length);
  });

  it("gives the visual order of a text in two directions", async () => {
    const resolved = await call<bidi.ResolvedBidi>("bidi.resolveText", { text: "abc אבג" });
    expect(await call("bidi.visualIndexes", { arg0: resolved })).toEqual(bidi.visualIndexes(resolved));
  });
});

describe("the hyphens of a word", () => {
  it.each([
    ["enUs", hyphenEnUs, "hyphenation"],
    ["de", hyphenDe, "Silbentrennung"],
    ["es", hyphenEs, "separaciones"],
    ["fr", hyphenFr, "typographie"],
  ] as const)("gives the places of the language %s", async (name, language, word) => {
    const places = await call<number[]>(`hyphen.${name}.hyphenate`, { word });
    expect(places).toEqual(language.hyphenate(word));
    expect(places.length).toBeGreaterThan(0);
  });

  it("takes the patterns of another language", async () => {
    const set = { patterns: "a1b", exceptions: "", left: 1, right: 1 };
    expect(await call("hyphen.hyphenator", { set, word: "xabx" })).toEqual(hyphen.hyphenator(set)("xabx"));
  });
});

describe("the fonts", () => {
  it("reads a CSS font and the script of a text", async () => {
    const font = "italic 700 16px/1.5 'Noto Sans', serif";
    expect(await call("measurer.parseFont", { font })).toEqual(measurer.parseFont(font));
    expect(await call("measurer.scriptTag", { text: "אבג" })).toBe(measurer.scriptTag("אבג"));
    expect(await call("fonts.isEngineName", { name: "freetype" })).toBe(true);
    expect(await call("fonts.inspect.canvasWords", { text: TEXT })).toEqual(fontsInspect.canvasWords(TEXT));
    expect(await call("fonts.inspect.shapingBudget", { length: 100 })).toEqual(fontsInspect.shapingBudget(100));
    expect(fontsInspect.shapingBudget(100)).toEqual({ operations: 102_400, glyphs: 16_384 });
  });

  it("refuses bytes that are not a font", async () => {
    const options = { faces: [{ family: "None", data: [1, 2, 3, 4] }] };
    expect(() => measurer.fontAdvance({ faces: [{ family: "None", data: Uint8Array.of(1, 2, 3, 4) }] })("a", "16px None")).toThrow();
    await expect(call("measurer.fontAdvance", { options, text: "a", font: "16px None" })).rejects.toThrow();
  });
});

describe("the coverage of the home", () => {
  it("has a procedure with no effect or an exemption for each function of each entry", () => {
    const functionsOf = (entry: object): string[] => Object.entries(entry).flatMap(([name, value]) => (typeof value === "function" && !/^class\b/.test(Function.prototype.toString.call(value)) ? [name] : [])).sort();
    for (const [manifest, entry] of [[typesetManifest, home], [typesetSegmentationManifest, segmentation], [typesetBidiManifest, bidi], [typesetHyphenManifest, hyphen], [typesetHyphenEnUsManifest, hyphenEnUs], [typesetHyphenDeManifest, hyphenDe], [typesetHyphenEsManifest, hyphenEs], [typesetHyphenFrManifest, hyphenFr], [typesetMeasurerManifest, measurer], [typesetFontsManifest, fonts], [typesetFontsInspectManifest, fontsInspect]] as const) {
      expect([...manifest.procedures, ...manifest.exempt].map(({ name }) => name).sort()).toEqual(functionsOf(entry));
      for (const procedure of manifest.procedures) expect(procedure.effects, procedure.name).toEqual({ reads: [], writes: [] });
    }
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span can hold it. */
  const SECRET = "s3cr3t-fixture";
  const PATH = ["typeset", "segmentation", "graphemes"];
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
    expect(await client.call<unknown, unknown>(pathToMethod(PATH), INPUT)).toEqual([...SECRET]);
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
