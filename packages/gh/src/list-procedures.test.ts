/** `gh.account.login`, `gh.account.repos` and `gh.commit.rollup` with a fake shell: the commands, the answers, the telemetry and the faults. */
import { readFileSync } from "node:fs";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { createRegistry, type ProcedurePath } from "@procedures/client";
import { captureCall, describeCallTelemetry } from "@procedures/client/testing";
import { fakeShell, type FakeShellResult } from "@procedures/shell/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ghModule } from "./module.js";

const RECORDED = JSON.parse(readFileSync(new URL("../test/fixtures/recorded-answers.json", import.meta.url), "utf8")) as {
  readonly rollupPages: { readonly repo: string; readonly sha: string; readonly answers: readonly unknown[] };
  readonly repositories: { readonly answers: readonly unknown[] };
};
const json = (value: unknown): FakeShellResult => ({ stdout: JSON.stringify(value) });
const argOf = (args: readonly string[], name: string): string | undefined => args.find((arg) => arg.startsWith(`${name}=`))?.slice(name.length + 1);

/** A fake `gh` with the recorded answers. */
function github(args: readonly string[] = []): FakeShellResult {
  if (args[1] === "/user") return json({ login: "octocat" });
  if (args[1] === "graphql") return json(RECORDED.rollupPages.answers[argOf(args, "after") === undefined ? 0 : 1]);
  if (args[1] === "/orgs/denoland/repos") return json(RECORDED.repositories.answers[Number(argOf(args, "page")) - 1]);
  if (args[1] === "/users/octocat/repos") return json([{ name: "a" }]);
  return { exitCode: 1, stderr: "gh: Not Found (HTTP 404)" };
}
const registry = () => createRegistry(fakeShell(({ args }) => github(args)).module, ghModule);
const register = () => void context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());

describe("the lists as procedures", () => {
  const capture = captureTelemetry();
  let stop: () => void;
  beforeAll(() => {
    register();
    stop = capture.register();
  });
  afterAll(async () => {
    stop();
    await capture.shutdown();
    context.disable();
  });
  const call = (path: ProcedurePath, input: unknown) => captureCall(capture, registry(), path, input);

  it("read all the pages of the checks of a commit", async () => {
    const { repo, sha } = RECORDED.rollupPages;
    const { output, points } = await call(["gh", "commit", "rollup"], { repo, sha });
    expect(output).toEqual({ sha, state: "FAILURE", github: "FAILURE", failed: ["github.event.pull_request.draft && 'The gates wait for ready' || 'Harness OK'"], total: 129 });
    expect(points.filter((point) => point.name === "gh.list.reads").map((point) => point.attributes)).toEqual([{ "gh.list": "checks of a commit", "gh.outcome": "whole" }]);
  });

  it("give an error, and not the red state of GitHub, when a check came between two pages", async () => {
    const { repo, sha } = RECORDED.rollupPages;
    const pages = RECORDED.rollupPages.answers.map((answer) => JSON.stringify(answer));
    const grown = [pages[0]!, pages[1]!.replaceAll('"totalCount":129', '"totalCount":130')];
    expect(grown[1]).not.toBe(pages[1]);
    const shell = fakeShell(({ args }) => ({ stdout: grown[argOf(args, "after") === undefined ? 0 : 1]! }));
    const { output, error } = await captureCall(capture, createRegistry(shell.module, ghModule), ["gh", "commit", "rollup"], { repo, sha });
    expect(output).toBeUndefined();
    expect(String(error)).toContain(`no whole list of the checks of ${sha}`);
  });

  it("name no user in a metric", async () => {
    const { points } = await call(["gh", "account", "repos"], { user: "octocat" });
    expect(points.find((point) => point.name === "gh.list.reads")?.attributes).toMatchObject({ "gh.list": "/users/{username}/repos" });
    expect(JSON.stringify(points)).not.toContain("octocat");
  });

  it("read all the repositories of an organization, and name no organization in a metric", async () => {
    const { output, points } = await call(["gh", "account", "repos"], { organization: "denoland", visibility: "public" });
    expect(output).toMatchObject({ total: 236 });
    expect(points.find((point) => point.name === "gh.list.reads")?.attributes).toEqual({ "gh.list": "/orgs/{org}/repos", "gh.outcome": "whole" });
    expect(JSON.stringify(points)).not.toContain("denoland");
  });

  it("give an error, and not a part, for a list that is not whole", async () => {
    expect(String((await call(["gh", "account", "repos"], { organization: "denoland", mostPages: 2 })).error)).toContain("no whole list");
    expect(String((await call(["gh", "account", "repos"], { user: "octocat" })).error)).toContain("no whole list");
    expect(String((await call(["gh", "account", "repos"], { user: "octocat", organization: "denoland" })).error)).toContain("not the two");
    expect(String((await call(["gh", "account", "repos"], { organization: "no--login" })).error)).toContain("a login of GitHub");
    expect(String((await call(["gh", "account", "repos"], {})).error)).toContain("HTTP 404");
  });
});

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "the lists of @procedures/gh",
    registry,
    registerContext: register,
    capture: captureTelemetry(),
    cases: [
      { path: ["gh", "account", "login"], input: {}, output: (output) => expect(output).toEqual({ login: "octocat" }) },
      { path: ["gh", "account", "repos"], input: { organization: "denoland" } },
      { path: ["gh", "commit", "rollup"], input: { repo: RECORDED.rollupPages.repo, sha: RECORDED.rollupPages.sha } },
    ],
  },
);
