/** These tests examine the list reads with a fake REST client. They cover the pages, the login of a token and the repositories of an account. */

import { describe, expect, it } from "vitest";
import { accountRepositoriesList, extractViewerLogin, readAccountRepositories, readRestPages, readViewerLogin, REST_MOST_PAGES, REST_PAGE_SIZE } from "./lists.js";
import type { RestAnswer, RestClient, RestRequest } from "./rest.js";

const signal = new AbortController().signal;
const answer = (status: number, body: unknown): RestAnswer => ({ status, body, cached: false });
const items = (count: number, first = 0): number[] => Array.from({ length: count }, (_, index) => first + index);

function fake(answers: (request: RestRequest) => RestAnswer): { client: RestClient; requests: RestRequest[] } {
  const requests: RestRequest[] = [];
  const client: RestClient = {
    request: async (request, given) => {
      expect(given).toBe(signal);
      requests.push(request);
      return answers(request);
    },
    state: () => {
      throw new Error("The tests do not read the state.");
    },
  };
  return { client, requests };
}

/** This client gives a list of a length in pages, as GitHub does. Some lists of GitHub have a cap below the page size of the request. */
const list = (length: number, wrap: (page: number[]) => unknown = (page) => page, cap = Infinity): ReturnType<typeof fake> =>
  fake(({ query }) => {
    const size = Math.min(Number(query?.["per_page"]), cap);
    const start = (Number(query?.["page"]) - 1) * size;
    return answer(200, wrap(items(length).slice(start, start + size)));
  });

describe("the pages of a list", () => {
  it.each([[0, 1], [1, 1], [99, 1], [100, 2], [101, 2], [250, 3]])("a list of %i items is read whole, in %i requests", async (length, requests) => {
    const at = list(length);
    expect(await readRestPages(at.client, "/x", {}, signal)).toEqual(items(length));
    expect(at.requests).toHaveLength(requests);
  });

  it("sends the query of the caller with the page and the page size", async () => {
    const at = list(120);
    await readRestPages(at.client, "/repos/octo/app/actions/runs", { query: { status: "queued" } }, signal);
    expect(at.requests).toEqual([
      { method: "GET", path: "/repos/octo/app/actions/runs", query: { status: "queued", per_page: "100", page: "1" } },
      { method: "GET", path: "/repos/octo/app/actions/runs", query: { status: "queued", per_page: "100", page: "2" } },
    ]);
  });

  it("reads the list under a key", async () => {
    const at = list(130, (page) => ({ total_count: 130, secrets: page }));
    expect(await readRestPages(at.client, "/x", { key: "secrets" }, signal)).toEqual(items(130));
  });

  it.each([[0, 1], [29, 1], [30, 1], [31, 2], [75, 3]])("reads a list of %i items whole when GitHub gives 30 on a page, in %i requests", async (length, requests) => {
    const at = list(length, (page) => ({ total_count: length, secrets: page }), 30);
    expect(await readRestPages(at.client, "/x", { key: "secrets" }, signal)).toEqual(items(length));
    expect(at.requests).toHaveLength(requests);
  });

  it("gives a list with a count whole when its length is the limit of the pages, with no request for an empty page", async () => {
    const counted = (length: number) => list(length, (page) => ({ total_count: length, secrets: page }));
    const full = counted(200);
    expect(await readRestPages(full.client, "/x", { key: "secrets", mostPages: 2 }, signal)).toHaveLength(200);
    expect(full.requests).toHaveLength(2);
    expect(await readRestPages(counted(201).client, "/x", { key: "secrets", mostPages: 2 }, signal)).toBeUndefined();
  });

  it("gives undefined when GitHub counts more items than it lists", async () => {
    const at = list(40, (page) => ({ total_count: 2_000, workflow_runs: page }), 30);
    expect(await readRestPages(at.client, "/x", { key: "workflow_runs" }, signal)).toBeUndefined();
    expect(at.requests).toHaveLength(3);
  });

  it.each([
    ["a status that is not 200", () => answer(403, [])],
    ["a body with no list", () => answer(200, { message: "no" })],
    ["an empty body", () => answer(200, null)],
  ])("gives undefined for %s", async (_, first) => {
    expect(await readRestPages(fake(first).client, "/x", {}, signal)).toBeUndefined();
  });

  it("gives undefined, and not a part of the list, when a later page cannot be read", async () => {
    const at = fake(({ query }) => (query?.["page"] === "1" ? answer(200, items(100)) : answer(502, null)));
    expect(await readRestPages(at.client, "/x", {}, signal)).toBeUndefined();
    expect(at.requests).toHaveLength(2);
  });

  it("gives undefined for a body with the key of a different list", async () => {
    expect(await readRestPages(fake(() => answer(200, { variables: [] })).client, "/x", { key: "secrets" }, signal)).toBeUndefined();
    expect(await readRestPages(fake(() => answer(200, [])).client, "/x", { key: "secrets" }, signal)).toBeUndefined();
  });

  it("stops at the most pages, and gives undefined for a longer list", async () => {
    const long = list(REST_PAGE_SIZE * (REST_MOST_PAGES + 2));
    expect(await readRestPages(long.client, "/x", {}, signal)).toBeUndefined();
    expect(long.requests).toHaveLength(REST_MOST_PAGES);
    expect(await readRestPages(list(199).client, "/x", { mostPages: 2 }, signal)).toHaveLength(199);
    expect(await readRestPages(list(200).client, "/x", { mostPages: 2 }, signal)).toBeUndefined();
  });

  it("refuses options that are not valid before a request", async () => {
    const at = list(1);
    for (const mostPages of [0, -1, 1.5, Number.NaN]) await expect(readRestPages(at.client, "/x", { mostPages }, signal)).rejects.toThrow(RangeError);
    for (const query of [{ page: "2" }, { per_page: "10" }]) await expect(readRestPages(at.client, "/x", { query }, signal)).rejects.toThrow(TypeError);
    expect(at.requests).toEqual([]);
  });
});

describe("the login of a token", () => {
  it("reads the login", async () => {
    const at = fake(() => answer(200, { login: "octo", id: 1 }));
    expect(await readViewerLogin(at.client, signal)).toBe("octo");
    expect(at.requests).toEqual([{ method: "GET", path: "/user" }]);
  });

  it.each([answer(401, { login: "octo" }), answer(200, null), answer(200, {}), answer(200, { login: "" }), answer(200, { login: 7 })])("gives undefined for an answer with no login (%#)", (given) => {
    expect(extractViewerLogin(given)).toBeUndefined();
  });
});

describe("the repositories of an account", () => {
  it.each([
    [{ kind: "viewer" } as const, "all" as const, { path: "/user/repos", query: { affiliation: "owner" } }],
    [{ kind: "viewer" } as const, "private" as const, { path: "/user/repos", query: { affiliation: "owner", visibility: "private" } }],
    [{ kind: "organization", login: "lab" } as const, "all" as const, { path: "/orgs/lab/repos", query: {} }],
    [{ kind: "organization", login: "lab" } as const, "private" as const, { path: "/orgs/lab/repos", query: { type: "private" } }],
    [{ kind: "user", login: "octo" } as const, "public" as const, { path: "/users/octo/repos", query: { type: "owner" } }],
  ])("asks for the list of %j with the visibility %s", (owner, visibility, expected) => {
    expect(accountRepositoriesList(owner, visibility)).toEqual(expected);
  });

  it("refuses a login that leaves the endpoint, and the private repositories of a user", () => {
    for (const login of ["", "a/b", "..", "-a", "a--b", "a_b_c", "_a", "a_", "a-_b", "a".repeat(40), `${"a".repeat(36)}_lab`]) expect(() => accountRepositoriesList({ kind: "organization", login })).toThrow(RangeError);
    expect(() => accountRepositoriesList({ kind: "user", login: "octo" }, "private")).toThrow(/viewer/);
  });

  it("takes the login of a managed user, which ends with an underscore and the short name of its enterprise", () => {
    expect(accountRepositoriesList({ kind: "user", login: "mona-cat_octo" }).path).toBe("/users/mona-cat_octo/repos");
    expect(accountRepositoriesList({ kind: "user", login: `${"a".repeat(35)}_lab` }).path).toContain("_lab/");
  });

  it("gives each repository", async () => {
    const at = fake(() =>
      answer(200, [
        { id: 1, name: "site", full_name: "lab/site", private: true, archived: false, disabled: false },
        { id: 2, name: "old", full_name: "lab/old", private: false, archived: true, disabled: true },
        { id: 3, name: "short", full_name: "lab/short", private: false },
      ]),
    );
    expect(await readAccountRepositories(at.client, { kind: "organization", login: "lab" }, { visibility: "all" }, signal)).toEqual([
      { name: "site", fullName: "lab/site", private: true, archived: false, disabled: false },
      { name: "old", fullName: "lab/old", private: false, archived: true, disabled: true },
      { name: "short", fullName: "lab/short", private: false, archived: false, disabled: false },
    ]);
  });

  it.each([[null], [{ full_name: "lab/a", private: true }], [{ name: "a", private: true }], [{ name: "a", full_name: "lab/a" }], [{ name: "", full_name: "lab/a", private: true }]])(
    "gives undefined for a list with the item %j",
    async (item) => {
      expect(await readAccountRepositories(fake(() => answer(200, [item])).client, { kind: "viewer" }, {}, signal)).toBeUndefined();
    },
  );

  it("gives undefined for a list that it cannot read, and holds the most pages", async () => {
    expect(await readAccountRepositories(fake(() => answer(404, null)).client, { kind: "viewer" }, {}, signal)).toBeUndefined();
    const page = items(100).map((n) => ({ name: `r${n}`, full_name: `octo/r${n}`, private: false }));
    const at = fake(() => answer(200, page));
    expect(await readAccountRepositories(at.client, { kind: "viewer" }, { mostPages: 1 }, signal)).toBeUndefined();
    expect(at.requests).toHaveLength(1);
  });
});
