import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { CliToolError } from "@procedures/shell/cli";
import { fakeShell, type FakeShellInput, type FakeShellResult } from "@procedures/shell/testing";
import { DEFAULT_JOIN_TIMEOUT_MS, PDFUNITE, PdfToolMissingError, joinPdf, pdfJoinArgs } from "./join.js";
import { pdfJoinProcedure, pdfModule } from "./module.js";

const FAKE_PDF = "%PDF-1.7\n% a made-up document for the tests\n%%EOF\n";

/** A result of the fake shell that acts as pdfunite: it writes a PDF file to the last argument. */
function unite(input: FakeShellInput): FakeShellResult {
  writeFileSync(input.args.at(-1)!, FAKE_PDF);
  return {};
}

const MISSING: FakeShellResult = { error: "spawn pdfunite ENOENT", errorCode: "ENOENT" };

let folder: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "pdf-join-test-"));
});
afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

describe("pdfJoinArgs", () => {
  it("gives the input files in order, then the output file", () => {
    expect(pdfJoinArgs(["part-1.pdf", "part-2.pdf", "part-3.pdf"], "report.pdf")).toEqual(["part-1.pdf", "part-2.pdf", "part-3.pdf", "report.pdf"]);
    expect(pdfJoinArgs(["c.pdf", "a.pdf", "b.pdf"], "out.pdf")).toEqual(["c.pdf", "a.pdf", "b.pdf", "out.pdf"]);
    expect(pdfJoinArgs(["only.pdf"], "copy.pdf")).toEqual(["only.pdf", "copy.pdf"]);
  });

  it("refuses an empty list of input files", () => {
    expect(() => pdfJoinArgs([], "report.pdf")).toThrow(/1 or more input files/);
  });

  it("refuses an output file that is also an input file", () => {
    expect(() => pdfJoinArgs(["a.pdf", "b.pdf"], "b.pdf")).toThrow(/output file is also input file 2/);
    expect(() => pdfJoinArgs(["a.pdf", join(folder, "b.pdf")], join(folder, ".", "b.pdf"))).toThrow(/also input file 2/);
    expect(() => pdfJoinArgs([resolve("a.pdf")], "a.pdf")).toThrow(/also input file 1/);
  });

  it("refuses an empty path and a path that pdfunite reads as an option", () => {
    expect(() => pdfJoinArgs(["a.pdf", ""], "out.pdf")).toThrow(/input file 2 is an empty path/);
    expect(() => pdfJoinArgs(["a.pdf"], "")).toThrow(/output file is an empty path/);
    expect(() => pdfJoinArgs(["-v"], "out.pdf")).toThrow(/starts with "-"/);
    expect(() => pdfJoinArgs(["a.pdf"], "--help")).toThrow(/starts with "-"/);
    expect(pdfJoinArgs(["./-v"], "out.pdf")).toEqual(["./-v", "out.pdf"]);
  });
});

describe("joinPdf", () => {
  it("sends the argv of pdfunite to shell.run, and gives the path, the size and the number of inputs", async () => {
    const shell = fakeShell(unite);
    const output = join(folder, "report.pdf");
    const result = await joinPdf({ files: ["part-1.pdf", "part-2.pdf"], output }, { client: shell.client });
    expect(shell.calls).toHaveLength(1);
    expect(shell.calls[0]!.command).toBe(PDFUNITE);
    expect(shell.args()).toEqual(["part-1.pdf", "part-2.pdf", output]);
    expect(shell.calls[0]!.timeout).toBe(DEFAULT_JOIN_TIMEOUT_MS);
    expect(result).toEqual({ path: resolve(output), bytes: Buffer.byteLength(FAKE_PDF), files: 2 });
  });

  it("starts the program of the option tool, with the time limit of the option", async () => {
    const shell = fakeShell(unite);
    await joinPdf({ files: ["a.pdf"], output: join(folder, "b.pdf"), tool: "/opt/poppler/bin/pdfunite", timeout: 5000 }, { client: shell.client });
    expect(shell.calls[0]!.command).toBe("/opt/poppler/bin/pdfunite");
    expect(shell.calls[0]!.timeout).toBe(5000);
  });

  it("names the program and Poppler when the program is not found", async () => {
    const shell = fakeShell(MISSING);
    const error = await joinPdf({ files: ["a.pdf", "b.pdf"], output: join(folder, "c.pdf") }, { client: shell.client }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(PdfToolMissingError);
    const missing = error as PdfToolMissingError;
    expect(missing.code).toBe("PDF_TOOL_MISSING");
    expect(missing.tool).toBe("pdfunite");
    expect(missing.message).toMatch(/The program pdfunite is not on this host/);
    expect(missing.message).toMatch(/is in Poppler/);
    expect(missing.message).toMatch(/spawn pdfunite ENOENT/);
  });

  it("names the program of the option tool when it is not found", async () => {
    const shell = fakeShell({ error: "spawn /opt/x/pdfunite ENOENT", errorCode: "ENOENT" });
    await expect(joinPdf({ files: ["a.pdf"], output: join(folder, "c.pdf"), tool: "/opt/x/pdfunite" }, { client: shell.client })).rejects.toThrow(
      /The program \/opt\/x\/pdfunite is not on this host.*Poppler/,
    );
  });

  it("gives the standard error when pdfunite fails", async () => {
    const shell = fakeShell({ exitCode: 1, stderr: "Syntax Error: Could not find trailer dictionary\n" });
    const error = await joinPdf({ files: ["bad.pdf"], output: join(folder, "c.pdf") }, { client: shell.client }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(CliToolError);
    expect((error as CliToolError).message).toBe("pdfunite failed (exit code 1): Syntax Error: Could not find trailer dictionary");
    expect((error as CliToolError).exitCode).toBe(1);
  });

  it("throws for a pdfunite that something stopped, also with the exit code 0", async () => {
    const shell = fakeShell({ exitCode: 0, timedOut: true, timeLimitMs: 50, signal: "SIGTERM" });
    const error = await joinPdf({ files: ["a.pdf"], output: join(folder, "late.pdf") }, { client: shell.client }).catch((caught: unknown) => caught);
    expect(error).toMatchObject({ message: "pdfunite failed (the time limit of 50 ms stopped it):", exitCode: 1, end: { timedOut: true } });
  });

  it("gives the standard output when pdfunite fails with no standard error", async () => {
    const shell = fakeShell({ exitCode: 99, stdout: "pdfunite version 24.02.0\n" });
    await expect(joinPdf({ files: ["a.pdf"], output: join(folder, "c.pdf"), tool: "" }, { client: shell.client })).rejects.toThrow(
      "pdfunite failed (exit code 99): pdfunite version 24.02.0",
    );
  });

  it("refuses a run that makes no PDF file", async () => {
    const shell = fakeShell({});
    await expect(joinPdf({ files: ["a.pdf"], output: join(folder, "none.pdf") }, { client: shell.client })).rejects.toThrow(/made no PDF file/);
    const text = fakeShell((input) => {
      writeFileSync(input.args.at(-1)!, "not a PDF");
      return {};
    });
    await expect(joinPdf({ files: ["a.pdf"], output: join(folder, "text.pdf") }, { client: text.client })).rejects.toThrow(/made no PDF file/);
  });

  it("starts no program for an input that pdfJoinArgs refuses", async () => {
    const shell = fakeShell(unite);
    await expect(joinPdf({ files: [], output: join(folder, "c.pdf") }, { client: shell.client })).rejects.toThrow(/1 or more input files/);
    expect(shell.calls).toHaveLength(0);
  });
});

describe("pdf.join", () => {
  it("declares its effects, its nested call and the refusal under a root", () => {
    expect(pdfJoinProcedure.metadata?.effects).toEqual({ reads: ["fs", "process"], writes: ["fs", "process"], destructive: true });
    expect(pdfJoinProcedure.metadata?.calls).toEqual(["shell.run"]);
    expect((pdfJoinProcedure.metadata as { fsRoot?: { refuse?: string } } | undefined)?.fsRoot?.refuse).toMatch(/chooses the program/);
  });

  it("joins the files through the shell of the registry", async () => {
    const shell = fakeShell(unite);
    const registry = createRegistry(shell.module, pdfModule);
    const output = join(folder, "report.pdf");
    const result = await invokePath(["pdf", "join"], { files: ["part-1.pdf", "part-2.pdf", "part-3.pdf"], output }, { registry }).then((value) =>
      outputValue(value, ["pdf", "join"]),
    );
    expect(shell.args()).toEqual(["part-1.pdf", "part-2.pdf", "part-3.pdf", output]);
    expect(result).toEqual({ path: resolve(output), bytes: Buffer.byteLength(FAKE_PDF), files: 3 });
  });

  it("refuses an input without files", async () => {
    const shell = fakeShell(unite);
    const registry = createRegistry(shell.module, pdfModule);
    await expect(invokePath(["pdf", "join"], { files: [], output: join(folder, "c.pdf") }, { registry })).rejects.toThrow();
    expect(shell.calls).toHaveLength(0);
  });
});
