/**
 * The words of a failed command: the first line of its error output, with the known secrets removed.
 */

import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FAILURE_WORDS_MAX, failureWords, knownSecrets, lastWords } from "./failure-words.js";

const SECRET = "s3cr3t-fixture";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("the words of an error output", () => {
  it("are its first line that is not empty, with no colour code", () => {
    expect(failureWords("\r\n \n\u001b[31mfatal: not a git repository\u001b[0m\nhint: more\n")).toBe("fatal: not a git repository");
  });

  it("are undefined for an output with no words", () => {
    expect(failureWords("")).toBeUndefined();
    expect(failureWords(" \n\u001b[0m\n")).toBeUndefined();
  });

  it("have a limit", () => {
    expect(failureWords("a b ".repeat(1_000))!.length).toBeLessThanOrEqual(FAILURE_WORDS_MAX);
  });

  it("have no name of a home folder", () => {
    expect(failureWords("fatal: cannot change to '/home/" + "someone/work'")).toBe("fatal: cannot change to '/home/<user>/work'");
  });
});

describe("the last words of an output", () => {
  it("are its last lines that are not empty, with no colour code and no secret", () => {
    expect(lastWords("one\n\u001b[31mtwo\u001b[0m\n\n  three hunter2-hunter2 \n\n", { args: ["--token=hunter2-hunter2"] }, 2)).toBe("two\n  three [secret]");
    expect(lastWords(" \n\n")).toBeUndefined();
    expect(lastWords("x".repeat(2 * FAILURE_WORDS_MAX))?.length).toBeLessThanOrEqual(FAILURE_WORDS_MAX);
  });
});

describe("the known secrets", () => {
  it.each<[string, Parameters<typeof failureWords>[1], string]>([
    ["the value of a flag", { args: ["login", "--token", SECRET] }, `bad value ${SECRET}`],
    ["the value of a flag after =", { args: [`--password=${SECRET}`] }, `bad value ${SECRET}`],
    ["the value of a flag that starts with a dash", { args: ["--token", `-${SECRET}`] }, `unknown option -${SECRET}`],
    ["the value of a flag with a space", { args: ["--password", `a ${SECRET}`] }, `bad value a ${SECRET}`],
    ["the password of a URL", { args: ["clone", `https://me:${SECRET}@example.com/x`] }, `cannot log in with ${SECRET}`],
    ["the password after -u", { args: ["-u", `me:${SECRET}`] }, `cannot log in with ${SECRET}`],
    ["a variable of the command", { env: { SERVICE_TOKEN: SECRET, OTHER: undefined } }, `bad credentials ${SECRET}`],
    ["the password of a URL in a variable", { env: { DATABASE: `postgres://me:${SECRET}@db/x` } }, `no login with ${SECRET}`],
    ["a value of the input", { input: `protocol=https\npassword=${SECRET}\n` }, `cannot log in with ${SECRET}`],
    ["a quoted value of the input after the name of a secret", { input: `ALTER USER app PASSWORD '${SECRET}'x` }, `syntax error at or near "${SECRET}"`],
    ["an input in double quotes", { input: Buffer.from(`SET PASSWORD "${SECRET}"`) }, `syntax error at or near ${SECRET}`],
    ["an input that is one word", { input: `${SECRET}\n` }, `bad password ${SECRET}`],
    ["a secret of the caller", { secrets: [SECRET] }, `read ${SECRET} from stdin`],
    ["a secret in its URL form", { secrets: [`${SECRET}/+`] }, `GET /?q=${encodeURIComponent(`${SECRET}/+`)}`],
    ["a secret with a colour code in it", { secrets: [SECRET] }, `bad s3cr3t\u001b[1m-fixture`],
  ])("do not stay in the words: %s", (_, sources, output) => {
    const words = failureWords(output, sources);
    expect(words).toContain("[secret]");
    expect(words).not.toContain(SECRET);
  });

  it("do not have the other words of an input", () => {
    const input = JSON.stringify({ kind: "Deployment", metadata: { name: "web" } }, null, 1);
    expect(failureWords('error: no matches for kind "Deployment" with name "web"', { input })).toBe('error: no matches for kind "Deployment" with name "web"');
  });

  it("have the variables of the host", () => {
    vi.stubEnv("FIXTURE_API_KEY", SECRET);
    expect(failureWords(`bad key ${SECRET}`)).toBe("bad key [secret]");
  });

  it("have the form of a token that no source names", () => {
    expect(failureWords("bad token: " + "ghp_" + "a1B2".repeat(10))).not.toContain("a1B2");
    expect(failureWords(`unknown option --token=${SECRET}`)).toBe("unknown option --token=[secret]");
    expect(failureWords("got " + "aB3d".repeat(10))).toBe("got [secret]");
  });

  it("do not have the password that a database client has in one word with -p", () => {
    const text = `Access denied, the arguments were -p${SECRET}`;
    for (const command of ["mysql", "/usr/bin/mysqldump", "C:\\db\\mysql.exe", "mariadb-dump"]) {
      expect(failureWords(text, { command, args: [`-p${SECRET}`, "app"] }), command).not.toContain(SECRET);
    }
    expect(failureWords(text, { command: "docker", args: ["exec", "db", "mysql", `-p${SECRET}`] })).not.toContain(SECRET);
    // The command of `shell.exec` is one text
    for (const word of [`-p${SECRET}`, `-p'${SECRET}'`, `"-p${SECRET}"`, `-p=${SECRET};`]) {
      expect(failureWords(text, { command: "/bin/sh", args: ["-c", `cd db && mysql -u app ${word} app`] }), word).not.toContain(SECRET);
    }
    expect(failureWords("no folder docs", { command: "/bin/sh", args: ["-c", "mkdir -pdocs docs"] })).toBe("no folder docs");
    expect(knownSecrets({ command: "mongodump", args: [`-p=${SECRET}`] })).toContain(SECRET);
    // The same option of other programs is a port or a path
    expect(knownSecrets({ command: "psql", args: ["-p54321"] })).not.toContain("54321");
    expect(knownSecrets({ command: "mkdir", args: ["-parents"] })).not.toContain("arents");
  });

  it("do not have a value of a few letters, but have each secret of the caller", () => {
    vi.stubEnv("FIXTURE_TOKEN", "128");
    expect(failureWords("exit 128")).toBe("exit 128");
    expect(failureWords("exit 128", { secrets: ["128"] })).toBe("exit [secret]");
    expect(knownSecrets({ secrets: ["128"] })).toContain("128");
  });

  it("never stay in the words, for any text around them", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 40 }), fc.string({ maxLength: 40 }), (before, after) => {
        const words = failureWords(`${before}${SECRET}${after}`, { args: ["--token", SECRET] }) ?? "";
        return !words.includes(SECRET);
      }),
      { seed: 1227, numRuns: 500 },
    );
  });
});
