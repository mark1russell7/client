/**
 * The parsers of the output of PowerShell, with real output of the wrapper on Windows PowerShell
 * 5.1 (`test/fixtures/runs.json`). Seeded properties hold that the parser finds the document after
 * each console text. They also hold that no value of a script can look like a second document.
 */

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { clixmlText, parseProcessRows, parseVersion, PowershellOutputError, PowershellScriptError, readRun, type PowershellRunOutput } from "./parse.js";

/** The parameters of each property: a seed from the name of the test, and 100 runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`powershell parse: ${name}`), numRuns: 100 });

const RUNS = JSON.parse(readFileSync(new URL("../test/fixtures/runs.json", import.meta.url), "utf8")) as Record<string, PowershellRunOutput & { script: string }>;
const fixture = (name: string): PowershellRunOutput => {
  const run = RUNS[name];
  if (run === undefined) throw new Error(`no fixture ${name}`);
  return run;
};

/** This function gives the error of a run that must fail. */
function failureOf(output: PowershellRunOutput): unknown {
  try {
    readRun(output);
  } catch (error) {
    return error;
  }
  throw new Error("the run did not fail");
}

describe("the result of a run", () => {
  it("gives the objects of the pipeline as JSON values", () => {
    expect(readRun(fixture("values"))).toEqual({ values: [1, "a", { x: 1 }, null], messages: [] });
    expect(readRun(fixture("params"))).toEqual({ values: [42, 3, "a 'b' \"c\" $x `n"], messages: [] });
    expect(readRun(fixture("unicode"))).toEqual({ values: ["\u00e9\u65e5\u672c"], messages: [] });
    expect(readRun(fixture("processesNone"))).toEqual({ values: [], messages: [] });
  });

  it("gives a date of Windows PowerShell as its JSON text", () => {
    expect(readRun(fixture("date")).values).toEqual(["/Date(1797033600000)/"]);
  });

  it("gives the messages of the warning, information and verbose streams in order", () => {
    expect(readRun(fixture("messages"))).toEqual({
      values: [5],
      messages: [
        { stream: "warning", text: "w1" },
        { stream: "information", text: "h1" },
        { stream: "verbose", text: "v1" },
        { stream: "information", text: "i1" },
      ],
    });
  });

  it("gives the text of the console and of the standard error as messages", () => {
    expect(readRun(fixture("console"))).toEqual({ values: [7], messages: [{ stream: "console", text: "raw line" }] });
    expect(readRun(fixture("stderr"))).toEqual({ values: [7], messages: [{ stream: "stderr", text: "raw error" }] });
  });

  it("finds the document after console text on the same line, and after a byte order mark", () => {
    expect(readRun({ exitCode: 0, stdout: 'no line end{"ok":true,"values":[1],"messages":[]}\n', stderr: "" })).toEqual({ values: [1], messages: [{ stream: "console", text: "no line end" }] });
    expect(readRun({ exitCode: 0, stdout: '\uFEFF{"ok":true,"values":[2],"messages":[]}', stderr: "" }).values).toEqual([2]);
    expect(readRun({ exitCode: 0, stdout: '{"ok":{"ok":true,"values":[3],"messages":[]}\r\n\r\n', stderr: "" })).toEqual({ values: [3], messages: [{ stream: "console", text: '{"ok":' }] });
  });
});

describe("the errors of a run", () => {
  it("give a syntax error the phase parse, with its line and column", () => {
    const error = failureOf(fixture("parseError"));
    expect(error).toBeInstanceOf(PowershellScriptError);
    expect(error).toMatchObject({
      code: "POWERSHELL_SCRIPT",
      exitCode: 1,
      record: { phase: "parse", message: "An expression was expected after '('.", errorId: "ExpectedExpression", type: "System.Management.Automation.ParseException", line: 2, column: 6 },
    });
    expect((error as Error).message).toBe("The PowerShell script failed (parse, line 2, column 6): An expression was expected after '('.");
  });

  it("give a thrown error and a cmdlet error the phase run, with the error id and the category", () => {
    expect(failureOf(fixture("throw"))).toMatchObject({ record: { phase: "run", message: "boom", category: "OperationStopped", line: 2, column: 1 } });
    expect(failureOf(fixture("cmdletError"))).toMatchObject({
      record: { phase: "run", message: "Cannot find path 'C:\\no\\such\\path' because it does not exist.", errorId: "PathNotFound,Microsoft.PowerShell.Commands.GetItemCommand", category: "ObjectNotFound" },
    });
  });

  it("keep the messages before the error", () => {
    expect(failureOf(fixture("errorAfterMessages"))).toMatchObject({
      record: { phase: "run", errorId: "InvalidOperation,Microsoft.PowerShell.Commands.WriteDebugCommand", line: 1, column: 38 },
      messages: [
        { stream: "warning", text: "w1" },
        { stream: "information", text: "h1" },
        { stream: "debug", text: "d1" },
      ],
    });
  });

  it("give a run with no document the phase exit: the script called exit, or PowerShell failed before the wrapper", () => {
    const exit = failureOf(fixture("exit"));
    expect(exit).toMatchObject({ code: "POWERSHELL_SCRIPT", exitCode: 3, record: { phase: "exit" } });
    expect((exit as Error).message).toMatch(/exit code 3 before the result.*use return$/);
    const outside = failureOf(fixture("outside"));
    expect(outside).toMatchObject({ exitCode: 1, record: { phase: "exit" }, messages: [{ stream: "stderr" }] });
    expect((outside as Error).message).toMatch(/use return: outside$/);
  });

  it("give a broken document an output error", () => {
    const error = failureOf({ exitCode: 0, stdout: '{"ok":true,"values":[1', stderr: "" });
    expect(error).toBeInstanceOf(PowershellOutputError);
    expect(error).toMatchObject({ code: "POWERSHELL_OUTPUT" });
    expect(failureOf({ exitCode: 0, stdout: '{"ok":true,"values":{},"messages":[]}', stderr: "" })).toBeInstanceOf(PowershellOutputError);
    expect(failureOf({ exitCode: 0, stdout: '{"ok":true,"values":[],"messages":[{"stream":"other","text":"x"}]}', stderr: "" })).toBeInstanceOf(PowershellOutputError);
  });
});

describe("the CLIXML of the standard error", () => {
  it("gives the text of the error elements, with the escapes decoded", () => {
    expect(clixmlText(fixture("outside").stderr)).toBe(
      "outside\r\nAt line:1 char:1\r\n+ throw 'outside'\r\n+ ~~~~~~~~~~~~~~~\r\n    + CategoryInfo          : OperationStopped: (outside:String) [], RuntimeException\r\n    + FullyQualifiedErrorId : outside\r\n \r\n"
    );
    expect(clixmlText('#< CLIXML\r\n<Objs><S S="Error">a &lt;b&gt; &amp; &quot;c&quot; &apos;d&apos; &#x41;&#66;_x0009_e</S></Objs>')).toBe("a <b> & \"c\" 'd' AB\te");
  });

  it("decodes each layer one time: a decoded & or _ does not start a second decode", () => {
    expect(clixmlText('#< CLIXML\r\n<Objs><S S="Error">&amp;lt; &amp;#x41; _x005F_x0041_ &#xFFFFFF;</S></Objs>')).toBe("&lt; &#x41; _x0041_ &#xFFFFFF;");
  });

  it("gives the same text as a scan with a regular expression, for elements with and without an end tag", () => {
    const element = fc.constantFrom('<S S="Error">', "</S>", "a", "&amp;", "<S>", "\r\n");
    fc.assert(
      fc.property(fc.array(element, { maxLength: 30 }), (pieces) => {
        const stderr = `#< CLIXML\r\n${pieces.join("")}`;
        const expected = [...stderr.matchAll(/<S S="Error">([\s\S]*?)<\/S>/g)].map((match) => clixmlText(`#< CLIXML<S S="Error">${match[1] ?? ""}</S>`)).join("");
        expect(clixmlText(stderr)).toBe(expected);
      }),
      params("clixml scan")
    );
  });

  it("reads a long text of open elements with no end tag in linear time", () => {
    // A scan with a lazy regular expression takes quadratic time on this text: 47 ms for 5000
    // elements on a laptop, so about 19 s for 100000. The linear scan takes some milliseconds,
    // so the limit of 1 s has a large margin.
    const stderr = `#< CLIXML\r\n${'<S S="Error">a'.repeat(100_000)}`;
    const began = performance.now();
    expect(clixmlText(stderr)).toBe("");
    expect(clixmlText(`${stderr}</S>`)).toBe(`a${'<S S="Error">a'.repeat(99_999)}`);
    expect(performance.now() - began).toBeLessThan(1000);
  });

  it("keeps a text with no CLIXML as it is", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 100 }).filter((text) => !text.includes("#< CLIXML")), (text) => {
        expect(clixmlText(text)).toBe(text);
      }),
      params("plain text")
    );
  });
});

describe("the properties of the result document", () => {
  const document = (values: unknown[]): string => JSON.stringify({ ok: true, values, messages: [] });

  it("gives the values back after each console text before the document", () => {
    fc.assert(
      fc.property(fc.array(fc.jsonValue({ maxDepth: 3 }), { maxLength: 5 }), fc.array(fc.string({ maxLength: 30 }).filter((line) => !/[\r\n]/.test(line)), { maxLength: 3 }), (values, lines) => {
        const output = { exitCode: 0, stdout: [...lines, document(values)].join("\r\n") + "\r\n", stderr: "" };
        const result = readRun(output);
        expect(result.values).toEqual(JSON.parse(document(values)).values);
        expect(result.messages.map((message) => message.text)).toEqual(lines.filter((line) => line.trim() !== ""));
      }),
      params("console text")
    );
  });

  it("does not take a value of the script for the document: a string value cannot hold the start of a document", () => {
    fc.assert(
      fc.property(fc.array(fc.jsonValue({ maxDepth: 2 }), { maxLength: 3 }), (inner) => {
        const fake = document(inner);
        const output = { exitCode: 0, stdout: document([fake, { ok: false, values: inner }]) + "\n", stderr: "" };
        expect(readRun(output).values).toEqual([fake, JSON.parse(JSON.stringify({ ok: false, values: inner }))]);
      }),
      params("no second document")
    );
  });
});

describe("the process rows", () => {
  it("give each process with its fields, and leave out a path and a command line that Windows hides", () => {
    const rows = parseProcessRows(readRun(fixture("processes")).values);
    expect(rows).toEqual([
      { pid: 0, ppid: 0, name: "System Idle Process", startTime: 1797033600500, workingSet: 8192 },
      { pid: 4, ppid: 0, name: "System", startTime: 1797033600500, workingSet: 3248128 },
      // test-ports: the command line of a recorded process, and no server binds it
      { pid: 7752, ppid: 3820, name: "node.exe", path: "C:\\Program Files\\nodejs\\node.exe", commandLine: '"C:\\Program Files\\nodejs\\node.exe" server.js --port 8080', startTime: 1797079533902, workingSet: 74600448 },
    ]);
    expect(parseProcessRows([])).toEqual([]);
  });

  it("refuse a row of a wrong shape", () => {
    expect(() => parseProcessRows([{ pid: "1", ppid: 0, name: "x", workingSet: 0 }])).toThrow(/row 0 has no number pid/);
    expect(() => parseProcessRows([{ pid: 1, ppid: 0, workingSet: 0 }])).toThrow(PowershellOutputError);
    expect(() => parseProcessRows(["text"])).toThrow(/row 0 is not a process/);
  });
});

describe("the version", () => {
  it("gives the version and the edition of Windows PowerShell, with no OS and platform", () => {
    expect(parseVersion(readRun(fixture("versionDesktop")).values)).toEqual({ version: "5.1.26100.9818", edition: "desktop" });
  });

  it("gives the OS and the platform of PowerShell 7", () => {
    // The fields of $PSVersionTable of PowerShell 7 on Linux
    expect(parseVersion([{ version: "7.5.4", edition: "Core", os: "Ubuntu 24.04.3 LTS", platform: "Unix" }])).toEqual({ version: "7.5.4", edition: "core", os: "Ubuntu 24.04.3 LTS", platform: "Unix" });
  });

  it("refuses an output with no version", () => {
    for (const values of [[], [{}], [{ version: "x" }], [{ version: "7.5.4" }, { version: "5.1" }]]) expect(() => parseVersion(values)).toThrow(PowershellOutputError);
  });
});
