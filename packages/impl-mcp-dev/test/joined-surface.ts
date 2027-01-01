/**
 * The tools of other servers on the one server, for the tests. `search.joined.json` has the paths and the
 * descriptions of the tools. This file makes a module file of the tools of `MCP_BUNDLES`, and it starts a
 * peer for the tools of `MCP_PEERS`. The answer of each tool is its key, so a test sees which tool got the call.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { trace } from "@opentelemetry/api";
import type { AnyProcedure, ProcedureModule } from "@procedures/client";
import type { PeerConfig } from "../src/config.js";
import { packageDir } from "./built-server.js";
import { startTestPeer, type TestPeer } from "./peer.js";

/** The measures of the search over a list of queries. */
export interface Floors {
  queries: number;
  hit1: number;
  hit5: number;
  mrr: number;
}

/** One golden query: a task in the words of a model, and the tools that answer it. */
export interface GoldenQuery {
  query: string;
  expect: string[];
  first: string | null;
}

/** The content of `search.joined.json`. */
export interface JoinedSurface {
  about: string;
  servers: { name: string; from: "module" | "peer"; tools: { key: string; description: string; taskSupport?: "optional" }[] }[];
  floors: Floors;
  bundleFloors: Floors;
  /** The queries of the bundle that lose their place in the first 5 hits: the rank now (null: not in the first 10), and the first hit. */
  bundleLost: { query: string; rank: number | null; first: string | null }[];
  queries: (GoldenQuery & { server: string })[];
}

/** The path of the golden file of the joined surface. */
export const joinedFile = join(packageDir, "search.joined.json");

/** The golden file of the joined surface. */
export const joined = JSON.parse(readFileSync(joinedFile, "utf8")) as JoinedSurface;

/** The source of a module file with no imports: its tools answer with their keys. */
function moduleSource(server: JoinedSurface["servers"][number]): string {
  return `
const any = { "~standard": { version: 1, vendor: "joined", validate: (value) => ({ value }) }, "~jsonSchema": { type: "object" } };
const tools = ${JSON.stringify(server.tools)};
export default {
  name: ${JSON.stringify(server.name)},
  procedures: tools.map(({ key, description }) => ({
    path: key.split("."), input: any, output: any, metadata: { description, effects: { reads: [], writes: [] } }, handler: () => ({ tool: key }),
  })),
};
`;
}

/** What the peers saw: the calls whose caller stopped, and the trace of each call. */
interface PeerRecord {
  readonly stopped: string[];
  readonly traces: { readonly key: string; readonly traceId: string | undefined }[];
}

/** The module of a peer. With the input `hold`, a tool waits until its caller stops. */
function peerModuleOf(server: JoinedSurface["servers"][number], record: PeerRecord): ProcedureModule {
  const any = { "~standard": { version: 1, vendor: "joined", validate: (value: unknown) => ({ value }) }, "~jsonSchema": { type: "object" } };
  return {
    name: server.name,
    procedures: server.tools.map(({ key, description, taskSupport }) => ({
      path: key.split("."),
      input: any,
      output: any,
      metadata: { description, effects: { reads: [server.name], writes: [] }, ...(taskSupport !== undefined ? { taskSupport } : {}) },
      handler: async (input: { hold?: boolean }, ctx: { signal?: AbortSignal }) => {
        const { signal } = ctx;
        record.traces.push({ key, traceId: trace.getActiveSpan()?.spanContext().traceId });
        if (input.hold === true && signal !== undefined) {
          await new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve(), { once: true }));
          record.stopped.push(key);
        }
        return { tool: key };
      },
    })) as unknown as AnyProcedure[],
  };
}

/** The entries of the one server for the joined surface. */
export interface JoinedServers extends PeerRecord {
  /** The module files for `MCP_BUNDLES`. */
  readonly files: string[];
  /** The entries for `MCP_PEERS`. */
  readonly peers: PeerConfig[];
  readonly close: () => Promise<void>;
}

/** This function writes the module files in the folder, and starts the peers. */
export async function startJoinedServers(folder: string): Promise<JoinedServers> {
  const files: string[] = [];
  const peers: PeerConfig[] = [];
  const running: TestPeer[] = [];
  const record: PeerRecord = { stopped: [], traces: [] };
  for (const server of joined.servers) {
    if (server.from === "module") {
      const file = join(folder, `${server.name}.mjs`);
      writeFileSync(file, moduleSource(server));
      files.push(file);
      continue;
    }
    const peer = await startTestPeer({ folder, name: server.name, module: peerModuleOf(server, record) });
    running.push(peer);
    peers.push({ name: server.name, source: peer.file });
  }
  const close = async (): Promise<void> => {
    await Promise.all(running.map((peer) => peer.close()));
  };
  return { files, peers, ...record, close };
}
