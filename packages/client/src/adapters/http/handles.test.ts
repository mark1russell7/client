/**
 * The handle scope of each HTTP call: a program opens an object, uses it and ends in one call. The
 * end of the call closes each object, so no object stays open after the response.
 */

import { afterEach, describe, expect, it } from "vitest";
import * as z from "zod";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Logger } from "../../logger.js";
import { handleModule } from "../../procedures/handle-procedures.js";
import { handleScopeOf, type HandleRef } from "../../procedures/handles.js";
import { createRegistry } from "../../procedures/module.js";
import type { AnyProcedure, ProcedureContext } from "../../procedures/types.js";
import { ProcedureServer } from "../../server/procedure-server.js";
import { procedureHandler, type ProcedureHandlerOptions } from "./server/handler.js";

let cleanups: Array<() => Promise<void> | void> = [];
afterEach(async () => {
  for (const cleanup of cleanups.reverse()) await cleanup();
  cleanups = [];
});

/** An object with a state, which knows if it is open. */
class Tally {
  count = 0;
  open = true;
  readonly name: string;
  constructor(name: string) {
    this.name = name;
  }
  close(): void {
    this.open = false;
    if (this.name === "stuck") throw new Error("the tally is stuck");
  }
}

const EFFECTS = { reads: ["handles"], writes: ["handles"] };
const REF = z.object({ handle: z.string() });

/** The procedures of a tally: `rows` keeps its own tally for its stream, and `lost` fails after its open. */
function proceduresOf(opened: Tally[]): AnyProcedure[] {
  const openIn = (ctx: ProcedureContext, name: string): HandleRef => {
    const tally = new Tally(name);
    opened.push(tally);
    return handleScopeOf(ctx).open("test.Tally", tally);
  };
  const make = (name: string, input: z.ZodType, output: z.ZodType, handler: (input: never, ctx: ProcedureContext) => unknown, more = {}): AnyProcedure =>
    ({ path: ["tally", name], input, output, metadata: { description: `This procedure is ${name}.`, effects: EFFECTS, ...more }, handler }) as unknown as AnyProcedure;
  async function* rowsOf(ctx: ProcedureContext, to: number): AsyncGenerator<boolean> {
    for (let row = 1; row <= to && ctx.signal?.aborted !== true; row++) {
      await new Promise((resolve) => setTimeout(resolve, 1));
      yield opened.at(-1)!.open;
    }
  }
  return [
    make("open", z.object({ name: z.string() }), REF, async (input: { name: string }, ctx) => openIn(ctx, input.name)),
    make("add", z.object({ tally: REF, by: z.number() }), z.number(), async (input: { tally: HandleRef; by: number }, ctx) => {
      const tally = handleScopeOf(ctx).get<Tally>(input.tally, "test.Tally");
      return (tally.count += input.by);
    }),
    make("lost", z.object({}), z.string(), async (_input, ctx) => {
      openIn(ctx, "lost");
      throw new Error("the work failed");
    }),
    make("rows", z.object({ to: z.number() }), z.boolean(), async (input: { to: number }, ctx) => {
      openIn(ctx, "rows");
      return rowsOf(ctx, input.to);
    }),
    make("endless", z.object({}), z.boolean(), async (_input, ctx) => {
      openIn(ctx, "endless");
      return rowsOf(ctx, Number.POSITIVE_INFINITY);
    }, { stream: { unbounded: true } }),
  ];
}

interface Line {
  readonly level: string;
  readonly message: string;
  readonly fields: Record<string, unknown>;
}

async function start(options: ProcedureHandlerOptions = {}) {
  const opened: Tally[] = [];
  const lines: Line[] = [];
  const logger: Logger = { log: (level, message, fields) => void lines.push({ level, message, fields: { ...fields } }) };
  const server = new ProcedureServer({ registry: createRegistry({ name: "tally", procedures: proceduresOf(opened), requires: [handleModule] }), logger });
  server.registerFromRegistry();
  const handler = procedureHandler(server, options);
  const http = createServer((req, res) => void handler(req, res));
  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", () => resolve()));
  cleanups.push(async () => {
    http.closeAllConnections();
    await new Promise<void>((resolve) => http.close(() => resolve()));
  });
  const base = `http://127.0.0.1:${(http.address() as AddressInfo).port}/api`;
  const post = (path: string, body: unknown, headers: Record<string, string> = {}, signal?: AbortSignal): Promise<Response> =>
    fetch(`${base}${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), ...(signal ? { signal } : {}) });
  return { opened, lines, post };
}

const NDJSON = { Accept: "application/x-ndjson" };
const step = (path: string, input: unknown, name?: string): unknown => ({ $proc: path.split("."), input, ...(name ? { $name: name } : {}) });
const chain = (...steps: unknown[]): unknown => ({ steps });
const isOpen = (opened: readonly Tally[]): boolean[] => opened.map((tally) => tally.open);

async function waitFor(check: () => boolean): Promise<void> {
  const end = Date.now() + 4000;
  while (!check()) {
    if (Date.now() > end) throw new Error("waitFor: the condition is not true");
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

describe("the handle scope of each HTTP call", () => {
  it("runs a chain that opens, uses and closes an object", async () => {
    const { opened, post } = await start();
    const response = await post("/client/chain", chain(
      step("tally.open", { name: "a" }, "t"),
      step("tally.add", { tally: { $ref: "t" }, by: 2 }),
      step("tally.add", { tally: { $ref: "t" }, by: 3 }, "sum"),
      step("handle.close", { handle: { $ref: "t.handle" } }),
      step("client.identity", { value: { $ref: "sum" } }),
    ));
    expect(await response.json()).toMatchObject({ final: 5, results: [{ handle: expect.stringMatching(/^h_/) }, 2, 5, { closed: true }, 5] });
    expect(isOpen(opened)).toEqual([false]);
  });

  it("closes the objects of a call that does not close them, before the response", async () => {
    const { opened, post } = await start();
    const response = await post("/client/chain", chain(step("tally.open", { name: "a" }, "t"), step("tally.add", { tally: { $ref: "t" }, by: 2 })));
    expect(await response.json()).toMatchObject({ final: 2 });
    expect(isOpen(opened)).toEqual([false]);
    await post("/tally/lost", {}).then((failed) => expect(failed.status).toBe(500));
    expect(isOpen(opened)).toEqual([false, false]);
  });

  it("refuses a handle of an earlier call, and the text tells what to do", async () => {
    const { post } = await start();
    const ref = await (await post("/tally/open", { name: "a" })).json();
    const response = await post("/tally/add", { tally: ref, by: 1 });
    expect(await response.json()).toMatchObject({ code: "VALIDATION_ERROR", error: expect.stringContaining("client.chain") });
  });

  it("keeps the objects of a stream open until its end, with NDJSON and without it", async () => {
    const { opened, post } = await start();
    const lines = (await (await post("/tally/rows", { to: 3 }, NDJSON)).text()).trim().split("\n").map((line) => JSON.parse(line) as { type: string; payload?: unknown });
    expect(lines.map((line) => line.payload ?? line.type)).toEqual([true, true, true, "done"]);
    expect(isOpen(opened)).toEqual([false]);
    expect(await (await post("/tally/rows", { to: 2 })).json()).toBe(true);
    expect(isOpen(opened)).toEqual([false, false]);
  });

  it("closes the objects of a stream that nobody reads, and of a stream that the client leaves", async () => {
    const { opened, post } = await start();
    // Without NDJSON, a stream without an end gets no read: only the return() of its iterator
    expect((await post("/tally/endless", {})).status).toBe(406);
    await waitFor(() => !opened[0]!.open);
    const leave = new AbortController();
    const response = await post("/tally/endless", {}, NDJSON, leave.signal);
    await response.body!.getReader().read();
    expect(opened[1]!.open).toBe(true);
    leave.abort();
    await waitFor(() => !opened[1]!.open);
  });

  it("gives each call of a batch a scope of its own", async () => {
    const { opened, post } = await start();
    const open = step("tally.open", { name: "a" }, "t");
    const response = await post("", {
      calls: [
        { id: "1", path: ["client", "chain"], input: chain(open, step("tally.add", { tally: { $ref: "t" }, by: 4 })) },
        { id: "2", path: ["client", "chain"], input: chain(open, step("handle.list", {})) },
        { id: "3", path: ["tally", "rows"], input: { to: 1 } },
      ],
    }, { ...NDJSON, "Procedures-Batch": "1" });
    const frames = (await response.text()).trim().split("\n").map((line) => (JSON.parse(line) as { payload?: { call: string; payload?: unknown } }).payload);
    expect(frames.find((frame) => frame?.call === "1")?.payload).toMatchObject({ final: 4 });
    expect(frames.find((frame) => frame?.call === "2")?.payload).toMatchObject({ final: { count: 1 } });
    expect(frames).toContainEqual({ call: "3", type: "item", seq: 1, payload: true });
    expect(isOpen(opened)).toEqual([false, false, false]);
  });

  it("writes a log record for an object that does not close, and the response stays", async () => {
    const { lines, post } = await start();
    expect((await post("/tally/open", { name: "stuck" })).status).toBe(200);
    expect(lines.filter((line) => line.level === "error")).toMatchObject([{ message: "A handle did not close", fields: { transport: "http", kind: "test.Tally" } }]);
  });

  it("takes the options of the scope, and `false` gives no scope", async () => {
    const limited = await start({ handles: { maxHandles: 1 } });
    const two = chain(step("tally.open", { name: "a" }), step("tally.open", { name: "b" }));
    expect(await (await limited.post("/client/chain", two)).json()).toMatchObject({ code: "RATE_LIMITED" });
    expect(isOpen(limited.opened)[0]).toBe(false);
    const none = await start({ handles: false });
    expect((await none.post("/tally/open", { name: "a" })).status).toBe(406);
  });
});
