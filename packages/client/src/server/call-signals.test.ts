/**
 * The signals of the calls of a server (roadmap O114). `AbortSignal.any` of Node.js 22 keeps a record of each joined
 * signal until its source goes. So a signal that lives as long as the server must not be a source for each call.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import * as z from "zod";
import { createProcedure } from "../procedures/define.js";
import { createRegistry } from "../procedures/module.js";
import { pathToMethod } from "./method.js";
import { ProcedureServer } from "./procedure-server.js";
import type { ServerRequest, ServerResponse } from "./types.js";

const effects = { reads: [], writes: [] };

/** This function gives a server with a quick call, a stream, and a call that waits for its abort. */
function subject() {
  const reasons: unknown[] = [];
  const registry = createRegistry({
    name: "signals",
    procedures: [
      createProcedure().path(["signals", "quick"]).input(z.object({})).output(z.string()).meta({ effects }).handler(async () => "ok").build(),
      createProcedure()
        .path(["signals", "items"])
        .input(z.object({}))
        .output(z.number())
        .meta({ effects })
        .handler(async function* () {
          yield 1;
          yield 2;
        } as never)
        .build(),
      createProcedure()
        .path(["signals", "wait"])
        .input(z.object({}))
        .output(z.string())
        .meta({ effects })
        .handler(async (_input, ctx) => {
          const signal = ctx.signal!;
          if (!signal.aborted) await new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve(), { once: true }));
          reasons.push(signal.reason);
          return "aborted";
        })
        .build(),
    ],
  });
  const server = new ProcedureServer({ registry, autoRegister: true });
  let id = 0;
  const call = (name: string, signal: AbortSignal): Promise<ServerResponse<unknown>> =>
    server.handle({ id: String(id++), method: pathToMethod(["signals", name]), payload: {}, metadata: {}, signal } as ServerRequest<unknown>);
  return { server, call, reasons };
}

afterEach(() => vi.restoreAllMocks());

describe("the signals of the calls of a server", () => {
  it("joins no signal that lives longer than its call", async () => {
    const { server, call } = subject();
    await server.start();
    const roots = new WeakMap<AbortSignal, readonly AbortSignal[]>();
    const joined = new Map<AbortSignal, number>();
    const any = AbortSignal.any.bind(AbortSignal);
    // As the engine: a joined signal has the sources of its sources
    const spy = vi.spyOn(AbortSignal, "any").mockImplementation((signals) => {
      const sources = [...signals].flatMap((signal) => roots.get(signal) ?? [signal]);
      for (const source of sources) joined.set(source, (joined.get(source) ?? 0) + 1);
      const result = any(signals);
      roots.set(result, sources);
      return result;
    });
    for (let n = 0; n < 20; n++) {
      expect((await call("quick", new AbortController().signal)).status.type).toBe("success");
      const { stream } = await call("items", new AbortController().signal);
      const items: unknown[] = [];
      for await (const item of stream!) items.push(item);
      expect(items).toHaveLength(2);
    }
    expect(spy).toHaveBeenCalled();
    // One call joins its own signals two times at most: for the call and for its stream
    expect(Math.max(...joined.values())).toBeLessThanOrEqual(2);
    await server.stop();
  });

  it("aborts a call in flight at the close, with the reason of the server", async () => {
    const { server, call, reasons } = subject();
    await server.start();
    const running = [call("wait", new AbortController().signal), call("wait", new AbortController().signal)];
    await vi.waitFor(() => expect(server.inFlight()).toBe(2));
    await server.close();
    await Promise.all(running);
    expect(reasons).toHaveLength(2);
    for (const reason of reasons) expect(reason).toMatchObject({ name: "AbortError" });
    // The server starts again, and a new call gets a signal that did not abort
    await server.start();
    const own = new AbortController();
    const next = call("wait", own.signal);
    await vi.waitFor(() => expect(server.inFlight()).toBe(1));
    expect(reasons).toHaveLength(2);
    own.abort(new Error("the caller stops"));
    await next;
    expect(reasons[2]).toMatchObject({ message: "the caller stops" });
    await server.stop();
  });
});
