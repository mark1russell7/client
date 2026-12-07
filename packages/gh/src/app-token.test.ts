/**
 * These tests examine the installation token requests and extractors of a GitHub App with a fake REST client.
 */

import { describe, expect, it } from "vitest";
import {
  INSTALLATION_TOKEN_MAX_REPOSITORIES,
  createInstallationToken,
  extractInstallationId,
  extractInstallationToken,
  installationTokenGood,
  installationTokenRequest,
  repositoryInstallationRequest,
} from "./app-token.js";
import type { RestAnswer, RestClient, RestRequest } from "./rest.js";

const signal = new AbortController().signal;
const answer = (status: number, body: unknown): RestAnswer => ({ status, body, cached: false });
const tokenBody = (fields: Record<string, unknown> = {}): Record<string, unknown> => ({
  token: "ghs_test",
  expires_at: "2026-12-07T03:00:00Z",
  permissions: { contents: "write", pull_requests: "write" },
  repository_selection: "selected",
  repositories: [{ id: 1, name: "client", full_name: "octo/client" }],
  ...fields,
});

describe("installationTokenRequest", () => {
  it("gives a POST with the sorted, distinct repositories and the sorted permissions", () => {
    const request = installationTokenRequest({ installationId: 42, repositories: ["site", "client", "site"], permissions: { pull_requests: "write", contents: "read" } });
    expect(request).toEqual({
      method: "POST",
      path: "/app/installations/42/access_tokens",
      body: { repositories: ["client", "site"], permissions: { contents: "read", pull_requests: "write" } },
    });
    expect(JSON.stringify((request.body as { permissions: object }).permissions)).toBe('{"contents":"read","pull_requests":"write"}');
  });

  it("refuses a request with no repository or no permission, so a token never gets the whole installation", () => {
    expect(() => installationTokenRequest({ installationId: 1, repositories: [], permissions: { contents: "read" } })).toThrow(/at least one repository/);
    expect(() => installationTokenRequest({ installationId: 1, repositories: ["a"], permissions: {} })).toThrow(/at least one permission/);
  });

  it("refuses a bad id, a bad name, a bad access and too many repositories", () => {
    for (const installationId of [0, -1, 1.5, Number.NaN, 2 ** 60]) {
      expect(() => installationTokenRequest({ installationId, repositories: ["a"], permissions: { contents: "read" } })).toThrow(RangeError);
    }
    for (const name of ["", ".", "..", "a/b", "a b", "x".repeat(101)]) {
      expect(() => installationTokenRequest({ installationId: 1, repositories: [name], permissions: { contents: "read" } })).toThrow(/not a name of a repository/);
    }
    expect(() => installationTokenRequest({ installationId: 1, repositories: ["a"], permissions: { contents: "admin" as "read" } })).toThrow(/read or write/);
    expect(() => installationTokenRequest({ installationId: 1, repositories: ["a"], permissions: { Contents: "read" } })).toThrow(/read or write/);
    const many = Array.from({ length: INSTALLATION_TOKEN_MAX_REPOSITORIES + 1 }, (_, i) => `r${String(i)}`);
    expect(() => installationTokenRequest({ installationId: 1, repositories: many, permissions: { contents: "read" } })).toThrow(/at most 500/);
    expect(() => installationTokenRequest({ installationId: 1, repositories: many.slice(1), permissions: { contents: "read" } })).not.toThrow();
  });
});

describe("extractInstallationToken", () => {
  it("reads the token, its end, its permissions and its repositories", () => {
    expect(extractInstallationToken(answer(201, tokenBody()))).toEqual({
      token: "ghs_test",
      expiresAt: Date.parse("2026-12-07T03:00:00Z"),
      permissions: { contents: "write", pull_requests: "write" },
      repositories: ["client"],
    });
  });

  it("gives an empty list when GitHub gives no list of repositories, and no permissions when it gives none", () => {
    const token = extractInstallationToken(answer(201, tokenBody({ repositories: undefined, permissions: undefined })));
    expect(token?.repositories).toEqual([]);
    expect(token?.permissions).toEqual({});
  });

  it("gives undefined for an answer that is not a token", () => {
    const bad: [number, unknown][] = [
      [200, tokenBody()],
      [401, { message: "A JSON web token could not be decoded" }],
      [201, null],
      [201, []],
      [201, tokenBody({ token: "" })],
      [201, tokenBody({ token: 7 })],
      [201, tokenBody({ expires_at: "soon" })],
      [201, tokenBody({ expires_at: 1 })],
      [201, tokenBody({ permissions: { contents: "admin" } })],
      [201, tokenBody({ permissions: [] })],
      [201, tokenBody({ repositories: "client" })],
      [201, tokenBody({ repositories: [{ id: 1 }] })],
      [201, tokenBody({ repositories: [{ name: "a/b" }] })],
    ];
    for (const [status, body] of bad) expect(extractInstallationToken(answer(status, body))).toBeUndefined();
  });
});

describe("createInstallationToken", () => {
  it("sends the request with the client and reads the answer", async () => {
    const requests: RestRequest[] = [];
    const client: RestClient = {
      request: async (request) => {
        requests.push(request);
        return answer(201, tokenBody());
      },
      state: () => {
        throw new Error("The tests do not read the state.");
      },
    };
    const token = await createInstallationToken(client, { installationId: 7, repositories: ["client"], permissions: { contents: "write" } }, signal);
    expect(token?.token).toBe("ghs_test");
    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual(["POST /app/installations/7/access_tokens"]);
  });
});

describe("the installation of a repository", () => {
  it("gives the GET of the installation and reads its id", () => {
    expect(repositoryInstallationRequest("octo", "client")).toEqual({ method: "GET", path: "/repos/octo/client/installation" });
    expect(extractInstallationId(answer(200, { id: 99, account: { login: "octo" } }))).toBe(99);
  });

  it("refuses a bad owner or name, and gives undefined for an answer with no id", () => {
    expect(() => repositoryInstallationRequest("-octo", "client")).toThrow(/not a login/);
    expect(() => repositoryInstallationRequest("octo", "..")).toThrow(/not a name of a repository/);
    for (const [status, body] of [[404, { message: "Not Found" }], [200, {}], [200, { id: "99" }], [200, { id: 0 }], [200, null]] as [number, unknown][]) {
      expect(extractInstallationId(answer(status, body))).toBeUndefined();
    }
  });
});

describe("installationTokenGood", () => {
  it("is true only before the end minus the margin", () => {
    const token = { expiresAt: 1_000_000 };
    expect(installationTokenGood(token, 1_000_000 - 300_001)).toBe(true);
    expect(installationTokenGood(token, 1_000_000 - 300_000)).toBe(false);
    expect(installationTokenGood(token, 999_999, 0)).toBe(true);
    expect(installationTokenGood(token, 1_000_000, 0)).toBe(false);
  });
});
