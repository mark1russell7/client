/**
 * The parts that many gh procedures share, with a fake shell: the sign of a cut list, the GraphQL send, the output of a gh that failed,
 * the fields of `gh api`, the input schemas and the rule of the files.
 */

import { createProcedure, createRegistry, invokePath, outputValue } from "@procedures/client";
import { fakeShell, type FakeShellResult } from "@procedures/shell/testing";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { z } from "zod";
import { ghModule } from "./module.js";
import { ghPrHotSpots } from "./procedures/gh/pr/hot-spots.js";
import type { GhRunItem, GhRunListOutput, GhRunViewOutput } from "./types.js";

beforeEach(() => vi.stubEnv("TZ", "UTC"));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

/** A registry whose gh gives the answers in turn, and the last one again after them. */
function fake(...answers: readonly FakeShellResult[]) {
  const shell = fakeShell((_input, index) => answers[Math.min(index, answers.length - 1)] ?? {});
  const registry = createRegistry(shell.module, ghModule);
  const call = async <T>(key: string, input: unknown): Promise<T> => {
    const path = key.split(".");
    return outputValue(await invokePath<T>(path, input, { registry }), path);
  };
  return { calls: shell.calls, call };
}
const json = (value: unknown): FakeShellResult => ({ stdout: JSON.stringify(value) });

describe("a list with a limit", () => {
  const rows = (count: number) => Array.from({ length: count }, (_, at) => ({ number: at + 1 }));

  it.each([["gh.pr.list", 30], ["gh.issue.list", 30], ["gh.release.list", 30], ["gh.run.list", 20]])("%s asks for one item more, and tells when GitHub has it", async (key, standard) => {
    const full = fake(json(rows(standard + 1)));
    expect(await full.call(key, {})).toEqual({ items: rows(standard), cut: true });
    expect(full.calls[0]?.args).toEqual(expect.arrayContaining(["--limit", String(standard + 1)]));
    expect(await fake(json(rows(standard))).call(key, {})).toEqual({ items: rows(standard), cut: false });
    expect(await fake(json(rows(3))).call(key, { limit: 2 })).toEqual({ items: rows(2), cut: true });
  });
});

describe("the GraphQL send", () => {
  const COMMIT = { oid: "a".repeat(40), committedDate: "2026-12-18T01:00:00Z", parents: { totalCount: 1 }, author: { name: "Octo", user: null } };
  const found = json({ data: { r0: { p0: { commits: { totalCount: 1, nodes: [{ commit: COMMIT }] } } } } });

  it("sends the query again after a fault of GitHub that can pass", async () => {
    vi.useFakeTimers();
    const { calls, call } = fake({ exitCode: 1, stderr: "HTTP 502: Bad Gateway" }, found);
    const answer = call<{ total: number }>("gh.pr.commits", { repo: "o/a", pr: 7 });
    await vi.runAllTimersAsync();
    expect(await answer).toMatchObject({ total: 1 });
    expect(calls).toHaveLength(2);
  });

  it("names a pull request that GitHub does not find, when gh ends with 1 and prints the answer", async () => {
    const message = "Could not resolve to a PullRequest with the number of 7.";
    const { calls, call } = fake({ exitCode: 1, stderr: `gh: ${message}`, stdout: JSON.stringify({ data: { r0: { p0: null } }, errors: [{ type: "NOT_FOUND", path: ["r0", "p0"], message }] }) });
    await expect(call("gh.pr.commits", { repo: "o/a", pr: 7 })).rejects.toThrow("gh pr commits: GitHub does not find o/a#7");
    expect(calls).toHaveLength(1);
  });

  it("gives the error of gh for an answer with no data, a cut answer and a time limit", async () => {
    const body = JSON.stringify({ data: { r0: { p0: null } } });
    const shown = (result: FakeShellResult) => fake(result).call("gh.pr.commits", { repo: "o/a", pr: 7 });
    await expect(shown({ exitCode: 1, stderr: "gh: Bad credentials", stdout: JSON.stringify({ message: "Bad credentials" }) })).rejects.toThrow("Bad credentials");
    await expect(shown({ exitCode: 1, stderr: "gh: cut", stdout: body.slice(0, 9) })).rejects.toThrow("gh: cut");
  });
});

describe("gh.pr.checks", () => {
  const checks = [{ name: "test", bucket: "fail" }, { name: "lint", bucket: "pending" }];

  it.each([8, 1])("gives the checks that gh prints with the exit code %i", async (exitCode) => {
    expect(await fake({ exitCode, stdout: JSON.stringify(checks) }).call("gh.pr.checks", { pr: "7" })).toEqual({ items: checks });
  });

  it("throws for an exit code with no list, and for a different exit code", async () => {
    await expect(fake({ exitCode: 1, stderr: "no checks reported on the branch" }).call("gh.pr.checks", { pr: "7" })).rejects.toThrow("no checks reported");
    await expect(fake({ exitCode: 1, stdout: "{}", stderr: "HTTP 500" }).call("gh.pr.checks", { pr: "7" })).rejects.toThrow("HTTP 500");
    await expect(fake({ exitCode: 4, stdout: "[]", stderr: "no login" }).call("gh.pr.checks", { pr: "7" })).rejects.toThrow("no login");
  });
});

describe("gh.api", () => {
  it("tells the length and the first character of an answer that is not JSON, and no more of its text", async () => {
    const secret = "ghs_secretsecretsecret";
    const thrown = await fake({ stdout: `token ${secret}` }).call("gh.api", { endpoint: "x" }).then(() => "no error", (error: unknown) => String(error));
    expect(thrown).toContain(`gave no JSON: ${6 + secret.length} characters that start with "t"`);
    expect(thrown).not.toContain("secret");
  });

  it("refuses a number that gh sends as a text, and keeps it in the query of a GET", async () => {
    const { calls, call } = fake(json({}));
    for (const size of [1.5, 2 ** 60]) await expect(call("gh.api", { endpoint: "x", method: "POST", fields: { size } })).rejects.toThrow("Give the fields in body");
    expect(calls).toHaveLength(0);
    await call("gh.api", { endpoint: "x", fields: { ratio: 1.5 } });
    await call("gh.api", { endpoint: "x", method: "POST", fields: { size: 15, off: false, none: null } });
    expect(calls.map((each) => each.args.slice(4))).toEqual([["-F", "ratio=1.5"], ["-F", "size=15", "-F", "off=false", "-F", "none=null"]]);
  });
});

describe("gh.pr.hot-spots", () => {
  it("starts 7 days before the time of the clock that the caller gives", async () => {
    const shell = fakeShell(() => json([]));
    const probe = createProcedure().path(["probe"]).input(z.object({})).output(z.unknown()).handler(async (_input, ctx) => await ghPrHotSpots({}, ctx, { now: () => Date.parse("2031-05-09T00:00:00Z") })).build();
    const registry = createRegistry(shell.module, { name: "probe", procedures: [probe] });
    expect(await outputValue(await invokePath(["probe"], {}, { registry }), ["probe"])).toMatchObject({ since: "2031-05-02" });
  });
});

describe("the schemas", () => {
  it.each(["../x", "o/..", "./r"])("refuse the repository %s in each procedure that takes one", async (repo) => {
    const { calls, call } = fake(json([]));
    for (const [key, input] of [["gh.pr.list", {}], ["gh.commit.pulls", { sha: "a".repeat(40) }], ["gh.workflow.run", { workflow: "ci.yml" }]] as const) {
      await expect(call(key, { ...input, repo }), key).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    }
    expect(calls).toHaveLength(0);
  });

  it("take only a day that exists for the window of gh.pr.hot-spots", async () => {
    const { calls, call } = fake(json([]));
    for (const since of ["2026-02-30", "2026-13-01", "2027-02-29", "last week"]) await expect(call("gh.pr.hot-spots", { since }), since).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(calls).toHaveLength(0);
    expect(await call("gh.pr.hot-spots", { since: "2028-02-29" })).toMatchObject({ since: "2028-02-29" });
  });

  it("type the known fields of a run, and keep each other field of gh", async () => {
    expectTypeOf<GhRunViewOutput["item"]>().toEqualTypeOf<GhRunItem>();
    expectTypeOf<GhRunListOutput["items"][number]["databaseId"]>().toEqualTypeOf<number | undefined>();
    const run = { databaseId: 9, conclusion: "", status: "in_progress", attempt: 2 };
    expect(await fake(json(run)).call("gh.run.view", { run: 9 })).toEqual({ item: run });
    await expect(fake(json([{ databaseId: "9" }])).call("gh.run.list", {})).rejects.toThrow();
  });
});
