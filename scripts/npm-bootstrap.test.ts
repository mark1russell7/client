// The tests of the npm steps of a sitting: the reads that npm refuses, the record of the locks and
// the interrupt. Start them with: node --test scripts/npm-bootstrap.test.ts
//
// No test starts the real npm. The scripts get a program with the name `npm` that writes down its
// arguments and gives the answers of a table. Its texts come from npm 11.21.3.

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { after, describe, it } from "node:test";
import { failureText, wantsSecondFactor, wasInterrupted } from "./lib/npm-call.ts";
import { LOCK_FILE, lockPlan, lockTextWith, readLocks } from "./lib/npm-locks.ts";
import { waitingLine } from "./lib/first-publish.ts";
import { readTrust } from "./lib/npm-trust.ts";
import { readHeldPackages, releasedPackages } from "./lib/held-packages.ts";
import { OLD_TO_NEW } from "./lib/old-names.ts";
import { root } from "./lib/workspace.ts";

const work = mkdtempSync(join(tmpdir(), "npm-bootstrap-"));
after(() => rmSync(work, { recursive: true, force: true }));

/** The texts of npm 11.21.3 for a refusal of the second factor with no terminal. */
const EOTP = "npm error code EOTP\nnpm error This operation requires a one-time password from your authenticator.\n";
const TRUSTS = '{\n  "type": "github",\n  "file": "release.yml",\n  "repository": "mark1russell7/client"\n}\n';

/** The error that `execSync()` throws for a failed command. */
const failed = (stderr: string, end: object = { status: 1, signal: null }): Error => Object.assign(new Error("Command failed"), { stderr, stdout: "" }, end);

describe("the end of an npm command", () => {
  it("knows a refusal for the second factor, and no other failure", () => {
    assert.equal(wantsSecondFactor(EOTP), true);
    assert.equal(wantsSecondFactor('{ "error": { "code": "EOTP" } }'), true);
    for (const text of ["npm error code E404", "npm error code E401\nnpm error Unable to authenticate", "npm error code E429"]) assert.equal(wantsSecondFactor(text), false, text);
    assert.equal(failureText(failed(EOTP)), EOTP);
    assert.equal(failureText(new Error("spawn failed")), "spawn failed");
  });

  it("knows an interrupt by the signal, the exit code, and the log of the npm prompt", () => {
    assert.equal(wasInterrupted({ status: null, signal: "SIGINT" }), true);
    assert.equal(wasInterrupted({ status: 130, signal: null }), true);
    assert.equal(wasInterrupted({ status: 1, signal: null }, "13 verbose stack Error: canceled\n14 error canceled\n15 verbose exit 1\n"), true);
    assert.equal(wasInterrupted({ status: 1, signal: null }, "14 error code EOTP\n"), false);
    assert.equal(wasInterrupted({ status: 0, signal: null }), false);
  });
});

describe("readTrust", () => {
  const read = (...answers: (string | Error)[]) => {
    let calls = 0;
    const trust = readTrust("@procedures/a", () => {
      const answer = answers[Math.min(calls++, answers.length - 1)] as string | Error;
      if (typeof answer === "string") return answer;
      throw answer;
    });
    return { trust, calls };
  };

  it("gives no read for a refusal of the second factor, with the next step, and asks one time", () => {
    const { trust, calls } = read(failed(EOTP));
    assert.equal(trust.state, "no-read");
    assert.match(trust.state === "no-read" ? trust.why : "", /EOTP.*Start `npm trust list @procedures\/a` in a terminal.*start this command again/);
    assert.equal(calls, 1);
  });

  it("gives no read for an npm with no login, and names the login as the next step", () => {
    for (const code of ["E401", "ENEEDAUTH"]) {
      const { trust, calls } = read(failed(`npm error code ${code}\nnpm error Unable to authenticate`));
      assert.match(trust.state === "no-read" ? trust.why : "", /no valid login.*Start `npm login`/);
      assert.equal(calls, 1);
    }
  });

  it("gives no read for an npm that does not answer, after two tries", () => {
    const { trust, calls } = read(failed("npm error code ETIMEDOUT"));
    assert.deepEqual([trust.state, calls], ["no-read", 2]);
    assert.equal(read(failed("npm error code ETIMEDOUT"), TRUSTS).trust.state, "trusts");
  });

  it("gives a clear answer when npm has one", () => {
    assert.equal(read(TRUSTS).trust.state, "trusts");
    assert.equal(read("").trust.state, "no-trust");
    assert.equal(read(failed("npm error code E404")).trust.state, "no-trust");
  });

  it("does not send the owner to a new trust after a refused read", () => {
    assert.match(waitingLine("a", read(failed(EOTP)).trust, "2"), /^no read {2}a: npm wants the second factor/);
    assert.match(waitingLine("a", { state: "no-trust" }, "2"), /^wait {2}a: it does not trust release\.yml\. Start .* --group 2 --trust$/);
    assert.equal(waitingLine("a", undefined, "2"), "wait  a: npm does not have it");
  });

  it("throws the interrupt and does not try again", () => {
    assert.throws(() => read(failed("", { status: null, signal: "SIGINT" })), { signal: "SIGINT" });
  });
});

describe("the record of the locks", () => {
  it("divides the packages with no question to npm", () => {
    const held = { c: { reason: "first-publish", since: "2026-12-24" }, d: { reason: "needs-held", since: "2026-12-24" } } as const;
    assert.deepEqual(lockPlan(["a", "b", "c", "d"], { b: "2026-12-30" }, held), { open: ["a", "d"], locked: ["b"], absent: ["c"] });
  });

  it("adds a lock and keeps the others, in name order", () => {
    const file = join(work, "add.json");
    writeFileSync(file, lockTextWith({ b: "2026-12-29" }, "a", "2026-12-30"));
    assert.deepEqual(Object.entries(readLocks(file)), [["a", "2026-12-30"], ["b", "2026-12-29"]]);
    assert.deepEqual(readLocks(join(work, "absent.json")), {});
  });
});

// The fake npm is a script with a shebang, which Windows does not start
describe("npm-bootstrap.ts with a fake npm", { skip: process.platform === "win32" }, () => {
  const [first, second, third] = releasedPackages().map(({ name }) => name) as [string, string, string];
  const only = ["--only", `${first},${second},${third}`];
  const log = join(work, "npm.log");
  const table = join(work, "table.json");
  writeFileSync(
    join(work, "npm"),
    `#!${process.execPath}
const { appendFileSync, readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const line = process.argv.slice(2).join(" ");
appendFileSync(${JSON.stringify(log)}, line + "\\n");
const [, answer] = JSON.parse(readFileSync(${JSON.stringify(table)}, "utf8")).find(([start]) => line.startsWith(start)) ?? ["", { stderr: "npm error code E404", code: 1 }];
if (answer.log) writeFileSync(join(process.env.npm_config_logs_dir, "debug-0.log"), answer.log);
if (answer.stdout) process.stdout.write(answer.stdout);
if (answer.stderr) process.stderr.write(answer.stderr);
if (answer.signal) process.kill(process.pid, answer.signal);
else process.exitCode = answer.code ?? 0;
`,
    { mode: 0o755 },
  );
  type Answer = { stdout?: string; stderr?: string; log?: string; code?: number; signal?: string };
  const usual: [string, Answer][] = [["whoami", { stdout: "owner\n" }], ["view ", { stdout: "1.0.0\n" }]];
  /** This function starts a script with the fake npm. It gives the exit code, the outputs and the npm commands that are no `view`. */
  const start = (answers: [string, Answer][], ...args: string[]): Promise<{ code: number; stdout: string; stderr: string; commands: string[] }> => {
    writeFileSync(log, "");
    writeFileSync(table, JSON.stringify([...answers, ...usual]));
    return new Promise((done) => {
      const env = { ...process.env, PATH: `${work}${delimiter}${process.env["PATH"]}`, TMPDIR: work };
      execFile(process.execPath, [join(root, "scripts/npm-bootstrap.ts"), ...args], { cwd: root, env }, (error, stdout, stderr) =>
        done({ code: error === null ? 0 : Number(error.code ?? 1), stdout, stderr, commands: readFileSync(log, "utf8").split("\n").filter((line) => line !== "" && !/^(view|whoami)/.test(line)) }),
      );
    });
  };
  /** This function makes a record of the locks for one test. */
  const lockRecord = (name: string, locks: Record<string, string>): string => {
    const file = join(work, `${name}.json`);
    writeFileSync(file, JSON.stringify({ locked: locks }));
    return file;
  };

  it("--trust --dry-run: a refused read is no read with the next step, and not an absent trust", async () => {
    const { code, stdout } = await start([["trust list", { stderr: EOTP, code: 1 }]], "--trust", "--dry-run", ...only);
    assert.equal(code, 0);
    assert.equal(stdout.match(/^no read {2}\S+: npm wants the second factor for this read \(EOTP\)\. Start `npm trust list /gm)?.length, 3);
    assert.match(stdout, /The trust of 3 packages is not known: npm gave no read\./);
  });

  it("--trust: a package with no read gets the command, and HTTP 409 shows that it trusts", async () => {
    const { code, stdout } = await start([["trust list", { stderr: EOTP, code: 1 }], ["trust github", { code: 1, log: "9 error 409 Conflict - POST\n" }]], "--trust", ...only);
    assert.equal(code, 0);
    assert.equal(stdout.match(/trusts release\.yml \(npm refused a second trust\)/g)?.length, 3);
    assert.equal(stdout.match(/^no read {2}\S+: its trust is not known\. The script sends the trust now/gm)?.length, 3);
    assert.doesNotMatch(stdout, /start this command again/);
  });

  it("--trust: a failed write with no read tells that the trust is not known", async () => {
    const { code, stderr } = await start([["trust list", { stderr: EOTP, code: 1 }], ["trust github", { code: 1 }]], "--trust", "--only", first);
    assert.equal(code, 1);
    assert.match(stderr, /failed: \S+ Its trust is not known: npm wants the second factor/);
  });

  it("--approve: a refused list is no read, and not an empty list", async () => {
    const { code, stdout, stderr } = await start([["stage list", { stderr: EOTP, code: 1 }]], "--approve", ...only);
    assert.equal(code, 1);
    assert.match(stderr, /^no read {2}the staged versions: npm wants the second factor/m);
    assert.doesNotMatch(stdout, /No staged version/);
  });

  it("--lock --dry-run names each package with no lock and the confirmations that are left, with no npm command", async () => {
    const file = lockRecord("dry", { [second]: "2026-12-30" });
    const before = readFileSync(file, "utf8");
    const { code, stdout } = await start([], "--lock", "--dry-run", "--lock-record", file, ...only);
    assert.equal(code, 0);
    assert.deepEqual([...stdout.matchAll(/^no lock {2}(\S+)$/gm)].map(([, name]) => name), [first, third]);
    assert.match(stdout, /^2 of 3 packages have no lock in .* Confirmations left: 2\./m);
    assert.match(stdout, /^npm has no command that reads a lock\. .*Add its line to /m);
    assert.match(stdout, new RegExp(`^skip  ${second}: locked on 2026-12-30$`, "m"));
    assert.equal(readFileSync(log, "utf8"), "");
    assert.equal(readFileSync(file, "utf8"), before);
  });

  it("--lock names each held package that npm has, and only those", async () => {
    const held = readHeldPackages();
    const waiting = Object.keys(held).filter((name) => held[name]?.reason === "first-publish");
    const [arrived] = waiting;
    const file = lockRecord("held", {});
    const answers: [string, Answer][] = [...waiting.filter((name) => name !== arrived).map((name): [string, Answer] => [`view ${name}@`, { stderr: "npm error code E404", code: 1 }])];
    const { code, stdout } = await start(answers, "--lock", "--dry-run", "--lock-record", file);
    assert.equal(code, 0);
    const open = [...stdout.matchAll(/^no lock {2}(\S+)$/gm)].map(([, name]) => name);
    const others = Object.keys(held).filter((name) => !waiting.includes(name));
    assert.deepEqual([...open].sort(), [...releasedPackages().map(({ name }) => name), ...others, ...(arrived === undefined ? [] : [arrived])].sort());
    assert.equal(stdout.match(/^wait {2}\S+: npm does not have it yet$/gm)?.length ?? 0, Math.max(0, waiting.length - 1));
    for (const name of others) assert.match((await start([], "--lock", "--dry-run", "--lock-record", file, "--only", name)).stdout, new RegExp(`^no lock  ${name}$`, "m"));
  });

  it("--lock stops when npm does not tell if a held package is there", async (test) => {
    const [name] = Object.entries(readHeldPackages()).find(([, { reason }]) => reason === "first-publish") ?? [];
    if (name === undefined) return test.skip("no package waits for its first publish");
    const { code, stdout, stderr } = await start([["view ", { stderr: "npm error code ETIMEDOUT", code: 1 }]], "--lock", "--dry-run", "--lock-record", lockRecord("down", {}), "--only", name);
    assert.equal(code, 1);
    assert.match(stderr, /npm gave no answer for /);
    assert.doesNotMatch(stdout, /Confirmations left/);
  });

  it("a staged publish sends nothing while the staged versions are not known", async () => {
    const { code, stderr, commands } = await start([["stage list", { stderr: EOTP, code: 1 }]], "--only", first);
    assert.deepEqual([code, commands], [1, ["stage list --json"]]);
    assert.match(stderr, /^no read {2}the staged versions: npm wants the second factor/m);
  });

  it("the record in git has the form that the script reads", () => {
    const file = join(root, LOCK_FILE);
    const locks = readLocks(file);
    for (const [name, day] of Object.entries(locks)) assert.match(day, /^\d{4}-\d{2}-\d{2}$/, name);
    const { about } = JSON.parse(readFileSync(file, "utf8")) as { about: string };
    assert.equal((JSON.parse(lockTextWith(locks, first, "2026-12-30")) as { about: string }).about, about);
  });

  it("--lock writes each lock into the record, and a second start asks for no confirmation", async () => {
    const file = lockRecord("write", {});
    const answers: [string, Answer][] = [[`access set mfa=publish ${second}`, { code: 1 }], ["access set", {}]];
    const one = await start(answers, "--lock", "--lock-record", file, ...only);
    assert.equal(one.code, 1);
    assert.match(one.stderr, new RegExp(`1 packages are not locked: ${second}`));
    assert.deepEqual(Object.keys(readLocks(file)).sort(), [first, third].sort());
    const two = await start([["access set", {}]], "--lock", "--lock-record", file, ...only);
    assert.deepEqual([two.code, two.commands], [0, [`access set mfa=publish ${second}`]]);
    assert.deepEqual((await start([], "--lock", "--lock-record", file, ...only)).commands, []);
  });

  // At its prompt, npm reads Ctrl-C as a key: exit code 1, no signal, and this line in its log
  const prompt: Answer = { code: 1, log: "13 verbose stack Error: canceled\n14 error canceled\n" };
  const staged = JSON.stringify([first, second].map((packageName, id) => ({ id: `s${id}`, packageName, version: "1.0.0", status: "staged" })));
  const old = Object.values(OLD_TO_NEW).slice(0, 2).map((name) => `@procedures/${name}`).join(",");
  for (const [step, command, args, reads] of [
    ["--lock", "access set", only, []],
    ["--trust", "trust github", only, [["trust list", {}]]],
    ["--approve", "stage approve", only, [["stage list", { stdout: staged }]]],
    ["--deprecate-old", "deprecate", ["--only", old], []],
  ] as [string, string, string[], [string, Answer][]][]) {
    for (const [what, answer] of [["Ctrl-C at the npm prompt", prompt], ["a signal", { signal: "SIGINT" }]] as [string, Answer][]) {
      it(`${step}: ${what} stops the script, and the next package gets no command`, async () => {
        const record = step === "--lock" ? ["--lock-record", lockRecord("stop", {})] : [];
        const { code, stderr, commands } = await start([...reads, [command, answer]], step, ...record, ...args);
        assert.equal(commands.filter((line) => line.startsWith(command)).length, 1, commands.join("\n"));
        assert.equal(code, 130);
        assert.match(stderr, new RegExp(`Stopped by an interrupt\\. .*npm-bootstrap\\.ts ${step} `));
      });
    }
  }

  it("an interrupt keeps the locks that are done", async () => {
    const file = lockRecord("keep", {});
    const { code } = await start([[`access set mfa=publish ${second}`, prompt], ["access set", {}]], "--lock", "--lock-record", file, ...only);
    assert.deepEqual([code, Object.keys(readLocks(file))], [130, [first]]);
  });

  it("an interrupt of a quiet read stops the script too, and the text does not repeat a code", async () => {
    const { code, stderr, commands } = await start([["trust list", { signal: "SIGINT" }]], "--trust", "--otp", "123456", ...only);
    assert.deepEqual([code, commands.length], [130, 1]);
    assert.doesNotMatch(stderr, /123456/);
  });
});
