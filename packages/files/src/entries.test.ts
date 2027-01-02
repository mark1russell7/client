/**
 * The tests of the other entries of `@mark1russell7/files`.
 *
 * - The root exports each function of `/glob`, `/ignore`, `/mode` and `/url-path`, so the root wrap covers them.
 * - The generated procedures `files.archive.*` give the values of the functions of `/archive`, through JSON. The bytes
 *   are lists of integers. A function that reads a source or gives a stream has a decision in `wraps.unwrapped.json`.
 * - The generated procedures `files.path.*` give the values of the functions of `/path`. The procedures
 *   `files.path.formatPath` and `files.path.parsePath` give the text of a path in each form of the entry, and read it.
 */

import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as root from "@mark1russell7/files";
import * as archive from "@mark1russell7/files/archive";
import * as glob from "@mark1russell7/files/glob";
import * as ignore from "@mark1russell7/files/ignore";
import * as mode from "@mark1russell7/files/mode";
import * as path from "@mark1russell7/files/path";
import * as urlPath from "@mark1russell7/files/url-path";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import unwrapped from "../wraps.unwrapped.json" with { type: "json" };
import { filesArchiveManifest, filesManifest, filesModule, filesPathManifest } from "./module.js";

/** The entries of the home whose functions the root also exports. */
const IN_ROOT: Readonly<Record<string, object>> = { "./glob": glob, "./ignore": ignore, "./mode": mode, "./url-path": urlPath };

/** The entries of the home that have no procedure, each with its reason in `wraps.entries.json`. */
const DECIDED = ["./atomic", "./structure", "./text-cache"];

const functionsOf = (entry: object): [string, unknown][] => Object.entries(entry).filter(([, value]) => typeof value === "function");

const registry = createRegistry(filesModule);
const callIn = async <T>(space: string, name: string, input: unknown): Promise<T> => {
  const at = ["files", space, name];
  return (await outputValue(await invokePath(at, input, { registry }), at)) as T;
};
const call = <T>(name: string, input: unknown): Promise<T> => callIn<T>("archive", name, input);

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with a list of integers for bytes. */
const asJson = (value: unknown): unknown =>
  JSON.parse(JSON.stringify(value ?? null, (_, one: unknown) => (one instanceof Uint8Array ? [...one] : one))) as unknown;

const TIME = "2026-01-02T03:04:06.000Z";
const TEXT = new TextEncoder().encode("one two one two one two");
const ZIP = archive.writeZipEntries([
  { name: "a/b.txt", bytes: TEXT, modified: new Date(TIME) },
  { name: "c.bin", bytes: Uint8Array.of(0, 255), method: 0 },
]);
const bytes = [...ZIP];

/** A ZIP archive with a program, a link that leaves the folder, and a name that leaves it. */
const ESCAPING = archive.writeZipEntries([
  { name: "bin/run", bytes: TEXT, mode: 0o755 },
  { name: "out", kind: "symlink", bytes: new TextEncoder().encode("../outside") },
  { name: "../up.txt", bytes: TEXT },
]);

/** This function gives the bytes of a tar archive with empty entries: one header for each, and the two blocks of its end. */
function tarOf(entries: readonly { readonly name: string; readonly type: string; readonly link?: string }[]): Uint8Array {
  const out = new Uint8Array(512 * (entries.length + 2));
  for (const [index, { name, type, link = "" }] of entries.entries()) {
    const header = out.subarray(index * 512, (index + 1) * 512);
    const put = (text: string, offset: number): void => header.set(new TextEncoder().encode(text), offset);
    put(name, 0);
    put("0000644\0", 100);
    put("0000000\0", 108);
    put("0000000\0", 116);
    put("00000000000\0", 124);
    put("00000000000\0", 136);
    put("        ", 148);
    put(type, 156);
    put(link, 157);
    put("ustar\0" + "00", 257);
    put(`${header.reduce((sum, byte) => sum + byte, 0).toString(8).padStart(6, "0")}\0 `, 148);
  }
  return out;
}
const TAR = tarOf([
  { name: "a.txt", type: "0" },
  { name: "out", type: "2", link: "../outside" },
]);
const ESCAPE_ENTRIES = [
  { name: "a.txt", kind: "file" },
  { name: "out", kind: "symlink", linkTarget: "../outside" },
] as const;

/** One call of each procedure of `/archive`: the input, and the value of the function of the home. */
const CASES: Readonly<Record<string, readonly [input: unknown, value: unknown]>> = {
  crc32: [{ bytes: [...new TextEncoder().encode("123456789")] }, 0xcbf43926],
  findEscapes: [{ entries: ESCAPE_ENTRIES }, archive.findEscapes(ESCAPE_ENTRIES)],
  listTarEntries: [{ source: [[...TAR]] }, await archive.listTarEntries([TAR])],
  listZipEntries: [{ bytes }, archive.listZipEntries(ZIP)],
  readZipEntries: [{ bytes }, archive.readZipEntries(ZIP)],
  writeZipEntries: [
    {
      entries: [
        { name: "a/b.txt", bytes: [...TEXT], modified: TIME },
        { name: "c.bin", bytes: [0, 255], method: 0 },
      ],
    },
    ZIP,
  ],
};

describe("the entries of @mark1russell7/files that the root covers", () => {
  it("knows each entry of the home", () => {
    const home = createRequire(import.meta.url).resolve("@mark1russell7/files/package.json");
    const { exports } = JSON.parse(readFileSync(home, "utf8")) as { exports: object };
    const entries = Object.keys(exports).filter((entry) => entry !== "./package.json");
    expect(entries.sort()).toEqual([".", "./archive", "./path", ...DECIDED, ...Object.keys(IN_ROOT)].sort());
  });

  it("covers each function of the entries in the root with the root wrap", () => {
    const rootFunctions = new Map(functionsOf(root));
    const named = new Set([...filesManifest.procedures, ...filesManifest.exempt].map(({ name }) => name));
    for (const [entry, exports] of Object.entries(IN_ROOT)) {
      for (const [name, value] of functionsOf(exports)) {
        expect(rootFunctions.get(name), `${entry} ${name}`).toBe(value);
        expect(named.has(name), `${entry} ${name}`).toBe(true);
      }
    }
    const procedures = filesManifest.procedures.map(({ name }) => name);
    for (const [name] of functionsOf(urlPath)) expect(procedures).toContain(name);
  });
});

describe("the generated procedures files.archive.*", () => {
  it.each(Object.entries(CASES))("files.archive.%s gives the value of its function", async (name, [input, value]) => {
    expect(await call(name, input)).toEqual(asJson(value));
  });

  it("have a case for each procedure, and each procedure has no effect", () => {
    expect(filesArchiveManifest.procedures.map(({ name }) => name).sort()).toEqual(Object.keys(CASES).sort());
    for (const { effects } of filesArchiveManifest.procedures) expect(effects).toEqual({ reads: [], writes: [] });
  });

  it("have a procedure or a decision for each function of the entry", () => {
    const decided = Object.keys(unwrapped.homes["@mark1russell7/files/archive"]);
    expect(filesArchiveManifest.exempt.map(({ name }) => name)).toEqual(decided);
    const functions = functionsOf(archive).map(([name]) => name).filter((name) => !filesArchiveManifest.others.classes.includes(name));
    expect([...filesArchiveManifest.procedures.map(({ name }) => name), ...decided].sort()).toEqual(functions.sort());
  });

  it("read back the files that they write, with only calls", async () => {
    const file = fc.record({ name: fc.stringMatching(/^[a-z]{1,8}$/), bytes: fc.array(fc.nat(255), { maxLength: 40 }), method: fc.constantFrom(0, 8) });
    await fc.assert(
      fc.asyncProperty(fc.uniqueArray(file, { selector: ({ name }) => name, maxLength: 4 }), async (entries) => {
        const zip = await call<number[]>("writeZipEntries", { entries });
        const read = await call<{ ok: boolean; entries: { name: string; bytes: number[] }[] }>("readZipEntries", { bytes: zip });
        expect(read.ok).toBe(true);
        expect(read.entries.map(({ name, bytes: data }) => ({ name, bytes: data }))).toEqual(entries.map(({ name, bytes: data }) => ({ name, bytes: data })));
      }),
      { seed: seedOf("files: archive round trip"), numRuns: 100 },
    );
  });

  it("give the typed error of bytes that are no archive, and of an entry over its limit", async () => {
    expect(await call("readZipEntries", { bytes: [1, 2, 3] })).toMatchObject({ ok: false, error: { kind: "not-zip" } });
    expect(await call("readZipEntries", { bytes, limits: { entryBytes: 4 } })).toMatchObject({ ok: false, error: { kind: "limit", entry: "a/b.txt" } });
    await expect(call("crc32", { bytes: [256] })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});

describe("the kinds, the modes and the escapes of an archive", () => {
  it("come with each entry of a ZIP archive", async () => {
    const { entries } = await call<{ entries: { name: string; kind: string; mode: number | null }[] }>("listZipEntries", { bytes: [...ESCAPING] });
    expect(entries.map(({ name, kind, mode }) => [name, kind, mode === null ? null : mode & 0o777])).toEqual([
      ["bin/run", "file", 0o755],
      ["out", "symlink", 0o777],
      ["../up.txt", "file", null],
    ]);
  });

  it("come with each entry of a tar archive", async () => {
    const { entries } = await call<{ entries: { name: string; kind: string; mode: number }[] }>("listTarEntries", { source: [[...TAR]] });
    expect(entries.map(({ name, kind, mode }) => [name, kind, mode])).toEqual([
      ["a.txt", "file", 0o644],
      ["out", "symlink", 0o644],
    ]);
  });

  it("let a caller find each entry that leaves the folder, with only calls", async () => {
    const { entries } = await call<{ entries: unknown[] }>("readZipEntries", { bytes: [...ESCAPING] });
    const inputs = (entries as { name: string; kind: string; linkTarget: string | null }[]).map(({ name, kind, linkTarget }) => ({ name, kind, linkTarget }));
    const escapes = await call<{ entry: { name: string }; reason: string; message: string }[]>("findEscapes", { entries: inputs });
    expect(escapes.map(({ entry }) => entry.name)).toEqual(["out", "../up.txt"]);
    for (const { reason, message } of escapes) {
      expect(archive.ESCAPE_REASONS).toContain(reason);
      expect(message).not.toBe("");
    }
  });
});

/** The bytes of the text `secret-name` in the JSON of an input. */
const SECRET_BYTES = [...new TextEncoder().encode("secret-name")].join(",");

/** One call of each procedure of `/path`: the input, and the value of the function of the home. */
const PATH_CASES: Readonly<Record<string, readonly [input: unknown, value: unknown]>> = {
  isPrefixPath: [{ prefix: ["doc"], path: ["docs"] }, path.isPrefixPath(["doc"], ["docs"])],
  joinPaths: [{ paths: [["users"], ["0", "name"]] }, path.joinPaths(["users"], ["0", "name"])],
  parentPath: [{ path: [] }, path.parentPath([])],
  readPath: [{ document: { users: [{ name: "a" }] }, path: ["users", "0", "name"] }, "a"],
};

describe("the generated procedures files.path.*", () => {
  it.each(Object.entries(PATH_CASES))("files.path.%s gives the value of its function", async (name, [input, value]) => {
    expect(await callIn("path", name, input)).toEqual(asJson(value));
  });

  it("have a case for each procedure and a procedure for each function, with no effect", () => {
    expect(filesPathManifest.procedures.map(({ name }) => name).sort()).toEqual(Object.keys(PATH_CASES).sort());
    expect(functionsOf(path).map(([name]) => name).sort()).toEqual(Object.keys(PATH_CASES).sort());
    for (const { effects } of filesPathManifest.procedures) expect(effects).toEqual({ reads: [], writes: [] });
  });
});

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/files, the entry /archive",
    registry,
    capture: captureTelemetry(),
    cases: [
      { path: ["files", "archive", "writeZipEntries"], input: { entries: [{ name: "secret-name", bytes: [1] }] }, secret: "secret-name" },
      { path: ["files", "archive", "crc32"], input: { bytes: [7654321] }, error: "VALIDATION_ERROR", secret: "7654321" },
      { path: ["files", "archive", "listZipEntries"], input: { bytes: [...archive.writeZipEntries([{ name: "secret-name", bytes: TEXT }])] }, secret: SECRET_BYTES },
      { path: ["files", "archive", "listTarEntries"], input: { source: [[...tarOf([{ name: "secret-name", type: "0" }])]] }, secret: SECRET_BYTES },
      { path: ["files", "archive", "findEscapes"], input: { entries: [{ name: "../secret-name", kind: "file" }] }, secret: "secret-name" },
    ],
  },
);

/** Each text form of the entry `/path` by its name in an input, with a path, its text, and a text that is not in the form. */
const FORM_CASES = [
  { form: "json-pointer", home: path.JSON_POINTER, steps: ["a/b", ""], text: "/a~1b/", wrong: "a" },
  { form: "dot", home: path.DOT_PATH, steps: ["a.b", "0"], text: "a\\.b.0", wrong: "a..b" },
  { form: "url", home: path.URL_PATH, steps: ["docs", "a b"], text: "/docs/a%20b", wrong: "/docs/" },
  { form: "posix", home: path.POSIX_PATH, steps: ["src", "index.ts"], text: "src/index.ts", wrong: "/src" },
  { form: "absolute-posix", home: path.ABSOLUTE_POSIX_PATH, steps: ["etc", "hosts"], text: "/etc/hosts", wrong: "etc" },
] as const;

/** One call for the case of a form, with an empty step that only a JSON Pointer holds. */
const EMPTY_STEP = ["a", "", "b"];

describe("files.path.formatPath and files.path.parsePath", () => {
  it("have each text form of the entry", () => {
    const forms = Object.values(path).filter((value) => typeof value === "object" && "parse" in value);
    expect(new Set(FORM_CASES.map(({ home }) => home))).toEqual(new Set(forms));
  });

  it.each(FORM_CASES)("give and read the text of the form $form", async ({ form, steps, text, wrong, home }) => {
    expect(await callIn("path", "formatPath", { form, path: steps })).toBe(text);
    expect(await callIn("path", "parsePath", { form, text })).toEqual({ tag: "ok", value: steps });
    expect(home.parse(wrong).tag).toBe("err");
    expect(await callIn("path", "parsePath", { form, text: wrong })).toEqual(home.parse(wrong));
  });

  it.each(FORM_CASES)("give the values of the form $form for generated inputs", async ({ form, home }) => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.string({ maxLength: 6 }), { maxLength: 4 }), fc.string(), async (steps, text) => {
        expect(await callIn("path", "parsePath", { form, text })).toEqual(home.parse(text));
        if (!steps.every((step) => home.holds(step))) return;
        const written = await callIn<string>("path", "formatPath", { form, path: steps });
        expect(written).toBe(home.format(steps));
        expect(await callIn("path", "parsePath", { form, text: written })).toEqual({ tag: "ok", value: steps });
      }),
      { seed: seedOf(`files: the form ${form}`), numRuns: 100 },
    );
  });

  it.each(FORM_CASES.filter(({ form }) => form !== "json-pointer"))("refuse a step that the form $form does not hold, with its index", async ({ form }) => {
    await expect(callIn("path", "formatPath", { form, path: EMPTY_STEP })).rejects.toMatchObject({ code: "PATH_NOT_HELD", message: expect.stringContaining("at index 1") as string });
  });
});

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/files, the entry /path",
    registry,
    capture: captureTelemetry(),
    cases: [
      { path: ["files", "path", "joinPaths"], input: { paths: [["secret-name"], ["a"]] }, secret: "secret-name" },
      { path: ["files", "path", "parentPath"], input: { path: ["secret-name"] }, secret: "secret-name" },
      { path: ["files", "path", "isPrefixPath"], input: { prefix: ["secret-name"], path: [] }, secret: "secret-name" },
      { path: ["files", "path", "readPath"], input: { document: { a: "secret-name" }, path: ["a"] }, secret: "secret-name" },
      { path: ["files", "path", "readPath"], input: { document: {}, path: "secret-name" }, error: "VALIDATION_ERROR", secret: "secret-name" },
      ...FORM_CASES.flatMap(({ form, home }) => [
        { path: ["files", "path", "formatPath"], input: { form, path: ["secret-name"] }, secret: "secret-name" },
        { path: ["files", "path", "parsePath"], input: { form, text: home.format(["secret-name"]) }, secret: "secret-name" },
      ]),
      { path: ["files", "path", "formatPath"], input: { form: "posix", path: ["../secret-name"] }, error: "PATH_NOT_HELD", secret: "secret-name" },
      { path: ["files", "path", "parsePath"], input: { form: "posix", text: "/secret-name/.." }, secret: "secret-name" },
    ],
  },
);
