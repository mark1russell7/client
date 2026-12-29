/**
 * A host of the workflow procedures for tests: a store in memory, a fake runner, and an MCP server over HTTP.
 *
 * The fake runner has the interface of the runner of `@mark1russell7/workflow-runner`, and it writes the same entries:
 * `start`, a `job-end` for each job and `end`. It calls no procedure. A test holds a job with `hold` and lets it go with
 * `release`, so no test waits for a time. As the real runner, it refuses a call from a workspace with no grant and a
 * document of a different workspace. Its only grant is the grant of a workspace on itself.
 */

import { createHash } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { SpanStatusCode, trace } from "@opentelemetry/api";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { ProcedureModule } from "@procedures/client";
import { createMcpHost, type McpHost } from "@procedures/mcp-server";
import { createWorkflowHostModule, createWorkflowModule, type HostRunner, type HostRunEnd, type HostRunEntry, type HostRunStart, type SavedWorkflow, type WorkflowServiceOptions, type WorkflowStore } from "../src/index.js";
import { CATALOG } from "./fixtures.js";

/** The scope of the spans of the fake runner. */
export const RUNNER_SCOPE = "test-runner";

/** One entry of the fake record. */
export type TestEntry = HostRunEntry & Readonly<Record<string, unknown>>;

/** This function gives a store in memory for each workspace. */
export function memoryStores(): (workspace: string) => WorkflowStore & { readonly saved: Map<string, SavedWorkflow> } {
  const stores = new Map<string, WorkflowStore & { readonly saved: Map<string, SavedWorkflow> }>();
  return (workspace) => {
    const known = stores.get(workspace);
    if (known !== undefined) return known;
    const saved = new Map<string, SavedWorkflow>();
    const store = {
      saved,
      list: async () => [...saved.values()],
      save: async (workflow: SavedWorkflow) => void saved.set(workflow.id, workflow),
      remove: async (id: string) => void saved.delete(id),
    };
    stores.set(workspace, store);
    return store;
  };
}

/** The end of a record: its last entry `end`. */
export const endOf = (entries: readonly TestEntry[]): HostRunEnd | undefined => entries.findLast((entry) => entry.type === "end") as HostRunEnd | undefined;

/** The fake runner and its controls. */
export interface TestRunner extends HostRunner {
  readonly records: { read(run: string): Promise<readonly TestEntry[]> };
  /** The count of the calls of `start`. */
  readonly starts: () => number;
  /** This function makes each run wait before the end of a job. */
  readonly hold: (job: string) => void;
  /** This function lets the runs go on. */
  readonly release: (job: string) => void;
}

/** The jobs of a document, each after the jobs that it needs. */
function jobsOf(doc: unknown): readonly string[] {
  const { jobs } = (doc as { value: { jobs: Record<string, { value: { needs?: readonly string[] } }> } }).value;
  const order: string[] = [];
  const visit = (id: string): void => {
    for (const need of jobs[id]?.value.needs ?? []) visit(need);
    if (!order.includes(id)) order.push(id);
  };
  Object.keys(jobs).forEach(visit);
  return order;
}

/** This function gives a fake runner. A job with the id of `fails` fails, and the run with it. */
export function testRunner({ fails }: { readonly fails?: string } = {}): TestRunner {
  const written = new Map<string, TestEntry[]>();
  const gates = new Map<string, PromiseWithResolvers<void>>();
  const tracer = trace.getTracer(RUNNER_SCOPE);
  let count = 0;
  const runIdOf: HostRunner["runIdOf"] = ({ doc, owner, trigger }) => createHash("sha256").update(JSON.stringify([doc, owner, trigger.kind, trigger.id])).digest("hex").slice(0, 16);
  return {
    runIdOf,
    records: { read: async (run) => [...(written.get(run) ?? [])] },
    starts: () => count,
    hold: (job) => void gates.set(job, Promise.withResolvers<void>()),
    release: (job) => gates.get(job)?.resolve(),
    start: (request) =>
      tracer.startActiveSpan("workflow.run", async (span) => {
        count += 1;
        const run = runIdOf(request);
        const entries: TestEntry[] = [];
        written.set(run, entries);
        const { doc, owner, trigger, document, inputs = {} } = request;
        entries.push({ type: "start", run, doc, owner, trigger, inputs, time: Date.now(), ...(document === undefined ? {} : { document }) } satisfies TestEntry & HostRunStart);
        const home = (doc as { value: { workspace?: unknown } }).value.workspace;
        const refusal = trigger.kind === "call" && trigger.caller !== owner ? `The caller ${String(trigger.caller)} cannot start a workflow of ${owner}.` : home !== owner ? "The document has a different workspace." : undefined;
        let status = refusal === undefined ? "succeeded" : "refused";
        for (const job of refusal === undefined ? jobsOf(doc) : []) {
          await tracer.startActiveSpan(`workflow.job ${job}`, async (own) => {
            await gates.get(job)?.promise;
            if (job === fails) status = "failed";
            entries.push({ type: "job-end", instance: job, status, time: Date.now() });
            own.end();
          });
          if (status === "failed") break;
        }
        const why = refusal ?? (status === "failed" ? `The job ${String(fails)} failed.` : "");
        entries.push({ type: "end", status, why, time: Date.now(), ...(status === "succeeded" ? { outputs: { given: inputs } } : {}) } satisfies TestEntry & HostRunEnd);
        if (status === "failed") span.setStatus({ code: SpanStatusCode.ERROR });
        span.end();
        return { run, status, why, entries };
      }),
  };
}

/** The rights of the tests: `writer` has each right, and `reader` can only read. A caller with no name has none. */
export const access: WorkflowServiceOptions["access"] = ({ access: right, workspace, principal }) => {
  const ok = principal?.id === "writer" || (principal?.id === "reader" && right === "read");
  return { ok, why: ok ? "" : `${principal?.id ?? "A caller with no name"} has no ${right} right on ${workspace}.` };
};

/** This function gives the two modules of a host with the workflow procedures. */
export function hostModules(options: Partial<WorkflowServiceOptions<TestEntry>> = {}, runner: TestRunner = testRunner()): ProcedureModule[] {
  return [createWorkflowModule({ catalog: CATALOG }), createWorkflowHostModule<TestEntry>({ store: memoryStores(), runner, records: runner.records, endOf, access, catalog: CATALOG, ...options })];
}

/** An MCP server on a port of this computer. */
export interface TestServer {
  readonly port: number;
  readonly host: McpHost;
  readonly stop: () => Promise<void>;
}

/** This function starts the MCP server of the modules over Streamable HTTP. The header `x-user` names the caller. */
export async function startServer(modules: ProcedureModule[]): Promise<TestServer> {
  const host = createMcpHost({
    modules,
    faces: { http: {} },
    policy: {
      principalOf: ({ headers }) => {
        const user = headers?.["x-user"];
        return user === undefined ? undefined : { principal: { id: user, via: "x-user" } };
      },
    },
  });
  await host.start();
  const listener = createServer((request, response) => {
    if (!host.handleHttp(request, response)) response.writeHead(404).end();
  });
  await new Promise<void>((resolve) => listener.listen(0, "127.0.0.1", resolve));
  return {
    port: (listener.address() as AddressInfo).port,
    host,
    stop: async () => {
      await new Promise<void>((resolve) => {
        listener.close(() => resolve());
        listener.closeAllConnections();
      });
      await host.stop();
    },
  };
}

/** The answer of a tool. */
export type Answer = Readonly<Record<string, unknown>> & { readonly ok: boolean; readonly why?: string; readonly code?: string };

/** An MCP client of one caller. */
export interface TestClient {
  readonly call: (tool: string, input: unknown, meta?: Record<string, unknown>) => Promise<Answer>;
  readonly tools: () => Promise<readonly { readonly name: string; readonly inputSchema: unknown }[]>;
  readonly close: () => Promise<void>;
}

/** This function connects an MCP client to a port, as a caller. */
export async function connect(port: number, user: string): Promise<TestClient> {
  const client = new McpClient({ name: "test", version: "0" });
  // The types of the SDK do not agree with exactOptionalPropertyTypes
  await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`), { requestInit: { headers: { "x-user": user } } }) as never);
  return {
    call: async (name, input, meta) => {
      const result = await client.callTool({ name, arguments: input as Record<string, unknown>, ...(meta === undefined ? {} : { _meta: meta }) });
      const [first] = result.content as readonly { readonly text: string }[];
      if (result.isError === true || first === undefined) throw new Error(JSON.stringify(result.content));
      // The output schema is a union, which MCP does not take as the schema of a structured answer. A model reads the text
      return JSON.parse(first.text) as Answer;
    },
    tools: async () => (await client.listTools()).tools,
    close: () => client.close(),
  };
}
