/** The kind of the fault of a read of GitHub (`read-fault.ts`). */

import { describe, expect, it } from "vitest";
import { answerFault, commandFault, READ_FAULT_KINDS, ReadFaultError, type ReadFaultKind } from "./read-fault.js";

describe("the kind of a read fault", () => {
  it("tells the five kinds from the result of a command, and gives null for a pass", () => {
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
    expect(commandFault({ code: null, stdout: "", stderr: "" })).toEqual({ kind: "timeout", text: "the command ended with no exit code" });
    expect(commandFault({ code: 4, stdout: "", stderr: "" })).toEqual({ kind: "failed", text: "exit 4" });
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
