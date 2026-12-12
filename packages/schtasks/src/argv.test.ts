/**
 * The argument lists of the schtasks commands and the rules of their values. Seeded properties
 * hold three rules. A valid name is one item of the list. The rules refuse each value that
 * schtasks can read as a switch. The bytes of a task file give the XML text back.
 */

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import {
  changeArgs,
  createArgs,
  deleteArgs,
  encodeTaskXml,
  endArgs,
  queryArgs,
  runArgs,
  SCHTASKS_OPERATIONS,
  schtasksOperation,
  TASK_FILE,
  TASK_FOLDER,
  TASK_NAME,
} from "./argv.js";

/** The parameters of each property: a seed from the name of the test, and 100 runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`schtasks argv: ${name}`), numRuns: 100 });

/** One part of a task name: characters that Task Scheduler accepts */
const part = fc.stringMatching(/^[A-Za-z0-9 ._()[\]{}'@#$%&+=,;-]{1,12}$/);

/** A valid task name: parts with `\` between them, with or without a first `\`, and not first `-` */
const taskName = fc
  .tuple(fc.boolean(), fc.array(part, { minLength: 1, maxLength: 4 }))
  .map(([rooted, parts]) => `${rooted ? "\\" : ""}${parts.join("\\")}`)
  .filter((name) => !name.startsWith("-"));

describe("the argument lists", () => {
  it("give each command with the name as one item", () => {
    expect(createArgs({ name: "\\Tools\\Backup", xmlFile: "C:\\tasks\\backup.xml", replace: true })).toEqual(["/Create", "/TN", "\\Tools\\Backup", "/XML", "C:\\tasks\\backup.xml", "/F"]);
    expect(createArgs({ name: "Backup", xmlFile: "C:\\tasks\\backup.xml", replace: false })).toEqual(["/Create", "/TN", "Backup", "/XML", "C:\\tasks\\backup.xml"]);
    expect(runArgs("Backup")).toEqual(["/Run", "/TN", "Backup"]);
    expect(endArgs("Backup")).toEqual(["/End", "/TN", "Backup"]);
    expect(deleteArgs("Backup")).toEqual(["/Delete", "/TN", "Backup", "/F"]);
    expect(changeArgs("Backup", true)).toEqual(["/Change", "/TN", "Backup", "/ENABLE"]);
    expect(changeArgs("Backup", false)).toEqual(["/Change", "/TN", "Backup", "/DISABLE"]);
    expect(queryArgs({ verbose: false })).toEqual(["/Query", "/FO", "CSV"]);
    expect(queryArgs({ name: "\\Tools\\", verbose: true })).toEqual(["/Query", "/TN", "\\Tools\\", "/FO", "CSV", "/V"]);
  });

  it("give the operation of each command, and no operation for another list", () => {
    const lists = [createArgs({ name: "a", xmlFile: "C:\\a.xml", replace: true }), runArgs("a"), endArgs("a"), deleteArgs("a"), changeArgs("a", true), queryArgs({ verbose: true })];
    expect(lists.map(schtasksOperation)).toEqual([...SCHTASKS_OPERATIONS]);
    expect(schtasksOperation(["/query"])).toBe("query");
    expect(schtasksOperation(["/TN", "/Query"])).toBeUndefined();
    expect(schtasksOperation([])).toBeUndefined();
  });

  it("keep a valid name as one item of each list", () => {
    fc.assert(
      fc.property(taskName, fc.boolean(), (name, enabled) => {
        expect(TASK_NAME.test(name)).toBe(true);
        for (const args of [runArgs(name), endArgs(name), deleteArgs(name), changeArgs(name, enabled)]) {
          expect(args[2]).toBe(name);
          expect(args.filter((arg) => arg === name)).toHaveLength(1);
        }
      }),
      params("one item")
    );
  });
});

describe("the rules of the values", () => {
  it("refuse a name that schtasks can read as a switch, or with a character that Task Scheduler refuses", () => {
    for (const name of ["", "-x", "/F", "a/b", "a:b", "a*b", "a?b", 'a"b', "a<b", "a>b", "a|b", "a\nb", "a\\", "\\", "a\\\\b"]) {
      expect(TASK_NAME.test(name), JSON.stringify(name)).toBe(false);
    }
    for (const name of ["Backup", "\\Backup", "\\Tools\\Backup", "My task (1)", "\\-x"]) {
      expect(TASK_NAME.test(name), name).toBe(true);
    }
  });

  it("refuse each name with a forbidden character in it", () => {
    fc.assert(
      fc.property(taskName, fc.constantFrom("/", ":", "*", "?", '"', "<", ">", "|", "\u0000", "\u001f"), fc.nat(), (name, bad, at) => {
        const index = at % (name.length + 1);
        expect(TASK_NAME.test(`${name.slice(0, index)}${bad}${name.slice(index)}`)).toBe(false);
      }),
      params("forbidden character")
    );
  });

  it("accept a folder only with a first and a last backslash", () => {
    for (const folder of ["\\", "\\Tools\\", "\\Microsoft\\Windows\\Defrag\\"]) expect(TASK_FOLDER.test(folder), folder).toBe(true);
    for (const folder of ["", "Tools\\", "\\Tools", "/", "\\a/b\\"]) expect(TASK_FOLDER.test(folder), folder).toBe(false);
  });

  it("accept only an absolute Windows path as a task file", () => {
    for (const file of ["C:\\tasks\\backup.xml", "d:/tasks/backup.xml", "\\\\server\\share\\backup.xml"]) expect(TASK_FILE.test(file), file).toBe(true);
    for (const file of ["", "backup.xml", "/tmp/backup.xml", "-x.xml", "tasks\\backup.xml", 'C:\\a"b.xml', "C:\\a\nb.xml"]) {
      expect(TASK_FILE.test(file), JSON.stringify(file)).toBe(false);
    }
  });
});

describe("the bytes of a task file", () => {
  it("are UTF-16 LE with one byte order mark", () => {
    expect([...encodeTaskXml("<a/>")]).toEqual([0xff, 0xfe, 0x3c, 0x00, 0x61, 0x00, 0x2f, 0x00, 0x3e, 0x00]);
    expect([...encodeTaskXml("\uFEFF<a/>")]).toEqual([...encodeTaskXml("<a/>")]);
  });

  it("give the text back", () => {
    fc.assert(
      fc.property(fc.string({ unit: "binary", maxLength: 200 }), (xml) => {
        const bytes = encodeTaskXml(xml);
        expect([bytes[0], bytes[1]]).toEqual([0xff, 0xfe]);
        const text = new TextDecoder("utf-16le", { ignoreBOM: true }).decode(bytes);
        expect(text).toBe(xml.startsWith("\uFEFF") ? xml : `\uFEFF${xml}`);
      }),
      params("round trip")
    );
  });
});
