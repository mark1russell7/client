/** The files of `manifest.generate`, and the time that they show. */

import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as z from "zod";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createProcedure, invokePath, outputValue, ProcedureRegistry, type AnyProcedure } from "@procedures/client";
import { getProcedureInfos } from "../discovery/index.js";
import { generateJsonString, generateTypeScript } from "../manifest/index.js";
import { manifestGenerateProcedure, type ManifestGenerateInput, type ManifestGenerateOutput } from "./manifest.generate.js";

const TIME = "2026-01-02T03:04:05.000Z";
const registry = new ProcedureRegistry();
registry.register(manifestGenerateProcedure as AnyProcedure);
registry.register(
  createProcedure()
    .path(["notes", "add"])
    .input(z.object({ text: z.string() }))
    .output(z.number())
    .meta({ description: "Add a note", effects: { reads: [], writes: [] } })
    .handler(async () => 1)
    .build(),
);

const generate = async (input: ManifestGenerateInput): Promise<ManifestGenerateOutput> =>
  (await outputValue(await invokePath(["manifest", "generate"], input, { registry }), ["manifest", "generate"])) as ManifestGenerateOutput;

let folder: string;
beforeAll(() => void (folder = mkdtempSync(join(tmpdir(), "manifest-"))));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

describe("manifest.generate", () => {
  it("writes each file with its name, in a folder that was not there", async () => {
    const outputDir = join(folder, "deep", "out");
    const made = await generate({ formats: ["json", "typescript"], namespace: ["notes"], outputDir });
    expect(made.filesWritten).toEqual([join(outputDir, "procedures.json"), join(outputDir, "procedures.d.ts")]);
    expect(readdirSync(outputDir).sort()).toEqual(["procedures.d.ts", "procedures.json"]);
    expect(JSON.parse(readFileSync(join(outputDir, "procedures.json"), "utf8"))).toEqual(made.json);
    expect(readFileSync(join(outputDir, "procedures.d.ts"), "utf8")).toBe(made.typescript);
  });

  it("writes no file without the folder", async () => {
    const made = await generate({});
    expect([made.filesWritten, made.typescript, made.json?.procedures.length]).toEqual([undefined, undefined, 2]);
  });

  it("gives the error of the folder, and not the error of the write after it", async () => {
    const file = join(folder, "file");
    writeFileSync(file, "");
    await expect(generate({ outputDir: join(file, "out") })).rejects.toThrow(/mkdir/);
    expect(existsSync(join(file, "out"))).toBe(false);
  });

  it("gives equal files for equal procedures and one time", async () => {
    const input = { formats: ["json", "typescript"] as const, namespace: ["notes"] };
    const [first, second] = [await generate({ ...input, formats: [...input.formats], generatedAt: TIME }), await generate({ ...input, formats: [...input.formats], generatedAt: TIME })];
    expect(first).toEqual(second);
    expect(first.json?.generatedAt).toBe(TIME);
    expect(first.typescript).toContain(TIME);
    await expect(generate({ generatedAt: "*/ yesterday" })).rejects.toThrow();
    const before = Date.now();
    expect(Date.parse((await generate({})).json!.generatedAt)).toBeGreaterThanOrEqual(before);
  });
});

describe("the public functions of a manifest", () => {
  it("give the types of the procedures of a registry with the option schemas", () => {
    expect(generateTypeScript(getProcedureInfos(registry))).toContain("input: unknown;");
    const text = generateTypeScript(getProcedureInfos(registry, ([first]) => first === "notes", { schemas: true }), { generatedAt: TIME });
    expect(text).toContain("text: string;");
    expect(text).toContain("output: number;");
    expect(text).not.toContain("unknown");
  });

  it("take a time as a text or a Date, and refuse a text that is no time", () => {
    expect(generateJsonString([], { generatedAt: new Date(TIME) })).toBe(generateJsonString([], { generatedAt: TIME }));
    expect(() => generateTypeScript([], { generatedAt: "*/" })).toThrow(RangeError);
  });
});
