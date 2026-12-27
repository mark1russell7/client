// The style and the instructions of an app: the form of the two fields, their changes, and the tokens of a host.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { STOCK } from "../test/apps.js";
import { appChangeText, applyAppChanges, diffApps, inverseOf, readAppDoc } from "./changes.js";
import { checkApp } from "./check.js";
import { instructionsProblem, MAX_INSTRUCTIONS, THEME_CHOICES, THEME_PARTS, themeTokens, type ThemeTokens } from "./style.js";
import type { AppManifest } from "./types.js";

const STYLED: AppManifest = { ...STOCK, theme: { accent: "green", corners: "round" }, instructions: "Give each table a column with the shelf." };

describe("the form of the style and the instructions", () => {
  it("accepts each choice of each part, and an app with neither field", () => {
    expect(checkApp(STOCK).problems).toEqual([]);
    for (const part of THEME_PARTS) for (const { id } of THEME_CHOICES[part]) expect(checkApp({ ...STOCK, theme: { [part]: id } }).problems).toEqual([]);
    expect(checkApp({ ...STOCK, instructions: "x".repeat(MAX_INSTRUCTIONS) }).problems).toEqual([]);
  });

  it("names the field of each fault", () => {
    const bad: readonly (readonly [object, string])[] = [
      [{ theme: { accent: "#ff0000" } }, "/theme/accent"],
      [{ theme: { font: 3 } }, "/theme/font"],
      [{ theme: { corners: "round", shadow: "deep" } }, "/theme/shadow"],
      [{ theme: {} }, "/theme"],
      [{ theme: "green" }, "/theme"],
      [{ instructions: "  " }, "/instructions"],
      [{ instructions: 7 }, "/instructions"],
      [{ instructions: "x".repeat(MAX_INSTRUCTIONS + 1) }, "/instructions"],
    ];
    for (const [parts, pointer] of bad) expect(checkApp({ ...STOCK, ...parts }).problems, pointer).toMatchObject([{ code: "schema", pointer }]);
  });
});

describe("the check of instructions with no manifest", () => {
  it("gives the fault in words, and nothing for a good text", () => {
    expect(instructionsProblem("Give each table a title.")).toBeUndefined();
    for (const bad of ["", " \n\t", undefined, null, 7]) expect(instructionsProblem(bad)).toBe("The instructions are a text that is not empty.");
    expect(instructionsProblem("x".repeat(MAX_INSTRUCTIONS))).toBeUndefined();
    expect(instructionsProblem("x".repeat(MAX_INSTRUCTIONS + 1))).toBe("The instructions have 4001 characters, and the limit is 4000.");
  });

  it("has the answer of the manifest for each text, also for a text with characters of two units", () => {
    const unit = fc.constantFrom("x", " ", "\n", "\u{1F600}", "\u00A0", "\uFEFF");
    const text = fc.tuple(unit, fc.constantFrom(0, 1, MAX_INSTRUCTIONS / 2 + 1, MAX_INSTRUCTIONS, MAX_INSTRUCTIONS + 1), unit).map(([a, count, b]) => a.repeat(count) + b);
    fc.assert(
      fc.property(text, (instructions) => {
        expect(instructionsProblem(instructions) === undefined).toBe(checkApp({ ...STOCK, instructions }).problems.length === 0);
      }),
      { seed: 1227, numRuns: 200 },
    );
  });
});

describe("the changes of the style and the instructions", () => {
  it("have one change for each part, in words for a person, and go back", () => {
    const next: AppManifest = { ...STOCK, theme: { font: "mono" } };
    const changes = diffApps(STYLED, next);
    expect(changes.map((change) => appChangeText(change, STYLED))).toEqual([
      'Set the accent from "green" to nothing.',
      'Set the font from nothing to "mono".',
      'Set the corners from "round" to nothing.',
      'Set the instructions from "Give each table a column with the shelf." to nothing.',
    ]);
    expect(applyAppChanges(STYLED, changes)).toEqual({ tag: "ok", value: next });
    expect(applyAppChanges(next, inverseOf(changes))).toEqual({ tag: "ok", value: STYLED });
  });

  it("make the theme with its first part and remove it with its last part", () => {
    const changes = diffApps(STOCK, STYLED);
    expect(applyAppChanges(STOCK, changes)).toEqual({ tag: "ok", value: STYLED });
    const back = applyAppChanges(STYLED, inverseOf(changes));
    expect(back).toEqual({ tag: "ok", value: STOCK });
    expect(back.tag === "ok" && Object.hasOwn(back.value, "theme")).toBe(false);
  });

  it("refuse a change that does not fit, and leave no empty theme", () => {
    const result = applyAppChanges(STOCK, [{ op: "set", field: "accent", before: "red", after: "blue" }]);
    expect(result).toMatchObject({ tag: "err", error: [{ pointer: "/changes/0", message: "The change 1 does not fit: the field accent is not \"red\" now." }] });
    expect(applyAppChanges(STOCK, [{ op: "set", field: "accent", before: null, after: null }])).toEqual({ tag: "ok", value: STOCK });
    expect(applyAppChanges({ ...STOCK, theme: "green" } as unknown as AppManifest, [{ op: "set", field: "accent", before: null, after: "red" }])).toMatchObject({ tag: "err", error: [{ pointer: "/changes/0" }] });
  });

  it("refuse a theme that the diff cannot use, so no part goes away with no word", () => {
    for (const theme of [{}, "green", { shadow: "deep" }, { accent: null }]) {
      const bad = { ...STOCK, theme } as unknown as AppManifest;
      expect(() => diffApps(STOCK, bad)).toThrow(/At "\/theme": A theme has one or more of these parts: accent, font, corners/);
      expect(readAppDoc(bad).tag).toBe("err");
    }
    expect(readAppDoc(STYLED)).toEqual({ tag: "ok", value: STYLED });
  });
});

describe("the tokens of a host", () => {
  const TOKENS: ThemeTokens = {
    accent: { blue: { "--accent": "blue" }, green: { "--accent": "green", "--soft": "lime" }, violet: {}, amber: {}, red: {} },
    font: { condensed: {}, mono: { "--font": "mono" } },
    corners: { square: {}, round: { "--radius": "18px" } },
  };

  it("join the tokens of each part of the theme", () => {
    expect(themeTokens(STYLED.theme, TOKENS)).toEqual({ "--accent": "green", "--soft": "lime", "--radius": "18px" });
    expect(themeTokens(undefined, TOKENS)).toEqual({});
    expect(themeTokens({ accent: "constructor" } as never, TOKENS)).toEqual({});
  });
});
