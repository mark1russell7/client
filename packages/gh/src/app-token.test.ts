/**
 * These tests examine the installation token requests and extractors of a GitHub App with a fake REST client.
 */

import { describe, expect, it } from "vitest";
import {
  INSTALLATION_TOKEN_MAX_REPOSITORIES,
  InstallationTokenError,
  createInstallationToken,
  extractInstallationId,
  extractInstallationToken,
  installationTokenGood,
  installationTokenGrant,
  installationTokenRequest,
  repositoryInstallationRequest,
  requestInstallationToken,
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

  it("takes the access admin, which some permissions of GitHub have", () => {
    const permissions = { organization_projects: "admin", contents: "read" } as const;
    expect(installationTokenRequest({ installationId: 1, repositories: ["a"], permissions }).body).toMatchObject({ permissions });
    expect(extractInstallationToken(answer(201, tokenBody({ permissions })))?.permissions).toEqual(permissions);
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
    expect(() => installationTokenRequest({ installationId: 1, repositories: ["a"], permissions: { contents: "owner" as "read" } })).toThrow(/read, write or admin/);
    expect(() => installationTokenRequest({ installationId: 1, repositories: ["a"], permissions: { Contents: "read" } })).toThrow(/read, write or admin/);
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
      [201, tokenBody({ permissions: { contents: "owner" } })],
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

describe("requestInstallationToken and installationTokenGrant", () => {
  const input = { installationId: 7, repositories: ["client"], permissions: { contents: "write" } } as const;
  const clientOf = (next: (signal: AbortSignal) => Promise<RestAnswer>): RestClient => ({
    request: (_, given) => next(given),
    state: () => {
      throw new Error("The tests do not read the state.");
    },
  });

  it("gives the token of a good answer", async () => {
    expect((await requestInstallationToken(clientOf(async () => answer(201, tokenBody())), input, signal)).token).toBe("ghs_test");
  });

  it("throws an error with the status and the message of GitHub, in one short line", async () => {
    const refused = (status: number, body: unknown): Promise<unknown> => requestInstallationToken(clientOf(async () => answer(status, body)), input, signal).catch((error: unknown) => error);
    const error = await refused(422, { message: "The permissions requested\nare not granted to this installation." });
    expect(error).toBeInstanceOf(InstallationTokenError);
    expect(error).toMatchObject({ name: "InstallationTokenError", status: 422, reason: "The permissions requested are not granted to this installation." });
    expect(String(error)).toContain("HTTP 422: The permissions requested are not granted");
    expect(await refused(500, null)).toMatchObject({ status: 500, reason: undefined });
    expect(((await refused(403, { message: "x".repeat(900) })) as InstallationTokenError).reason).toHaveLength(200);
  });

  it("does not put a token that it cannot read into the error", async () => {
    const error = await requestInstallationToken(clientOf(async () => answer(201, tokenBody({ expires_at: "soon" }))), input, signal).catch((caught: unknown) => caught);
    expect(error).toMatchObject({ status: 201 });
    expect(JSON.stringify(error) + String(error)).not.toContain("ghs_test");
  });

  it("gives a token and the time of its last use for a token store, with the margin of the caller", async () => {
    const end = Date.parse("2026-12-07T03:00:00Z");
    const client = clientOf(async () => answer(201, tokenBody()));
    expect(await installationTokenGrant(client, input)()).toEqual({ token: "ghs_test", until: end - 300_000 });
    expect(await installationTokenGrant(client, input, { marginMs: 0 })(signal)).toEqual({ token: "ghs_test", until: end });
  });

  it("refuses a bad input before the first request, and sends the signal of the caller", async () => {
    let given: AbortSignal | undefined;
    const client = clientOf(async (one) => {
      given = one;
      return answer(201, tokenBody());
    });
    expect(() => installationTokenGrant(client, { ...input, repositories: [] })).toThrow(RangeError);
    for (const marginMs of [-1, Number.NaN]) expect(() => installationTokenGrant(client, input, { marginMs })).toThrow(RangeError);
    await installationTokenGrant(client, input)(AbortSignal.abort());
    expect(given?.aborted).toBe(true);
  });

  it("ends a request with no answer after the time limit", async () => {
    const client = clientOf((one) => new Promise((_, reject) => one.addEventListener("abort", () => reject(one.reason as Error), { once: true })));
    await expect(installationTokenGrant(client, input, { timeoutMs: 1 })()).rejects.toMatchObject({ name: "TimeoutError" });
  });
});

describe("the installation of a repository", () => {
  it("gives the GET of the installation and reads its id", () => {
    expect(repositoryInstallationRequest("octo", "client")).toEqual({ method: "GET", path: "/repos/octo/client/installation" });
    expect(repositoryInstallationRequest("octo_lab", "client").path).toBe("/repos/octo_lab/client/installation");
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
