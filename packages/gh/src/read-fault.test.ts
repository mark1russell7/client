/** The kind of the fault of a read of GitHub (`read-fault.ts`). */

import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { ghModule } from "./module.js";
import { canPass } from "./retry.js";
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
    expect(commandFault({ code: 1, stdout: "HTTP 503", stderr: " \n" })).toEqual({ kind: "server-error", text: "HTTP 503", away: true });
  });

  it("reads only the error output when it has text, so no title or body gives the kind or the cause", () => {
    const stderr = "unknown flag: --jsn";
    for (const stdout of ["42 fix the rate limit page", "43 the page gives HTTP 502", '[{"title":"connection reset by peer"}]', "HTTP 404"]) {
      expect(commandFault({ code: 1, stdout, stderr }), stdout).toEqual({ kind: "failed", text: stderr, away: false });
      expect(commandFault({ code: null, stdout, stderr: "timeout after 60 s" }), stdout).toEqual({ kind: "timeout", text: "timeout after 60 s", away: true });
    }
    const body = JSON.stringify({ message: "Bad credentials" });
    expect(commandFault({ code: 1, stdout: body, stderr: "gh: Bad Gateway (HTTP 502)\n" })).toEqual({ kind: "server-error", text: "gh: Bad Gateway (HTTP 502)", away: true });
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
    // The link ends: the texts of Go in gh
    ['Get "https://api.github.com/x": read tcp 10.0.0.2:51234->140.82.121.6:443: read: connection reset by peer', "no-link"],
    ['Post "https://api.github.com/graphql": write tcp 10.0.0.2:51234->140.82.121.6:443: write: broken pipe', "no-link"],
    ['Post "https://api.github.com/graphql": EOF', "no-link"],
    ['Get "https://api.github.com/x": EOF\nthe list did not read', "no-link"],
    ['Get "https://api.github.com/x": http: server closed idle connection', "no-link"],
    ['Get "https://api.github.com/x": http2: client connection lost', "no-link"],
    ['Get "https://api.github.com/x": http2: client connection force closed via ClientConn.Close', "no-link"],
    ["http2: server sent GOAWAY and closed the connection; LastStreamID=1, ErrCode=NO_ERROR", "no-link"],
    ["stream error: stream ID 7; INTERNAL_ERROR; received from peer", "no-link"],
    // The link ends: the texts of git
    ["fatal: unable to access 'https://github.com/a/b/': Recv failure: Connection reset by peer", "no-link"],
    ["fatal: unable to access 'https://github.com/a/b/': Recv failure: Connection was reset", "no-link"],
    ["fatal: unable to access 'https://github.com/a/b/': Empty reply from server", "no-link"],
    ["fatal: unable to access 'https://github.com/a/b/': GnuTLS recv error (-110): The TLS connection was non-properly terminated.", "no-link"],
    ["fatal: unable to access 'https://github.com/a/b/': OpenSSL SSL_connect: SSL_ERROR_SYSCALL in connection to github.com:443", "no-link"],
    ["fatal: unable to access 'https://github.com/a/b/': Could not connect to server: Connection refused", "no-link"],
    ["fatal: unable to access 'https://github.com/a/b/': Couldn't connect to server", "no-link"],
    ["error: RPC failed; curl 92 HTTP/2 stream 5 was not closed cleanly: CANCEL (err 8)\nfatal: early EOF", "no-link"],
    ["fatal: the remote end hung up unexpectedly", "no-link"],
    ["kex_exchange_identification: Connection closed by remote host", "no-link"],
    ["ssh: connect to host github.com port 22: Connection timed out\nfatal: Could not read from remote repository.", "no-link"],
    ["ssh: Could not resolve hostname github.com: Temporary failure in name resolution", "no-link"],
    ["connect: no route to host", "no-link"],
    ["connect: network is down", "no-link"],
    // A time limit of the program itself
    ['Get "https://api.github.com/x": net/http: TLS handshake timeout', "timeout"],
    ['Get "https://api.github.com/x": net/http: timeout awaiting response headers', "timeout"],
    ['Get "https://api.github.com/x": context deadline exceeded (Client.Timeout exceeded while awaiting headers)', "timeout"],
    ['Get "https://api.github.com/x": context deadline exceeded', "timeout"],
    ["net/http: request canceled (Client.Timeout exceeded while reading body)", "timeout"],
    ['Get "https://api.github.com/x": read tcp 10.0.0.2:51234->140.82.121.6:443: i/o timeout', "timeout"],
    ["fatal: unable to access 'https://github.com/a/b/': Operation timed out after 30001 milliseconds with 0 bytes received", "timeout"],
    ["fatal: unable to access 'https://github.com/a/b/': Connection timed out after 300001 milliseconds", "timeout"],
    ["fatal: unable to access 'https://github.com/a/b/': Resolving timed out after 10000 milliseconds", "timeout"],
    ["fatal: unable to access 'https://github.com/a/b/': Operation too slow. Less than 1000 bytes/sec transferred the last 30 seconds", "timeout"],
    ["fatal: unable to access 'https://github.com/a/b/': SSL connection timeout", "timeout"],
    ["fatal: early EOF\nfatal: fetch-pack: invalid index-pack output", "cut-answer"],
  ] as const)("gives a fault that is away: %s", (stderr, kind) => {
    const fault = faultOf(stderr);
    expect(fault).toMatchObject({ kind, away: true });
    // A rate limit waits longer than a retry. Each other fault of the link gets a new try
    expect(canPass(fault!)).toBe(kind !== "rate-limit");
  });

  it.each([
    ["gh: Not Found (HTTP 404)", "client-error"],
    ["fatal: unable to access 'https://github.com/a/b/': The requested URL returned error: 403", "client-error"],
    ["unknown flag: --jsn", "failed"],
    // The pipe to a program of this computer, a certificate, and words that only hold the letters of a fault
    ["write |1: broken pipe", "failed"],
    ["x509: certificate signed by unknown authority", "failed"],
    ["the input has no EOF mark", "failed"],
    ["error: RPC failed; HTTP 413 curl 22 The requested URL returned error: 413\nfatal: the remote end hung up unexpectedly", "client-error"],
  ] as const)("does not give away for a fault of the reader: %s", (stderr, kind) => {
    expect(faultOf(stderr)).toMatchObject({ kind, away: false });
  });

  it("does not give away for a program that did not start, and gives it for a time limit", () => {
    for (const stderr of ["spawn gh ENOENT", "spawn EAGAIN", "EACCES: permission denied"]) expect(faultOf(stderr, null), stderr).toMatchObject({ kind: "timeout", away: false });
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
