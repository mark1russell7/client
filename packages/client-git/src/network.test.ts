/**
 * The push and the fetch with a time limit (`network.ts`). At the limit the whole tree of git stops. The tests use no
 * network: the remote is a folder, or a program that sleeps.
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { git, useRepos } from "../test/repos.js";
import { GH_CREDENTIAL_ARGS, GIT_NETWORK_MS, gitTimeoutOf, isNetworkGit, networkArgs, outcomeOf, runNetworkGit, runNetworkGitSync } from "./network.js";

const LOCAL: readonly (readonly string[])[] = [["rev-parse", "HEAD"], ["commit-tree", "x"], ["update-ref", "refs/heads/main", "a", "b"], []];

describe("the arguments and the limit of a network command", () => {
  it("find a push and a fetch after the -c pairs", () => {
    expect(isNetworkGit([...GH_CREDENTIAL_ARGS, "push", "-q"])).toBe(true);
    expect(isNetworkGit([...GH_CREDENTIAL_ARGS, "fetch", "-q", "origin", "main"])).toBe(true);
    for (const args of LOCAL) expect(isNetworkGit([...GH_CREDENTIAL_ARGS, ...args])).toBe(false);
  });

  it("give a time limit to a push and a fetch, and none to a local command", () => {
    expect(gitTimeoutOf(["push", "-q", "origin", "a:refs/heads/main"])).toBe(GIT_NETWORK_MS);
    expect(gitTimeoutOf(["fetch", "-q", "origin", "main"])).toBe(GIT_NETWORK_MS);
    for (const args of LOCAL) expect(gitTimeoutOf(args)).toBeUndefined();
  });

  it("empty the helper list, then name the GitHub CLI helper, before each push or fetch", () => {
    expect(GH_CREDENTIAL_ARGS).toEqual(["-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential"]);
    expect(networkArgs(["push", "-q", "origin", "a:b"])).toEqual([...GH_CREDENTIAL_ARGS, "push", "-q", "origin", "a:b"]);
    // A caller that gives its own -c pairs first keeps them as they are
    expect(networkArgs(["-c", "x.y=z", "fetch"])).toEqual(["-c", "x.y=z", "fetch"]);
  });

  it("tell a start error, a time limit and an exit", () => {
    const failed = { exitCode: 1, stdout: "", stderr: "", success: false, duration: 0 };
    expect(outcomeOf(["push"], { ...failed, error: "spawn git ENOENT" })).toEqual({ started: false, ok: false, out: "spawn git ENOENT" });
    expect(outcomeOf(["push"], { ...failed, timedOut: true })).toEqual({ started: true, ok: false, out: `git push passed its time limit of ${GIT_NETWORK_MS / 1000} s` });
    expect(outcomeOf(["fetch"], { exitCode: 0, stdout: "a\n", stderr: "b\n", success: true, duration: 5 })).toEqual({ started: true, ok: true, out: "a\nb" });
  });
});

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

/** This function waits up to 10 s for a condition, and tells if it came true. */
const waitFor = async (check: () => boolean): Promise<boolean> => {
  for (let i = 0; i < 100 && !check(); i++) await new Promise((done) => setTimeout(done, 100));
  return check();
};

describe("a network command", () => {
  const repos = useRepos();

  it("gives the end of a push and of a fetch in both forms", async () => {
    git(repos.repo, "commit", "-q", "--allow-empty", "-m", "second");
    expect(await runNetworkGit({ root: repos.repo, args: ["push", "-q", "origin", "main"] })).toEqual({ started: true, ok: true, out: "" });
    expect(git(repos.origin, "rev-parse", "main")).toBe(git(repos.repo, "rev-parse", "main"));
    expect(runNetworkGitSync({ root: repos.repo, args: ["fetch", "-q", "origin", "main"] })).toEqual({ started: true, ok: true, out: "" });
    for (const outcome of [await runNetworkGit({ root: repos.repo, args: ["fetch", "origin", "none"] }), runNetworkGitSync({ root: repos.repo, args: ["fetch", "origin", "none"] })]) {
      expect(outcome).toMatchObject({ started: true, ok: false });
      expect(outcome.out).toContain("none");
    }
  });

  // The `ext::` remote helper of git starts a program as the remote: a grandchild of git. The program writes its pid and sleeps.
  const sleeping = (): { root: string; pidFile: string; args: string[] } => {
    const pidFile = join(repos.base, "pid.txt").replaceAll("\\", "/");
    const sleeper = join(repos.base, "sleeper.cjs").replaceAll("\\", "/");
    writeFileSync(sleeper, `require("node:fs").writeFileSync(${JSON.stringify(pidFile)}, String(process.pid)); setTimeout(() => {}, 60000);\n`);
    return { root: repos.repo, pidFile, args: ["-c", "protocol.ext.allow=always", "fetch", `ext::${process.execPath.replaceAll("\\", "/")} ${sleeper}`] };
  };
  const limit = { started: true, ok: false, out: "git fetch passed its time limit of 3 s" };

  it("stops its whole tree at the limit in the async form", async () => {
    const { root, pidFile, args } = sleeping();
    const run = runNetworkGit({ root, args }, 3_000);
    expect(await waitFor(() => existsSync(pidFile) && readFileSync(pidFile, "utf8") !== "")).toBe(true);
    const pid = Number(readFileSync(pidFile, "utf8"));
    expect(alive(pid)).toBe(true);
    expect(await run).toEqual(limit);
    expect(await waitFor(() => !alive(pid))).toBe(true);
  }, 30_000);

  it("stops its whole tree at the limit in the sync form, in a worker thread", async () => {
    const { root, pidFile, args } = sleeping();
    expect(runNetworkGitSync({ root, args }, 3_000)).toEqual(limit);
    const pid = Number(readFileSync(pidFile, "utf8"));
    expect(pid).toBeGreaterThan(0);
    expect(await waitFor(() => !alive(pid))).toBe(true);
  }, 30_000);
});

describe("the span of the sync form", () => {
  const repos = useRepos();
  const capture = captureTelemetry();
  const contexts = new AsyncLocalStorageContextManager();
  let unregister = (): void => {};
  beforeEach(() => {
    unregister = capture.register();
    context.setGlobalContextManager(contexts.enable());
  });
  afterEach(async () => {
    context.disable();
    unregister();
    await capture.reset();
  });
  afterAll(async () => {
    await capture.shutdown();
  });

  it("is a child of the active span, and git gets its trace context from it", async () => {
    // An alias that starts a shell prints the variable that git got
    git(repos.repo, "config", "alias.trace", "!printenv TRACEPARENT");
    const parent = trace.getTracer("test").startActiveSpan("parent", (span) => {
      const outcome = runNetworkGitSync({ root: repos.repo, args: ["trace"] });
      span.end();
      return { outcome, id: span.spanContext() };
    });
    const command = (await capture.spans()).find((span) => span.name !== "parent");
    expect(command?.parentSpanContext?.spanId).toBe(parent.id.spanId);
    expect(command?.attributes["process.exit.code"]).toBe(0);
    expect(parent.outcome.out).toBe(`00-${parent.id.traceId}-${command?.spanContext().spanId}-01`);
  });

  it("has an error and no path for a wrong exit", async () => {
    expect(runNetworkGitSync({ root: repos.repo, args: ["fetch", "origin", "none"] }).ok).toBe(false);
    const [span] = await capture.spans();
    expect(span?.attributes["error.type"]).toBeDefined();
    expect(span?.name).toBe("git fetch");
    expect(span?.status.message).toMatch(/^fatal: .*none/);
    // The path of the folder does not go to an attribute
    expect(JSON.stringify(span?.attributes)).not.toContain(repos.base);
  });
});
