/** The loop over the pages of a list, its telemetry, and the request and the answer of one page of the REST API. */
import { readFileSync } from "node:fs";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { SeverityNumber } from "@opentelemetry/api";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { accountRepositoriesList, extractAccountRepositories, extractRestPage, readAccountRepositories, restPageRequest } from "./lists.js";
import { readPages } from "./pages.js";
import type { RestAnswer } from "./rest.js";

const signal = new AbortController().signal;
const RECORDED = (JSON.parse(readFileSync(new URL("../test/fixtures/recorded-answers.json", import.meta.url), "utf8")) as { readonly repositories: { readonly owner: string; readonly answers: readonly (readonly unknown[])[] } }).repositories;
const ok = (body: unknown): RestAnswer => ({ status: 200, body, cached: false });

describe("the request and the answer of one page", () => {
  const list = { path: "/repos/octo/app/actions/secrets", query: { a: "b" }, key: "secrets" };

  it("have the page, the largest page size and the query of the list", () => {
    expect(restPageRequest(list, 3)).toEqual({ method: "GET", path: list.path, query: { a: "b", per_page: "100", page: "3" } });
    for (const page of [0, -1, 1.5, Number.NaN]) expect(() => restPageRequest(list, page)).toThrow(RangeError);
    expect(() => restPageRequest({ path: "/x", query: { per_page: "5" } }, 1)).toThrow(TypeError);
  });

  it("give the items and the number of the next page, which a short page does not have", () => {
    const full = Array.from({ length: 100 }, (_, i) => i);
    expect(extractRestPage(ok({ secrets: full }), list, 2)).toEqual({ items: full, next: 3 });
    expect(extractRestPage(ok({ secrets: [1] }), list, 2)).toEqual({ items: [1], next: undefined });
    expect(extractRestPage(ok([1]), list, 1)).toBeUndefined();
    expect(extractRestPage({ status: 404, body: [], cached: false }, { path: "/x" }, 1)).toBeUndefined();
  });
});

describe("the recorded repositories of an organization", () => {
  it("are all the pages, one time each", async () => {
    const paths: unknown[] = [];
    const client = {
      request: async ({ path, query }: { readonly path: string; readonly query?: Readonly<Record<string, string>> | undefined }): Promise<RestAnswer> => {
        paths.push([path, query]);
        return ok(RECORDED.answers[Number(query?.["page"]) - 1]);
      },
    };
    const repositories = await readAccountRepositories(client, { kind: "organization", login: RECORDED.owner }, { visibility: "public" }, signal);
    expect(paths).toEqual([1, 2, 3].map((page) => ["/orgs/denoland/repos", { type: "public", per_page: "100", page: String(page) }]));
    expect(repositories).toHaveLength(236);
    expect(new Set(repositories?.map((each) => each.fullName)).size).toBe(236);
    expect(repositories?.every((each) => each.fullName === `${RECORDED.owner}/${each.name}` && !each.private)).toBe(true);
    expect(extractAccountRepositories(RECORDED.answers.flat())).toEqual(repositories);
    expect(extractAccountRepositories([{ name: "a" }])).toBeUndefined();
    expect(accountRepositoriesList({ kind: "organization", login: RECORDED.owner }).path).toBe("/orgs/denoland/repos");
  });
});

describe("the telemetry of a list", () => {
  const capture = captureTelemetry();
  let stop: () => void;
  beforeEach(() => {
    stop = capture.register();
  });
  afterEach(async () => {
    stop();
    await capture.reset();
  });
  afterAll(async () => {
    await capture.shutdown();
  });
  const points = async () => (await capture.metricPoints()).map(({ name, attributes }) => [name, attributes]);

  it("is one point with the outcome, and one record for a list with no whole read", async () => {
    await readPages("checks", 1, 9, async (page: number) => ({ items: [page], next: page < 3 ? page + 1 : undefined }));
    expect(await points()).toEqual([["gh.list.reads", { "gh.list": "checks", "gh.outcome": "whole" }]]);
    expect(await capture.logRecords()).toEqual([]);
    await capture.reset();
    expect(await readPages("checks", 1, 2, async (page: number) => ({ items: [page], next: page + 1 }))).toBeUndefined();
    expect(await readPages("checks", 1, 2, async () => undefined)).toBeUndefined();
    expect((await points()).map(([, attributes]) => attributes)).toEqual([
      { "gh.list": "checks", "gh.outcome": "too-long" },
      { "gh.list": "checks", "gh.outcome": "unread" },
    ]);
    expect((await capture.logRecords()).map(({ severityNumber, body, attributes }) => [severityNumber, body, attributes])).toEqual([
      [SeverityNumber.WARN, "the list checks has no whole read: too-long", { "gh.list": "checks", "gh.outcome": "too-long", "gh.list.pages": 2 }],
      [SeverityNumber.WARN, "the list checks has no whole read: unread", { "gh.list": "checks", "gh.outcome": "unread", "gh.list.pages": 1 }],
    ]);
  });

  it("is a failed point for a read that throws, and the error goes to the caller", async () => {
    const error = new Error("a secret word");
    await expect(readPages("checks", 1, 2, () => Promise.reject(error))).rejects.toBe(error);
    expect((await points()).map(([, attributes]) => attributes)).toEqual([{ "gh.list": "checks", "gh.outcome": "failed" }]);
    expect(JSON.stringify((await capture.logRecords()).map(({ body, attributes }) => [body, attributes]))).not.toContain("secret word");
  });
});
