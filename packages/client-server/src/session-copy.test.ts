/**
 * The copy of a session. The script runs in a real shell on a temporary home folder, so the facts are the facts of real files.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue, tracingInterceptor } from "@procedures/client";
import { runCommand } from "@procedures/shell/command";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { serverModule } from "./module.js";
import {
  copyCandidates,
  copyCommand,
  COPY_OUTCOMES,
  COPY_SCRIPT,
  copyFactsIn,
  copyVerdict,
  folderOnHost,
  homeFolderOf,
  isCopiedTranscript,
  isSessionId,
  projectKeyOf,
  shortSessionId,
  type CopyVerdict,
  type SessionRecord,
} from "./session-copy.js";

const OLD = "a1a1a1a1-0000-4000-8000-000000000001";
const NEW = "b2b2b2b2-0000-4000-8000-000000000002";
/** No process has this number: it is above the highest number of Linux. */
const DEAD = 2_147_483_000;

let home = "";
const record = (more: Partial<SessionRecord> = {}): SessionRecord => ({ owner: "alpha", session: OLD, folder: "~/work", ...more });

const write = (file: string, text: string): void => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};
const uuid = (seed: number): string => `${String(seed).padStart(8, "0")}-1111-4111-8111-111111111111`;
const range = (from: number, count: number): number[] => Array.from({ length: count }, (_, i) => from + i);
/** A transcript: a head with no message id, then one line for each message. The text of each message has the id of a message. */
const transcript = (session: string, messages: readonly number[], more: object = {}): string =>
  [{ type: "summary" }, ...messages.map((seed) => ({ sessionId: session, type: "user", message: { content: `the private text of "uuid":"${uuid(1)}"` }, uuid: uuid(seed), ...more }))]
    .map((one) => JSON.stringify(one))
    .join("\n");
const put = (session: string, text: string, folder = `${home}/work`): void => write(join(home, ".claude", "projects", projectKeyOf(folder), `${session}.jsonl`), text);
const live = (session: string, cwd = `${home}/work`, pid = process.pid): void => write(join(home, ".claude", "sessions", `${pid}.json`), `${JSON.stringify({ pid, sessionId: session, cwd })}\n`);

let output = "";
/** One look at the new session, as a host does it. */
async function look(records: readonly SessionRecord[] = [record()], ssh = false): Promise<CopyVerdict> {
  const candidates = copyCandidates(records, { home, session: NEW });
  const [program, ...args] = copyCommand({ home, session: NEW, candidates, ssh });
  // sshd joins the words with a space, and the shell of the user reads the text
  const run = ssh ? await runCommand("sh", { args: ["-c", [program, ...args].join(" ")], timeout: 10_000 }) : await runCommand(program!, { args, timeout: 10_000 });
  expect(run.exitCode).toBe(0);
  output = run.stdout;
  return copyVerdict(NEW, candidates, copyFactsIn(output));
}

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "session-copy-"));
  put(OLD, transcript(OLD, range(100, 60)));
  put(NEW, transcript(NEW, [...range(100, 60), 900]));
  live(NEW);
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

// The script reads /proc, so it finds live sessions only on Linux
describe.runIf(process.platform === "linux")("the look at a new session", () => {
  it("follows a copy that keeps the ids of the first messages, also over ssh", async () => {
    const followed = { outcome: "followed", candidate: { owner: "alpha", before: OLD, folder: `${home}/work` } };
    expect(await look()).toEqual(followed);
    expect(await look([record()], true)).toEqual(followed);
    expect(output).not.toContain("private");
  });

  it("follows a fork that names its source, with new message ids", async () => {
    put(NEW, transcript(NEW, range(500, 10), { forkedFrom: { sessionId: OLD, messageUuid: uuid(100) } }));
    expect((await look()).outcome).toBe("followed");
  });

  it("keeps the marks of a folder when another record has the same old id in another folder", async () => {
    const followed = { outcome: "followed", candidate: { owner: "alpha", before: OLD, folder: `${home}/work` } };
    for (const records of [
      [record(), record({ owner: "beta", folder: "~/other" })],
      [record({ owner: "beta", folder: "~/other" }), record()],
    ])
      expect(await look(records)).toEqual(followed);
  });

  it("follows when the same owner has two records", async () => {
    expect((await look([record(), record()])).outcome).toBe("followed");
  });

  it("does not follow a new session in the folder of the record", async () => {
    put(NEW, transcript(NEW, range(700, 60)));
    expect(await look()).toEqual({ outcome: "no-copy" });
    // A text with the id of a message is not a message id
    put(OLD, transcript(OLD, [1, ...range(100, 60)]));
    expect(await look()).toEqual({ outcome: "no-copy" });
    rmSync(join(home, ".claude", "projects"), { recursive: true });
    expect(await look()).toEqual({ outcome: "no-copy" });
  });

  it("does not follow a session of another folder, also when the two folders have one project key", async () => {
    live(NEW, `${home}/my/work`);
    put(NEW, transcript(NEW, range(100, 60)), `${home}/my/work`);
    put(OLD, transcript(OLD, range(100, 60)), `${home}/my/work`);
    expect(await look([record({ folder: "~/my-work" })])).toEqual({ outcome: "other-folder" });
  });

  it("leaves the choice to a person when the old session is live, or when two records agree", async () => {
    expect((await look([record(), record({ owner: "beta" })])).outcome).toBe("two-owners");
    live(OLD, `${home}/work`, process.ppid);
    expect(await look()).toMatchObject({ outcome: "old-live", candidate: { owner: "alpha" } });
  });

  it("does not take the file of a session that ended for a live session", async () => {
    rmSync(join(home, ".claude", "sessions"), { recursive: true });
    live(NEW, `${home}/work`, DEAD);
    expect(await look()).toEqual({ outcome: "not-live" });
  });

  it("gives the same outcome through the two procedures, each with a span and no session id in a metric", async () => {
    const telemetry = captureTelemetry();
    const unregister = telemetry.register();
    try {
      const registry = createRegistry([serverModule]);
      const call = async (name: string, input: object) => {
        const path = ["session", "copy", name];
        return await outputValue(await invokePath(path, input, { registry, interceptors: [tracingInterceptor({ onSpan: () => undefined })] }), path);
      };
      const plan = (await call("command", { home, session: NEW, records: [record(), record({ owner: "gone", folder: "work" })] })) as {
        candidates: unknown[];
        command: string[];
      };
      expect(plan.candidates).toHaveLength(1);
      const [program, ...args] = plan.command;
      const { stdout } = await runCommand(program!, { args, timeout: 10_000 });
      expect(await call("verdict", { session: NEW, candidates: plan.candidates, output: stdout })).toMatchObject({
        outcome: "followed",
        candidate: { owner: "alpha" },
      });
      expect(await call("command", { home, session: NEW, records: [] })).toEqual({ candidates: [] });
      const names = (await telemetry.spans()).map((one) => one.name).join(" ");
      expect(names).toContain("session.copy.command");
      expect(names).toContain("session.copy.verdict");
      expect(JSON.stringify(await telemetry.metricPoints())).not.toContain(shortSessionId(NEW));
    } finally {
      unregister();
      await telemetry.shutdown();
    }
  });
});

describe("the parts of the rule", () => {
  it("has a script with no single quote, because ssh gets it between two of them", () => {
    expect(COPY_SCRIPT).not.toContain("'");
  });

  it("takes only a plain folder", () => {
    expect(folderOnHost("/home/someone", "~/work/")).toBe("/home/someone/work");
    expect(folderOnHost("/home/someone", "~")).toBe("/home/someone");
    expect(folderOnHost("/home/someone", "/srv/x")).toBe("/srv/x");
    // A pattern of a replacement text in the home folder stays as it is
    expect(folderOnHost("/home/a$&b", "~/work")).toBe("/home/a$&b/work");
    expect(folderOnHost("/home/someone", "/")).toBe("/");
    for (const folder of [undefined, "", "work", "~other/x", "/a/../b", "/a b", "/a;b", "/a$(b)"]) expect(folderOnHost("/home/someone", folder), String(folder)).toBeUndefined();
  });

  it("gives the home folder of the user of the sessions, and refuses another form", () => {
    expect(homeFolderOf({ user: "test", runAs: "someone" })).toBe("/home/someone");
    expect(homeFolderOf({ user: "test" })).toBe("/home/test");
    expect(homeFolderOf({ user: "root" })).toBe("/root");
    for (const user of ["", "../x", "a b", "A"]) expect(() => homeFolderOf({ user })).toThrow("user name");
  });

  it("gives no candidate for the record of the session itself, and none for the id before", () => {
    const at = { home: "/home/someone", session: NEW };
    expect(copyCandidates([record({ session: NEW }), record({ previous: NEW }), record({ session: undefined }), record({ session: "unknown" }), record({ folder: undefined })], at)).toEqual([]);
    expect(copyCandidates([record()], at)).toEqual([{ owner: "alpha", before: OLD, folder: "/home/someone/work" }]);
  });

  it("does not follow when one of the records of the owner is live", () => {
    const other = OLD.replace("a1", "c3");
    const at = { owner: "alpha", folder: "/w" };
    const marks = new Map([OLD, other].map((id) => [id, { fork: 1, total: 1, shared: 0 }]));
    const facts = { live: [NEW, other].map((session) => ({ session, folder: "/w" })), marks };
    expect(copyVerdict(NEW, [{ ...at, before: OLD }, { ...at, before: other }], facts)).toEqual({ outcome: "old-live", candidate: { ...at, before: other } });
  });

  it("needs five shared messages, or each one of a short transcript", () => {
    expect(isCopiedTranscript(undefined)).toBe(false);
    expect(isCopiedTranscript({ fork: 0, total: 0, shared: 0 })).toBe(false);
    expect(isCopiedTranscript({ fork: 0, total: 40, shared: 4 })).toBe(false);
    expect(isCopiedTranscript({ fork: 0, total: 40, shared: 5 })).toBe(true);
    expect(isCopiedTranscript({ fork: 0, total: 2, shared: 2 })).toBe(true);
    expect(isCopiedTranscript({ fork: 1, total: 40, shared: 0 })).toBe(true);
  });

  it("fails the read of a live session that does not parse, with no text of the output in the error", () => {
    let message = "";
    try {
      copyFactsIn('session-copy live "sessionId":"secret",,');
    } catch (error) {
      message = String(error);
    }
    expect(message).toContain("does not parse");
    expect(message).not.toContain("secret");
  });

  it("skips each other line", () => {
    expect(copyFactsIn(`a line of a profile\r\nsession-copy copy ${OLD} 1 2\nsession-copy copy ${OLD} 1 2 x\nsession-copy live \nsession-copy copy ${OLD} 1 40 7\n`)).toEqual({
      live: [],
      marks: new Map([[OLD, { fork: 1, total: 40, shared: 7 }]]),
      marksByFolder: new Map(),
    });
    expect(copyFactsIn(`session-copy copy ${OLD} 1 40 7 -srv-a\nsession-copy copy ${OLD} 0 40 0 -srv-b\nsession-copy copy ${OLD} 0 0 0 -srv-c more\n`).marksByFolder).toEqual(
      new Map([
        [`-srv-a/${OLD}`, { fork: 1, total: 40, shared: 7 }],
        [`-srv-b/${OLD}`, { fork: 0, total: 40, shared: 0 }],
      ]),
    );
    expect(copyFactsIn(`session-copy live "sessionId":"${NEW}","cwd":"/",`).live).toEqual([{ session: NEW, folder: "/" }]);
    expect(copyFactsIn(`session-copy live "sessionId":"${NEW}",`).live).toEqual([{ session: NEW, folder: "" }]);
  });

  it("gives a command with only plain words, or no command (property)", () => {
    const plain = /^[A-Za-z0-9._:/~-]+$/;
    const or = (valid: string): fc.Arbitrary<string> => fc.oneof(fc.string(), fc.constant(valid));
    fc.assert(
      fc.property(or("/h"), or(NEW), or(OLD), fc.string(), (base, session, before, folder) => {
        let words: string[];
        try {
          words = copyCommand({ home: base, session, candidates: [{ owner: "x", before, folder }], ssh: true });
        } catch {
          return;
        }
        expect(words.slice(3).every((word) => plain.test(word) || word === "")).toBe(true);
      }),
    );
    for (const base of ["~", "work", "/a b", "/a;b", ""]) expect(() => copyCommand({ home: base, session: NEW, candidates: [] }), base).toThrow("home folder");
    expect(() => copyCommand({ home: "/h", session: "a b", candidates: [] })).toThrow("new session");
    expect(() => copyCommand({ home: "/h", session: NEW, candidates: [{ owner: "x", before: "$(x)", folder: "/h" }] })).toThrow("candidate");
    expect(copyCommand({ home: "/", session: NEW, candidates: [] }).slice(3)).toEqual(["session-copy", "/.claude", NEW]);
    expect(isSessionId("unknown")).toBe(false);
  });

  it("states each outcome in the output schema of the procedure", () => {
    expect([...COPY_OUTCOMES].sort()).toEqual(["followed", "no-copy", "not-live", "old-live", "other-folder", "two-owners"]);
  });
});
