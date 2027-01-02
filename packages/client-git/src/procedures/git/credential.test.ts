/**
 * The text protocol of a credential helper: the read, the write, the refusals, and a round trip on generated credentials.
 * The last tests give the text to the real git, with a helper that answers from a file.
 */

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { formatCredential, type GitCredential, GitCredentialError, parseCredentialRequest } from "./credential.js";

describe("parseCredentialRequest", () => {
  it("reads the request of git, up to the empty line", () => {
    const text = 'capability[]=authtype\ncapability[]=state\nprotocol=https\nhost=example.com:8443\npath=team/app.git\nwwwauth[]=Basic realm="a=b"\n\npassword=after the end\n';
    expect(parseCredentialRequest(text)).toEqual({
      capability: ["authtype", "state"],
      protocol: "https",
      host: "example.com:8443",
      path: "team/app.git",
      wwwauth: ['Basic realm="a=b"'],
    });
  });

  it("reads a text with no empty line at its end, and an empty text", () => {
    expect(parseCredentialRequest("protocol=https\nhost=example.com")).toEqual({ protocol: "https", host: "example.com" });
    expect(parseCredentialRequest("")).toEqual({});
  });

  it("leaves out an unknown attribute, also a name of an object prototype", () => {
    expect(parseCredentialRequest("color=red\n__proto__=x\nconstructor=y\nusername=\n\n")).toEqual({ username: "" });
  });

  it("takes the last value of an attribute, and an empty value empties a list", () => {
    expect(parseCredentialRequest("host=a\nhost=b\nstate[]=one\nstate[]=\nstate[]=two\n")).toEqual({ host: "b", state: ["two"] });
    expect(parseCredentialRequest("state[]=one\nstate[]=\n")).toEqual({ state: [] });
  });

  it("takes the line ends of Windows", () => {
    expect(parseCredentialRequest("protocol=https\r\nhost=example.com\r\n\r\nusername=x\r\n")).toEqual({ protocol: "https", host: "example.com" });
  });

  it("reads the booleans of git, and leaves out a time that is not a positive whole number", () => {
    expect(parseCredentialRequest("quit=TRUE\nephemeral=0\ncontinue=on\n")).toEqual({ quit: true, ephemeral: false, continue: true });
    expect(parseCredentialRequest("password_expiry_utc=1900000000\n")).toEqual({ passwordExpiryUtc: 1_900_000_000 });
    for (const bad of ["", "0", "-5", "1.5", "soon", "99999999999999999999"]) expect(parseCredentialRequest(`password_expiry_utc=${bad}\n`)).toEqual({});
  });

  it("refuses a bad line with its number and none of its text", () => {
    const cases: [string, RegExp][] = [
      ["protocol=https\nhunter2\n", /^Line 2 /],
      ["=hunter2\n", /^Line 1 /],
      ["quit=hunter2\n", /^Line 1 .*boolean/],
      ["host=example.com\rhunter2\n", /^Line 1 .*control character/],
      ["password=hunter2\0\n", /^Line 1 .*control character/],
    ];
    for (const [text, message] of cases) {
      let error: unknown;
      try {
        parseCredentialRequest(text);
      } catch (thrown) {
        error = thrown;
      }
      expect(error).toBeInstanceOf(GitCredentialError);
      expect((error as Error).message).toMatch(message);
      expect((error as Error).message).not.toContain("hunter2");
    }
  });
});

describe("formatCredential", () => {
  it("writes a capability first, and ends with an empty line", () => {
    expect(formatCredential({ credential: "abc", authtype: "Bearer", ephemeral: true, capability: ["authtype"] })).toBe("capability[]=authtype\nauthtype=Bearer\ncredential=abc\nephemeral=1\n\n");
    expect(formatCredential({})).toBe("\n");
  });

  it("refuses a value that adds an attribute, and the message holds no value", () => {
    for (const end of ["\n", "\r", "\0"]) {
      const write = (): string => formatCredential({ username: "x", password: `hunter2${end}host=evil.example` });
      expect(write).toThrow(GitCredentialError);
      expect(write).toThrow(/^The attribute password of a credential cannot hold a line end or a NUL\.$/);
    }
    expect(() => formatCredential({ state: ["a\nquit=1"] })).toThrow(GitCredentialError);
  });

  it("refuses an empty value of a list, and a time that is not a positive whole number", () => {
    expect(() => formatCredential({ state: [""] })).toThrow(/state\[\]/);
    for (const passwordExpiryUtc of [0, -1, 1.5, Number.NaN, Infinity]) expect(() => formatCredential({ passwordExpiryUtc })).toThrow(/password_expiry_utc/);
  });

  it("gives back each credential through a read of its text", () => {
    const text = fc.string({ unit: "grapheme" }).filter((value) => !/[\n\r\0]/.test(value));
    const list = fc.array(text.filter((value) => value !== ""), { minLength: 1, maxLength: 3 });
    const credential = fc.record(
      {
        protocol: text, host: text, path: text, username: text, password: text, oauthRefreshToken: text, authtype: text, credential: text,
        passwordExpiryUtc: fc.integer({ min: 1, max: Number.MAX_SAFE_INTEGER }),
        ephemeral: fc.boolean(), continue: fc.boolean(), quit: fc.boolean(),
        capability: list, wwwauth: list, state: list,
      },
      { requiredKeys: [] },
    );
    fc.assert(fc.property(credential, (one) => {
      expect(parseCredentialRequest(formatCredential(one as GitCredential))).toEqual(one);
    }), { seed: seedOf("credential round trip") });
  });
});

describe("with the real git", () => {
  let folder: string;
  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "git-credential-"));
  });
  afterAll(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  /** This function runs `git credential fill` with a helper that keeps its stdin in a file and answers from a file. */
  const fill = (request: GitCredential, answer: string): string => {
    const at = (name: string): string => join(folder, name).replaceAll("\\", "/");
    writeFileSync(at("answer"), answer);
    return execFileSync("git", ["-c", "credential.helper=", "-c", "credential.useHttpPath=true", "-c", `credential.helper=!f() { cat > '${at("asked")}'; cat '${at("answer")}'; }; f`, "credential", "fill"], {
      input: formatCredential(request),
      encoding: "utf8",
      cwd: folder,
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: at("no-config") },
    });
  };

  it("reads the request of git, and git takes the answer", () => {
    const request = { protocol: "https", host: "example.com", path: "team/app.git" };
    const output = fill(request, formatCredential({ username: "x-access-token", password: "a=b c" }));
    expect(parseCredentialRequest(readFileSync(join(folder, "asked"), "utf8"))).toMatchObject(request);
    expect(parseCredentialRequest(output)).toMatchObject({ ...request, username: "x-access-token", password: "a=b c" });
  });

  it("stops git with an answer that has quit", () => {
    expect(() => fill({ protocol: "https", host: "example.com" }, formatCredential({ quit: true }))).toThrow(/quit/);
  });
});
