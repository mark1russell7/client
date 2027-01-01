/**
 * The quality gate of the tool search. The golden queries of search.golden.json
 * are tasks in the words of a model. The test ranks each query over the tools of the dev-tools
 * server, as `search_tools` ranks them, and it holds three measures:
 * - hit1: the number of queries whose first hit is an expected tool;
 * - hit5: the number of queries with an expected tool in the first 5 hits;
 * - mrr: the mean of 1 / rank of the first expected hit in the first 10 hits (0 for no hit).
 *
 * The search is deterministic, so each measure is the same at each run. A drop under a floor
 * fails. A gain also fails, until the floors in search.golden.json record it: so the gate holds
 * each gain. To accept a change, start the test with UPDATE_SEARCH_FLOORS=1 and review the diff.
 *
 * The file also records the first hit of each query (`first`, or null for no hit). The measures can
 * stay the same when one query gets better and one gets worse, so a different first hit also fails.
 * Accept a different first hit only when it is better, and write the reason in the commit message.
 *
 * The second part holds the same measures for the joined surface: the one server with the tools of a
 * module file and of two running peers (search.joined.json). A session has no other server for these
 * tools, so a search must find them. The file also
 * names each query of the bundle that loses its place in the first 5 hits (`bundleLost`).
 */

import { afterAll, describe, it, expect, beforeAll } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { searchDocuments } from "@procedures/client";
import { toolSearchDocuments } from "@procedures/mcp-server";
import type { SearchDocument } from "@procedures/client";
import type { McpServerConfig } from "./config.js";
import { createDevToolsHost } from "./host.js";
import { packageDir } from "../test/built-server.js";
import { joined, joinedFile, startJoinedServers, type Floors, type GoldenQuery, type JoinedServers } from "../test/joined-surface.js";

const goldenFile = join(packageDir, "search.golden.json");

interface Golden {
  about: string;
  floors: Floors;
  queries: GoldenQuery[];
}

const config: McpServerConfig = {
  bundles: ["@procedures/bundle-mcp"],
  serverName: "test",
  serverVersion: "0",
  debug: false,
  toolTimeoutMs: 0,
};

const golden = JSON.parse(readFileSync(goldenFile, "utf8")) as Golden;
let documents: SearchDocument[];
let joinedDocuments: SearchDocument[];
let folder: string;
let servers: JoinedServers | undefined;

beforeAll(async () => {
  const host = await createDevToolsHost(config);
  documents = toolSearchDocuments(host.mcp.tools());
  folder = mkdtempSync(join(tmpdir(), "mcp-joined-"));
  servers = await startJoinedServers(folder);
  const joinedHost = await createDevToolsHost({ ...config, bundles: [...config.bundles, ...servers.files], peers: servers.peers });
  joinedDocuments = toolSearchDocuments(joinedHost.mcp.tools());
}, 60_000);

afterAll(async () => {
  await servers?.close();
  rmSync(folder, { recursive: true, force: true });
});

/** The rank (from 1) of the first expected tool in the first 10 hits of a query, or undefined. */
function rankOf(tools: readonly SearchDocument[], query: string, expected: readonly string[]): number | undefined {
  const index = searchDocuments(tools, query, { limit: 10 }).hits.findIndex((hit) => expected.includes(hit.name));
  return index === -1 ? undefined : index + 1;
}

/** The name of the first hit of a query, or null for a query with no hit. */
function firstOf(tools: readonly SearchDocument[], query: string): string | null {
  return searchDocuments(tools, query, { limit: 1 }).hits[0]?.name ?? null;
}

/** The three measures of a list of queries over some tools. It prints them, and each query not in the first 5. */
function measure(label: string, tools: readonly SearchDocument[], queries: readonly GoldenQuery[]): Floors {
  const ranks = queries.map((query) => ({ query: query.query, rank: rankOf(tools, query.query, query.expect) }));
  const measured: Floors = {
    queries: ranks.length,
    hit1: ranks.filter((entry) => entry.rank === 1).length,
    hit5: ranks.filter((entry) => entry.rank !== undefined && entry.rank <= 5).length,
    mrr: Math.round((ranks.reduce((sum, entry) => sum + (entry.rank === undefined ? 0 : 1 / entry.rank), 0) / ranks.length) * 1000) / 1000,
  };
  console.log(`${label}: hit1 ${measured.hit1} of ${measured.queries}, hit5 ${measured.hit5} of ${measured.queries}, mrr ${measured.mrr}`);
  const misses = ranks.filter((entry) => entry.rank === undefined || entry.rank > 5).map((entry) => `${entry.query} (${entry.rank ?? "no hit in 10"})`);
  console.log(`${label}: not in the first 5: ${misses.length === 0 ? "none" : misses.join("; ")}`);
  return measured;
}

/**
 * The queries of the bundle that have an expected tool in the first 5 hits of the bundle alone, and not
 * in the first 5 hits of the joined surface. `first` is the tool that takes the first place there.
 */
function lostQueries(): { query: string; rank: number | null; first: string | null }[] {
  const inFirst5 = (tools: readonly SearchDocument[], { query, expect: expected }: GoldenQuery): boolean => (rankOf(tools, query, expected) ?? Infinity) <= 5;
  return golden.queries.filter((query) => inFirst5(documents, query) && !inFirst5(joinedDocuments, query)).map(({ query, expect: expected }) => ({ query, rank: rankOf(joinedDocuments, query, expected) ?? null, first: firstOf(joinedDocuments, query) }));
}

/** The queries whose expected tool is not a tool of the server. */
function unknownTools(tools: readonly SearchDocument[], queries: readonly GoldenQuery[]): string[] {
  const names = new Set(tools.map((document) => document.name));
  return queries.flatMap((query) => query.expect.filter((name) => !names.has(name)));
}

const updates = process.env["UPDATE_SEARCH_FLOORS"] === "1";

describe("the quality of the tool search", () => {
  it("names only tools of the server in the golden set", () => {
    expect(unknownTools(documents, golden.queries), "these expected tools are not tools of the server").toEqual([]);
  });

  it("holds the floors of hit1, hit5 and mrr", () => {
    const measured = measure("search quality", documents, golden.queries);
    if (updates) {
      const queries = golden.queries.map((entry) => ({ ...entry, first: firstOf(documents, entry.query) }));
      writeFileSync(goldenFile, `${JSON.stringify({ ...golden, floors: measured, queries }, null, 2)}\n`);
      return;
    }
    expect(measured, "The search quality changed. Review the queries not in the first 5, then start the test with UPDATE_SEARCH_FLOORS=1").toEqual(golden.floors);
  });

  it.skipIf(updates)("gives the recorded first hit of each query", () => {
    const recorded = golden.queries.map(({ query, first }) => ({ query, first }));
    const now = golden.queries.map(({ query }) => ({ query, first: firstOf(documents, query) }));
    expect(now, "The first hit of a query changed. Accept it only when it is better: start the test with UPDATE_SEARCH_FLOORS=1").toEqual(recorded);
  });
});

describe("the quality of the tool search over the joined surface", () => {
  it("has a golden query for each server, and names only tools of the server", () => {
    expect([...new Set(joined.queries.map((query) => query.server))]).toEqual(joined.servers.map((server) => server.name));
    for (const { server, query, expect: expected } of joined.queries) {
      const keys = joined.servers.find((entry) => entry.name === server)!.tools.map((tool) => tool.key);
      expect(keys, query).toEqual(expect.arrayContaining(expected));
    }
    expect(unknownTools(joinedDocuments, joined.queries), "these expected tools are not tools of the server").toEqual([]);
  });

  it("holds the floors of the tools of the other servers, and of the tools of the bundle next to them", () => {
    const floors = measure("joined surface", joinedDocuments, joined.queries);
    const bundleFloors = measure("bundle in the joined surface", joinedDocuments, golden.queries);
    if (updates) {
      const queries = joined.queries.map((entry) => ({ ...entry, first: firstOf(joinedDocuments, entry.query) }));
      writeFileSync(joinedFile, `${JSON.stringify({ ...joined, floors, bundleFloors, bundleLost: lostQueries(), queries }, null, 2)}\n`);
      return;
    }
    expect({ floors, bundleFloors, bundleLost: lostQueries() }, "The search quality changed. Review the queries not in the first 5, then start the test with UPDATE_SEARCH_FLOORS=1").toEqual({
      floors: joined.floors,
      bundleFloors: joined.bundleFloors,
      bundleLost: joined.bundleLost,
    });
  });

  it.skipIf(updates)("gives the recorded first hit of each query", () => {
    const recorded = joined.queries.map(({ query, first }) => ({ query, first }));
    const now = joined.queries.map(({ query }) => ({ query, first: firstOf(joinedDocuments, query) }));
    expect(now, "The first hit of a query changed. Accept it only when it is better: start the test with UPDATE_SEARCH_FLOORS=1").toEqual(recorded);
  });
});
