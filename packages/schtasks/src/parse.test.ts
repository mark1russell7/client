/**
 * The parser of `schtasks /Query /FO CSV`. The fixtures are the output of schtasks for one task.
 * The host name and the volume id are replaced. schtasks ends each line with CRLF. The fixtures in
 * git have LF, so each test reads the two forms. A seeded property holds that the parser gives
 * back each row of a generated output, with the header again before each folder.
 */

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { parseQueryCsv, QUERY_COLUMNS, QUERY_VERBOSE_COLUMNS, SchtasksOutputError, taskFolder, type TaskStatus } from "./parse.js";

const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`schtasks parse: ${name}`), numRuns: 100 });

/** The text of a fixture, with LF and with the CRLF of schtasks */
function fixture(name: string): [string, string] {
  const text = readFileSync(new URL(`../test/fixtures/${name}`, import.meta.url), "utf8");
  return [text, text.replaceAll("\n", "\r\n")];
}

/** The CSV of schtasks: each field in quotes, and CRLF at the end of each line */
function schtasksCsv(rows: readonly (readonly string[])[]): string {
  return rows.map((row) => `${row.map((field) => `"${field.replaceAll('"', '""')}"`).join(",")}\r\n`).join("");
}

/** The header of the verbose output, from the fixture */
const VERBOSE_HEADER: readonly string[] = fixture("query-verbose.csv")[0].split("\n")[0]!.slice(1, -1).split('","');

describe("the parser of a query", () => {
  it("reads the verbose output of one task", () => {
    for (const text of fixture("query-verbose.csv")) {
      const [task, ...rest] = parseQueryCsv(text);
      expect(rest).toEqual([]);
      expect(task).toMatchObject({
        name: "\\Microsoft\\Windows\\Defrag\\ScheduledDefrag",
        folder: "\\Microsoft\\Windows\\Defrag\\",
        status: "ready",
        statusText: "Ready",
        lastRunTime: "12/10/2026 3:17:18 PM",
        lastResult: 0,
        enabled: true,
        runAsUser: "SYSTEM",
      });
      expect(task?.nextRunTime).toBeUndefined();
      expect(task?.taskToRun).toMatch(/^%windir%\\system32\\defrag\.exe /);
      expect(Object.keys(task?.fields ?? {})).toHaveLength(QUERY_VERBOSE_COLUMNS.length);
      expect(task?.fields["Power Management"]).toBe("Stop On Battery Mode, No Start On Batteries");
    }
  });

  it("reads the brief output of one task", () => {
    for (const text of fixture("query-brief.csv")) {
      expect(parseQueryCsv(text)).toEqual([
        {
          name: "\\Microsoft\\Windows\\Defrag\\ScheduledDefrag",
          folder: "\\Microsoft\\Windows\\Defrag\\",
          status: "ready",
          statusText: "Ready",
          fields: { TaskName: "\\Microsoft\\Windows\\Defrag\\ScheduledDefrag", "Next Run Time": "N/A", Status: "Ready" },
        },
      ]);
    }
  });

  it("reads the columns by position, so a header in another language gives the same fields", () => {
    const text = '"Aufgabenname","Nächste Laufzeit","Status"\r\n"\\Sicherung","13.12.2026 03:00:00","Wird ausgeführt"\r\n';
    expect(parseQueryCsv(text)).toEqual([
      {
        name: "\\Sicherung",
        folder: "\\",
        status: "other",
        statusText: "Wird ausgeführt",
        nextRunTime: "13.12.2026 03:00:00",
        fields: { Aufgabenname: "\\Sicherung", "Nächste Laufzeit": "13.12.2026 03:00:00", Status: "Wird ausgeführt" },
      },
    ]);
  });

  it("reads a hexadecimal result, a disabled task, and a comment with a line break", () => {
    const fields = VERBOSE_HEADER.map(() => "N/A");
    fields[1] = "\\Tools\\Backup";
    fields[3] = "Disabled";
    fields[6] = "0x41303";
    fields[10] = "line one,\r\nline two";
    fields[11] = "Disabled";
    const text = schtasksCsv([VERBOSE_HEADER, fields]);
    const [task] = parseQueryCsv(text);
    expect(task).toMatchObject({ name: "\\Tools\\Backup", status: "disabled", lastResult: 0x41303, enabled: false });
    expect(task?.fields["Comment"]).toBe("line one,\r\nline two");
  });

  it("gives no rows for an output with no CSV row", () => {
    expect(parseQueryCsv("")).toEqual([]);
    expect(parseQueryCsv("INFO: There are no scheduled tasks presently available at your access level.\r\n")).toEqual([]);
  });

  it("throws SchtasksOutputError for a header of another column count", () => {
    expect(() => parseQueryCsv('"a","b"\r\n"1","2"\r\n')).toThrow(SchtasksOutputError);
  });

  it("gives the folder of a name", () => {
    expect(taskFolder("Backup")).toBe("\\");
    expect(taskFolder("\\Backup")).toBe("\\");
    expect(taskFolder("\\Tools\\Backup")).toBe("\\Tools\\");
  });
});

describe("the properties of the parser", () => {
  const word = fc.stringMatching(/^[A-Za-z0-9 ,"'.-]{1,10}$/);
  const status = fc.constantFrom<[string, TaskStatus]>(["Ready", "ready"], ["Running", "running"], ["Disabled", "disabled"], ["Queued", "queued"], ["Could not start", "other"]);
  const task = fc.record({ folder: fc.array(fc.stringMatching(/^[A-Za-z0-9 ]{1,8}$/), { maxLength: 3 }), name: fc.stringMatching(/^[A-Za-z0-9 ]{1,8}$/), status, next: word });

  it("gives back each row of a brief output, with the header again before each folder", () => {
    fc.assert(
      fc.property(fc.array(fc.array(task, { minLength: 1, maxLength: 3 }), { minLength: 1, maxLength: 4 }), (folders) => {
        const header = ["TaskName", "Next Run Time", "Status"];
        const rows: string[][] = [];
        const expected: { name: string; status: TaskStatus; statusText: string; nextRunTime: string }[] = [];
        for (const tasks of folders) {
          rows.push(header);
          for (const { folder, name, status: [text, typed], next } of tasks) {
            const full = `\\${[...folder, name].join("\\")}`;
            rows.push([full, next, text]);
            expected.push({ name: full, status: typed, statusText: text, nextRunTime: next });
          }
        }
        const parsed = parseQueryCsv(schtasksCsv(rows));
        expect(parsed.map(({ name, status: typed, statusText, nextRunTime }) => ({ name, status: typed, statusText, nextRunTime }))).toEqual(expected);
        expect(parsed.every((row) => row.name.startsWith(row.folder))).toBe(true);
        expect(QUERY_COLUMNS).toHaveLength(header.length);
      }),
      params("rows back")
    );
  });
});
