/** The kind of the fault of a read of GitHub (`read-fault.ts`). */

import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { ghModule } from "./module.js";
import { answerFault, commandFault, READ_FAULT_KINDS, ReadFaultError, type ReadFaultKind } from "./read-fault.js";

describe("the kind of a read fault", () => {
  it("tells the kinds from the result of a command, and gives null for a pass", () => {
    expect(commandFault({ code: 0, stdout: "[]", stderr: "" })).toBeNull();
    const kind = (stderr: string, code: number | null = 1): ReadFaultKind | undefined => commandFault({ code, stdout: "", stderr })?.kind;
    expect(kind("timeout after 60 s", null)).toBe("timeout");
    expect(kind("gh: API rate limit exceeded (HTTP 403)")).toBe("rate-limit");
    expect(kind("gh: HTTP 429: too many requests")).toBe("rate-limit");
    expect(kind("gh: Bad Gateway (HTTP 502)")).toBe("server-error");
    expect(kind("gh: Resource not accessible (HTTP 403)")).toBe("client-error");
    expect(kind("gh: boom")).toBe("failed");
  });

  it("gives the last line of the output as the cause, cut to 200 characters", () => {
    expect(commandFault({ code: null, stdout: "", stderr: "" })).toEqual({ kind: "timeout", text: "the command ended with no exit code", away: true });
    expect(commandFault({ code: 4, stdout: "", stderr: "" })).toEqual({ kind: "failed", text: "exit 4", away: false });
    expect(commandFault({ code: 1, stdout: "", stderr: "first\ngh: boom\n" })?.text).toBe("gh: boom");
    const long = commandFault({ code: 1, stdout: "", stderr: "x".repeat(300) })?.text;
    expect(long).toBe(`${"x".repeat(197)}...`);
    // The HTTP status of an answer also comes on the standard output of gh api
    expect(commandFault({ code: 1, stdout: "HTTP 503", stderr: "" })?.kind).toBe("server-error");
  });

  it("gives a cut answer for a parse that failed, and carries a fault through a throw", () => {
    let thrown: unknown;
    try {
      JSON.parse('[{"number": 1');
    } catch (error) {
      thrown = error;
    }
    const fault = answerFault(thrown);
    expect(fault).toEqual({ kind: "cut-answer", text: (thrown as Error).message });
    expect(answerFault("y".repeat(300)).text).toHaveLength(200);
    expect(new ReadFaultError(fault)).toMatchObject({ name: "ReadFaultError", message: fault.text, fault });
    expect(new ReadFaultError(fault, "the list did not read").message).toBe("the list did not read");
    expect(READ_FAULT_KINDS).toContain(fault.kind);
  });
});

describe("a GitHub that is away", () => {
  const faultOf = (stderr: string, code: number | null = 1) => commandFault({ code, stdout: "", stderr });

  it.each([
    ["error connecting to api.github.com\ncheck your internet connection or https://githubstatus.com", "no-link"],
    ["gh api repos/a/b/actions/runs: fetch failed: TypeError", "no-link"],
    ["fatal: unable to access 'https://github.com/a/b/': Could not resolve host: github.com", "no-link"],
    ["Post \"https://api.github.com/graphql\": dial tcp 140.82.121.6:443: i/o timeout", "no-link"],
    ["fatal: unable to access 'https://github.com/a/b/': The requested URL returned error: 502", "server-error"],
    ["error: RPC failed; HTTP 503 curl 22 The requested URL returned error: 503", "server-error"],
    ["fatal: unable to access 'https://github.com/a/b/': The requested URL returned error: 429", "rate-limit"],
    ["gh: HTTP 403: You have exceeded a secondary rate limit", "rate-limit"],
    ["unexpected end of JSON input", "cut-answer"],
    ["Get \"https://api.github.com/x\": unexpected EOF", "cut-answer"],
  ] as const)("gives a fault that is away: %s", (stderr, kind) => {
    expect(faultOf(stderr)).toMatchObject({ kind, away: true });
  });

  it.each([
    ["gh: Not Found (HTTP 404)", "client-error"],
    ["fatal: unable to access 'https://github.com/a/b/': The requested URL returned error: 403", "client-error"],
    ["unknown flag: --jsn", "failed"],
  ] as const)("does not give away for a fault of the reader: %s", (stderr, kind) => {
    expect(faultOf(stderr)).toMatchObject({ kind, away: false });
  });

  it("does not give away for a program that did not start, and gives it for a time limit", () => {
    for (const stderr of ["spawn gh ENOENT", "spawn EAGAIN", "EACCES: permission denied", "The working folder does not exist, or it is no folder"]) expect(faultOf(stderr, null), stderr).toMatchObject({ kind: "timeout", away: false });
    expect(faultOf("timeout after 60 s", null)).toMatchObject({ kind: "timeout", away: true });
  });

  it("makes the error of a failed command from its error output only", () => {
    const titles = { code: 1, stdout: "42 the page gives HTTP 502", stderr: "unknown flag: --jsn" };
    expect(ReadFaultError.of("gh pr list failed", titles)).toMatchObject({ name: "ReadFaultError", message: "gh pr list failed", fault: { kind: "failed", away: false } });
    expect(ReadFaultError.of("gh pr list failed", { code: 1, stderr: "gh: HTTP 504" }).fault).toEqual({ kind: "server-error", text: "gh: HTTP 504", away: true });
    expect(ReadFaultError.of("the list has no array", { code: 0, stderr: "" }).fault).toEqual({ kind: "failed", text: "the list has no array", away: false });
  });

  it("is a procedure with no effect", async () => {
    const registry = createRegistry(ghModule);
    const call = async (input: object) => outputValue(await invokePath(["gh", "fault", "kind"], input, { registry }), ["gh", "fault", "kind"]);
    expect(await call({ code: 1, stderr: "error connecting to api.github.com" })).toEqual({ fault: { kind: "no-link", text: "error connecting to api.github.com", away: true } });
    expect(await call({ code: 0 })).toEqual({});
    expect(await call({ code: null })).toEqual({ fault: { kind: "timeout", text: "the command ended with no exit code", away: true } });
  });
});
