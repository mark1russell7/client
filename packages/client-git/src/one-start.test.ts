/**
 * The rules of each start of git (`command.ts`): the language, the folder, the configuration of a person, the time limit, the
 * questions to a person and the credentials of a URL. Each rule is a test on real repositories, with the environment or the
 * configuration that made a fault.
 */

import { chmodSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { createServer, type AddressInfo, type Server } from "node:net";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { call, git, initRepo, useRepos } from "../test/repos.js";
import { askGit } from "./ask.js";
import { gitCommand, LOCAL_GIT_VARIABLES, OUTPUT_CONFIG } from "./command.js";
import { NO_PROMPT_ENV, runNetworkGit, runNetworkGitSync } from "./network.js";
import { underGitLimits } from "./procedures/git/limits.js";
import { GitError, git as runGit, gitFailure } from "./procedures/git/run.js";
import { pushRepo } from "./push-remote.js";
import { runGitSync } from "./sync.js";
import { hasUrlCredentials, withoutUrlCredentials } from "./url-credentials.js";

const repos = useRepos();

/** This function runs a step with variables in the environment of the process, and puts the environment back. */
async function withEnv<T>(env: Record<string, string>, step: () => T | Promise<T>): Promise<T> {
  const before = Object.keys(env).map((name) => [name, process.env[name]] as const);
  Object.assign(process.env, env);
  try {
    return await step();
  } finally {
    for (const [name, value] of before) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

const closing: Server[] = [];
const listen = async (server: Server): Promise<number> => {
  closing.push(server);
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return (server.address() as AddressInfo).port;
};
afterEach(async () => {
  for (const server of closing.splice(0)) await new Promise((done) => server.close(done));
});

describe("the data of one start", () => {
  it("has the language, no question and the output configuration, and the caller is stronger", () => {
    const start = gitCommand(["log"], { env: { GIT_EDITOR: "true" }, timeout: 5 });
    expect(start).toEqual({ args: [...OUTPUT_CONFIG, "log"], cwd: undefined, env: { LC_ALL: "C", GIT_TERMINAL_PROMPT: "0", GIT_EDITOR: "true" }, timeout: 5, maxOutputBytes: undefined });
    expect(gitCommand(["log"], { root: "/r" }).args.slice(0, 2)).toEqual(["-C", "/r"]);
    expect(gitCommand([], { cwd: "/r", env: { GIT_INDEX_FILE: "mine" } }).env).toMatchObject({ GIT_DIR: undefined, GIT_INDEX_FILE: "mine" });
  });

  it("removes each variable of `git rev-parse --local-env-vars` but the configuration of the host", () => {
    const listed = git(repos.repo, "rev-parse", "--local-env-vars").split("\n").filter((name) => name !== "");
    const host = ["GIT_CONFIG_COUNT", "GIT_CONFIG_PARAMETERS"];
    expect(listed.filter((name) => !host.includes(name) && !LOCAL_GIT_VARIABLES.includes(name))).toEqual([]);
  });
});

describe("the language", () => {
  it("is English for each runner, so a reader of words of git works on each computer", async () => {
    git(repos.repo, "config", "alias.words", "!printenv LC_ALL");
    await withEnv({ LC_ALL: "de_DE.UTF-8" }, async () => {
      expect(await runGit(["words"], { cwd: repos.repo })).toBe("C\n");
      expect(runGitSync(repos.repo, ["words"]).stdout.toString()).toBe("C\n");
      expect((await runNetworkGit({ root: repos.repo, args: ["words"] })).out).toBe("C");
    });
  });

  it("does not decide if git.stash.push made a stash", async () => {
    writeFileSync(join(repos.repo, "a.txt"), "two\n");
    expect(await call(["git", "stash", "push"], { cwd: repos.repo })).toMatchObject({ stashed: true, ref: "stash@{0}" });
    // The older stash is not the answer of a push with no change
    const second = await call<{ stashed: boolean; ref?: string }>(["git", "stash", "push"], { cwd: repos.repo });
    expect([second.stashed, second.ref]).toEqual([false, undefined]);
    expect(git(repos.repo, "stash", "list").trim().split("\n")).toHaveLength(1);
  });

  it("does not take the stash of a different worktree as the stash of this call", async () => {
    const { repo, base } = repos;
    const second = join(base, "worktree");
    git(repo, "worktree", "add", "-q", "--detach", second);
    writeFileSync(join(second, "a.txt"), "of the second worktree\n");
    // The first read of a push starts this filter: a push of the second worktree comes between the start and the end
    const other = join(base, "other.sh");
    writeFileSync(other, `#!/bin/sh\ncd "${second}" && env -u GIT_DIR -u GIT_INDEX_FILE -u GIT_WORK_TREE git -c core.fsmonitor=false stash push -q >/dev/null 2>&1\n`);
    chmodSync(other, 0o755);
    git(repo, "config", "core.fsmonitor", other);
    const answer = await call<{ stashed: boolean }>(["git", "stash", "push"], { cwd: repo });
    git(repo, "config", "--unset", "core.fsmonitor");
    expect(git(repo, "stash", "list").trim().split("\n")).toHaveLength(1);
    expect(answer.stashed).toBe(false);
  });
});

describe("the environment of a hook", () => {
  const other = (): string => join(repos.base, "second");
  const hook = (): Record<string, string> => ({ GIT_DIR: join(repos.repo, ".git"), GIT_WORK_TREE: repos.repo, GIT_INDEX_FILE: join(repos.repo, ".git", "index") });
  beforeEach(() => {
    initRepo(other());
    writeFileSync(join(other(), "b.txt"), "b\n");
    git(other(), "add", "b.txt");
    git(other(), "commit", "-q", "-m", "of the second");
    git(other(), "remote", "add", "origin", "https://github.com/acme/second.git");
  });

  it("does not move a call that names its folder", async () => {
    await withEnv(hook(), async () => {
      await call(["git", "tag", "add"], { name: "v1", cwd: other() });
      expect((await call<{ commits: { message: string }[] }>(["git", "log"], { cwd: other() })).commits.map((commit) => commit.message)).toEqual(["of the second"]);
      expect(await call(["git", "status"], { cwd: other() })).toMatchObject({ clean: true });
      expect(runGitSync(other(), ["log", "--format=%s"]).stdout.toString()).toBe("of the second\n");
      expect(await askGit(["log", "--format=%s"], { cwd: other() })).toEqual({ kind: "yes", text: "of the second\n" });
      expect(await pushRepo(other())).toBe("acme/second");
      expect((await runNetworkGit({ root: other(), args: ["log", "--format=%s"] })).out).toBe("of the second");
    });
    expect([git(repos.repo, "tag"), git(other(), "tag")]).toEqual(["", "v1\n"]);
  });

  it("stays for a caller that asks for it, and for a call with no folder", async () => {
    await withEnv(hook(), async () => {
      expect(await runGit(["log", "--format=%s"], { cwd: other(), keepGitEnv: true })).toBe("first\n");
      expect(await runGit(["log", "--format=%s"])).toBe("first\n");
    });
  });

  it("does not hide a repository that starts a program from a call without that right", async () => {
    git(repos.repo, "config", "diff.external", "a-program");
    const limited = (options: object) => underGitLimits({ effects: { writes: [] } }, ["git", "log"], () => runGit(["log", "--format=%s"], options));
    await withEnv(hook(), async () => {
      for (const options of [{}, { cwd: other(), keepGitEnv: true }]) await expect(limited(options)).rejects.toMatchObject({ code: "FORBIDDEN", reason: "effects-exceeded" });
      expect(await limited({ cwd: other() })).toBe("of the second\n");
      // One handler with the two forms: the answer for one repository is no answer for the other
      const both = underGitLimits({ effects: { writes: [] } }, ["git", "log"], async () => [await runGit(["log"], { cwd: other() }), await runGit(["log"], { cwd: other(), keepGitEnv: true })]);
      await expect(both).rejects.toMatchObject({ code: "FORBIDDEN" });
    });
  });
});

describe("the configuration of a person", () => {
  it("does not change the answer of a read", async () => {
    const { repo, base } = repos;
    writeFileSync(join(repo, ".gitattributes"), "*.txt diff=shout\n");
    writeFileSync(join(repo, "a.txt"), "one\ntwo\n");
    const lines = Array.from({ length: 30 }, (_, line) => (line % 5 === 0 ? "" : `line ${line}`));
    mkdirSync(join(repo, "sub"));
    writeFileSync(join(repo, "sub", "long.txt"), lines.join("\n"));
    git(repo, "add", ".");
    git(repo, "commit", "-q", "-m", "second");
    git(repo, "tag", "-a", "v1", "-m", "the first version");
    git(repo, "branch", "topic");
    writeFileSync(join(repo, "a.txt"), "three\n");
    git(repo, "stash", "push", "-q");
    writeFileSync(join(repo, "a.txt"), "four\n");
    git(repo, "add", "a.txt");
    writeFileSync(join(repo, "a.txt"), "five\n");
    // Two hunks with an empty line in the context, a rename and a file that git does not track
    writeFileSync(join(repo, "sub", "long.txt"), lines.with(6, "changed").with(16, "changed").join("\n"));
    git(repo, "mv", ".gitattributes", "sub/.gitattributes");
    writeFileSync(join(repo, "new.txt"), "new\n");

    const tool = join(base, "tool.sh");
    writeFileSync(tool, "#!/bin/sh\necho THE TOOL\n");
    chmodSync(tool, 0o755);
    const hostile = join(base, "hostile.gitconfig");
    writeFileSync(
      hostile,
      [
        "[color]\nui = always\nbranch = always\ndiff = always\nstatus = always",
        "[column]\nui = always\ntag = always\nbranch = always\nstatus = always",
        "[log]\nshowSignature = true\ndate = iso",
        "[status]\nshowUntrackedFiles = no\nrenames = false",
        `[gpg]\nprogram = ${tool}`,
        `[diff]\nnoprefix = true\nmnemonicPrefix = true\nexternal = ${tool}`,
        "srcPrefix = old/\ndstPrefix = new/\nrelative = true\ncontext = 1\ninterHunkContext = 9\nsuppressBlankEmpty = true\nalgorithm = patience\nrenames = false",
        `[diff "shout"]\ntextconv = ${tool}`,
        "",
      ].join("\n"),
    );
    const reads: readonly [string[], object][] = [
      [["git", "status"], {}],
      [["git", "isClean"], {}],
      [["git", "hasChanges"], {}],
      [["git", "log"], {}],
      [["git", "diff"], {}],
      [["git", "diff"], { staged: true }],
      [["git", "diff"], { cwd: join(repo, "sub") }],
      [["git", "diff"], { ref: "HEAD~1", stat: true }],
      [["git", "nameStatus"], { ref: "HEAD~1" }],
      [["git", "show"], {}],
      [["git", "show"], { path: "a.txt" }],
      [["git", "blame"], { path: "a.txt" }],
      [["git", "branch"], {}],
      [["git", "tag", "list"], {}],
      [["git", "stash", "list"], {}],
      [["git", "stash", "export"], {}],
      [["git", "worktree", "list"], {}],
      [["git", "revParse"], {}],
    ];
    const answers = async (): Promise<unknown[]> => {
      const found = [];
      for (const [path, input] of reads) found.push([path.join("."), await call(path, { cwd: repo, ...input })]);
      return found;
    };
    const usual = await answers();
    expect(await withEnv({ GIT_CONFIG_GLOBAL: hostile, GIT_EXTERNAL_DIFF: tool }, answers)).toEqual(usual);
    expect(JSON.stringify(usual)).toContain("--- a/a.txt");
    expect(JSON.stringify(usual[0])).toContain("new.txt");
  });
});

describe("the time limit of a network procedure", () => {
  it("ends a call to a server that accepts and is silent", async () => {
    const sockets = new Set<import("node:net").Socket>();
    const port = await listen(createServer((socket) => void sockets.add(socket.on("error", () => {}))));
    const url = `http://127.0.0.1:${port}/app.git`;
    git(repos.repo, "remote", "set-url", "origin", url);
    try {
      const inputs: [string[], object][] = [
        [["git", "fetch"], { cwd: repos.repo }],
        [["git", "pull"], { cwd: repos.repo }],
        [["git", "push"], { cwd: repos.repo }],
        [["git", "clone"], { url, dest: "copy", cwd: repos.base }],
      ];
      for (const [path, input] of inputs) await expect(call(path, { ...input, timeout: 700 })).rejects.toThrow(/passed its time limit of 700 ms/);
    } finally {
      for (const socket of sockets) socket.destroy();
    }
  }, 20_000);
});

describe("the credentials of a URL", () => {
  it("are found and removed, and the account of SSH stays", () => {
    const samples: readonly [string, string][] = [
      ["https://user:tok%40en@example.com/app.git", "https://example.com/app.git"],
      ["https://only-a-token@example.com/app.git", "https://example.com/app.git"],
      ["https://user:p@ss@example.com:8443/app.git", "https://example.com:8443/app.git"],
      ["ssh://git:pass@example.com/app.git", "ssh://git@example.com/app.git"],
    ];
    for (const [url, clean] of samples) expect([hasUrlCredentials(url), withoutUrlCredentials(url)]).toEqual([true, clean]);
    for (const url of ["https://example.com/app.git", "https://example.com/a@b.git", "git@example.com:team/app.git", "ssh://git@example.com/app.git", "/folder/app.git", "C:\\app"]) {
      expect([hasUrlCredentials(url), withoutUrlCredentials(url)]).toEqual([false, url]);
    }
  });

  it("are not in an error of git: not in its message and not in its fields", async () => {
    const port = await listen(createServer((socket) => void socket.on("error", () => {}).destroy()));
    const url = `http://user:s3cr%2Ft-token@127.0.0.1:${port}/app.git`;
    for (const [path, input] of [[["git", "clone"], { url, cwd: repos.base }], [["git", "fetch"], { remote: url, cwd: repos.repo }], [["git", "push"], { remote: url, cwd: repos.repo }]] as const) {
      const error = await call([...path], input).then(
        () => undefined,
        (reason: unknown) => reason as Error,
      );
      expect(error?.message).toContain("127.0.0.1");
      const all = `${error?.message} ${JSON.stringify(error)} ${JSON.stringify((error as { cause?: unknown }).cause ?? null)}`;
      expect(all).not.toMatch(/s3cr|t-token/);
    }
    const error = new GitError(["fetch", url], 128, `from ${url}`, "the server refused s3cr/t-token");
    expect([error.args, error.stdout, error.stderr]).toEqual([["fetch", `http://[secret]@127.0.0.1:${port}/app.git`], `from http://[secret]@127.0.0.1:${port}/app.git`, "the server refused [secret]"]);
    const failed = { exitCode: 1, stdout: "", stderr: `to ${url}`, success: false, aborted: false, timedOut: false, truncated: false, signal: "SIGKILL" };
    expect(gitFailure(["push"], failed).message).toBe(`The signal SIGKILL ended git push: to http://[secret]@127.0.0.1:${port}/app.git`);
  });

  it("are not in the text of a network command that failed", async () => {
    git(repos.repo, "config", "alias.leak", "!echo to https://user:s3cret@example.com/app.git; exit 1");
    expect(await runNetworkGit({ root: repos.repo, args: ["leak"] })).toEqual({ started: true, ok: false, out: "to https://[secret]@example.com/app.git" });
  });

  it("are a fact of git.remote, and a caller that stores the URL gets it without them", async () => {
    git(repos.repo, "remote", "set-url", "origin", "https://user:s3cret@example.com/app.git");
    expect(await call(["git", "remote"], { cwd: repos.repo })).toEqual({ name: "origin", url: "https://user:s3cret@example.com/app.git", hasCredentials: true });
    expect(await call(["git", "remote"], { cwd: repos.repo, credentials: false })).toEqual({ name: "origin", url: "https://example.com/app.git", hasCredentials: true });
    expect(await call(["git", "remote", "set"], { cwd: repos.repo, url: "https://example.com/b.git" })).toEqual({ name: "origin", url: "https://example.com/b.git" });
  });
});

describe("a network command with a wrong credential", () => {
  it("starts no program that asks for a password, and a procedure starts only the one of the host", async () => {
    const port = await listen(createHttpServer((_request, response) => response.writeHead(401, { "WWW-Authenticate": 'Basic realm="test"' }).end()));
    const asked = join(repos.base, "asked.txt");
    const program = join(repos.base, "ask.sh");
    writeFileSync(program, `#!/bin/sh\necho "$1" >> "${asked}"\necho x\n`);
    chmodSync(program, 0o755);
    git(repos.repo, "config", "core.askPass", program);
    const args = ["-c", "credential.helper=", "fetch", `http://127.0.0.1:${port}/app.git`];
    const outcome = await withEnv({ GIT_ASKPASS: program, SSH_ASKPASS: program }, () => runNetworkGit({ root: repos.repo, args }));
    expect(outcome).toMatchObject({ started: true, ok: false });
    expect(existsSync(asked)).toBe(false);
    expect(NO_PROMPT_ENV).toMatchObject({ GIT_TERMINAL_PROMPT: "0", GIT_ASKPASS: "", SSH_ASKPASS: "" });
    // The procedures keep the program of the host: a CI job gives its token with GIT_ASKPASS
    const fetch = withEnv({ GIT_ASKPASS: program, GIT_CONFIG_GLOBAL: join(repos.base, "none") }, () => call(["git", "fetch"], { remote: `http://127.0.0.1:${port}/app.git`, cwd: repos.repo }));
    await expect(fetch).rejects.toThrow(/Authentication failed/);
    expect(existsSync(asked)).toBe(true);
  });
});

describe("the worker of the blocking form", () => {
  const args = ["rev-parse", "HEAD"];

  it("has a fault of its own when its file is missing, and the call does not wait", () => {
    const workerFile = pathToFileURL(join(repos.base, "bundle", "network-worker.js"));
    const start = Date.now();
    const outcome = runNetworkGitSync({ root: repos.repo, args }, 20_000, { workerFile });
    expect(outcome).toMatchObject({ started: false, ok: false });
    expect(outcome.out).toContain("the file of its worker is missing");
    expect(Date.now() - start).toBeLessThan(5_000);
  });

  it("has a fault of its own when it does not load, and its error does not stop the process", async () => {
    mkdirSync(join(repos.base, "bundle"));
    const file = join(repos.base, "bundle", "network-worker.mjs");
    writeFileSync(file, 'throw new Error("no such module");\n');
    const outcome = runNetworkGitSync({ root: repos.repo, args }, 20_000, { workerFile: pathToFileURL(file), startMs: 1_500 });
    expect(outcome).toMatchObject({ started: false, ok: false });
    expect(outcome.out).toContain("its worker gave no sign of a start in 1.5 s");
    // An `error` event with no listener stops the process here
    await new Promise((done) => setTimeout(done, 200));
  });

  it("gives the answer of git when it starts", () => {
    expect(runNetworkGitSync({ root: repos.repo, args })).toEqual({ started: true, ok: true, out: git(repos.repo, "rev-parse", "HEAD").trim() });
  });
});
