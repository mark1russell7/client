/** The tests of `apps.call` and `apps.callWrite`: the scope of the code of an app, its rights, its calls and its errors. */

import { appFamily, createAppRights } from "@procedures/access/app-rights";
import { createProcedure, narrowCapability, zodAdapter, type AnyProcedure, type ProcedureContext } from "@procedures/client";
import { describe, expect, it, vi } from "vitest";
import * as z from "zod";
import { HEALTH, HOST_PROCEDURES } from "../../test/code-samples.js";
import { STOCK } from "../../test/apps.js";
import { memoryAppStore, MODEL, testHost, type TestHost } from "../../test/engine.js";
import type { AppManifest } from "../types.js";
import { AppCodeError, AppScopeRefusal, createAppEngine, narrowedClient, procedureOfFactory, runAppProcedure, type AppCodeHost, type AppProcedureFactory } from "./index.js";

/** The app with a write: `health.reset` removes a workflow. */
const APP: AppManifest = {
  ...HEALTH,
  shapes: [...HEALTH.shapes, { name: "log", kind: "table", version: 1, stored: true }],
  operations: [...HEALTH.operations, { name: "health.reset", writes: ["log"] }],
  access: { roles: [{ name: "reader" }], grants: [{ role: "reader", operations: ["*"] }] },
  needs: { ...HEALTH.needs, rights: ["workflows.read", "workflows.write"] },
  procedures: [
    { name: "health.read", module: "parts/health.ts", export: "health", calls: ["workflows.list"] },
    { name: "health.reset", module: "parts/health.ts", export: "reset", calls: ["workflows.list", "workflows.remove"] },
  ],
};

type Handler = (input: any, ctx: ProcedureContext) => unknown;

/** This function gives the factory of a procedure with a handler. Its input has an optional `id`. */
const factoryOf =
  (handler: Handler): AppProcedureFactory =>
  ({ procedure, zodAdapter, z: zod }) =>
    procedure()
      .input(zodAdapter(zod.object({ id: zod.string().optional() })))
      .output(zodAdapter(zod.unknown()))
      .handler(handler as never)
      .build() as AnyProcedure;

/** The calls of the platform that a test saw: the name, the input and the caller. */
type Seen = [string, unknown, string | undefined][];

/** This function gives a host with a folder app, its code and two procedures of the platform. */
function hostOf(handler: Handler | AppCodeHost["load"], { app = APP, load = false, more = {} }: { readonly app?: AppManifest; readonly load?: boolean; readonly more?: Parameters<typeof testHost>[0] } = {}): TestHost & { readonly seen: Seen } {
  const seen: Seen = [];
  const code: AppCodeHost = { open: HOST_PROCEDURES, load: load ? (handler as AppCodeHost["load"]) : () => factoryOf(handler as Handler) };
  const host = testHost({ folders: (workspace) => (workspace === "garden" ? [app] : []), code, ...more });
  for (const name of ["list", "remove"]) {
    host.registry.register(
      createProcedure()
        .path(["workflows", name])
        .input(zodAdapter(z.unknown()))
        .output(zodAdapter(z.unknown()))
        .handler((async (input: unknown, ctx: ProcedureContext) => {
          seen.push([name, input, ctx.principal?.id]);
          return { items: 3 };
        }) as never)
        .build() as AnyProcedure,
    );
  }
  return { ...host, seen };
}

const read = { name: "health", operation: "health.read" };
const reset = { name: "health", operation: "health.reset" };

describe("the calls of the code of an app", () => {
  it("runs the procedure as the caller, in the workspace of the app", async () => {
    const host = hostOf(async (input: any, ctx: ProcedureContext) => ({ id: input.id, who: ctx.principal?.id, list: await ctx.client.call(["workflows", "list"], { q: 1 }) }));
    expect(await host.call("call", { ...read, input: { id: "a" } }, "cleo")).toEqual({ ok: true, output: { id: "a", who: "cleo", list: { items: 3 } } });
    expect(host.seen).toEqual([["list", { q: 1, workspace: "garden" }, "cleo"]]);
  });

  it("gives the last item of a stream", async () => {
    const host = hostOf(async function* (_input, ctx) {
      yield { done: 0 };
      yield await ctx.client.call(["workflows", "list"], {});
    } as Handler);
    expect(await host.call("call", { ...read, input: {} })).toEqual({ ok: true, output: { items: 3 } });
  });

  it.each([
    ["a procedure that the host does not open", ["workflows", "run"], {}],
    ["a procedure of no family", ["apps", "remove"], {}],
    ["a right that the app does not have", ["datastore", "rows"], {}],
    ["a write in a read", ["workflows", "remove"], {}],
    ["a different workspace", ["workflows", "list"], { workspace: "orchard" }],
  ])("refuses %s, also when the handler catches the refusal", async (_words, path, input) => {
    const other = (): never => {
      throw new Error("a different error");
    };
    for (const caught of [undefined, () => "hidden", other]) {
      const host = hostOf(async (_input: unknown, ctx: ProcedureContext) => {
        const call = ctx.client.call(path, input);
        return caught === undefined ? call : call.catch(caught);
      });
      expect(await host.call("call", { ...read, input: {} })).toMatchObject({ ok: false, code: "FORBIDDEN", problems: [{ pointer: "/operation", message: expect.stringContaining(`"${path.join(".")}"`) }] });
      expect(host.seen).toEqual([]);
    }
  });

  it("refuses a call that the manifest does not name for the procedure", async () => {
    const app: AppManifest = { ...APP, procedures: [APP.procedures![0]!, { ...APP.procedures![1]!, calls: ["workflows.remove"] }] };
    const host = hostOf((_input: unknown, ctx: ProcedureContext) => ctx.client.call(["workflows", "list"], {}), { app });
    expect(await host.call("callWrite", { ...reset, input: {} })).toMatchObject({ code: "FORBIDDEN", problems: [{ message: expect.stringContaining("does not name it") }] });
  });

  it("gives a write its write rights, and only to a caller who writes", async () => {
    const host = hostOf((_input: unknown, ctx: ProcedureContext) => ctx.client.call(["workflows", "remove"], { id: "x" }));
    expect(await host.call("callWrite", { ...reset, input: {} }, "ben")).toEqual({ ok: true, output: { items: 3 } });
    expect(host.seen).toEqual([["remove", { id: "x", workspace: "garden" }, "ben"]]);
    expect(await host.call("callWrite", { ...reset, input: {} }, "agent:ben")).toMatchObject({ ok: true });
    expect(await host.call("callWrite", { ...reset, input: {} }, "cleo")).toMatchObject({ ok: false, code: "FORBIDDEN", problems: [{ pointer: "/workspace" }] });
    for (const operation of ["call", "callWrite"]) expect(await host.call(operation, { ...reset, input: {} }, "dov"), operation).toMatchObject({ code: "NOT_FOUND", problems: [{ pointer: "/workspace" }] });
    expect(host.seen).toHaveLength(2);
  });

  it("runs a write only as a write, and a read only as a read", async () => {
    const host = hostOf(() => 1);
    expect(await host.call("call", reset)).toMatchObject({ code: "INVALID", problems: [{ pointer: "/operation" }] });
    expect(await host.call("callWrite", read)).toMatchObject({ code: "INVALID", problems: [{ pointer: "/operation" }] });
  });

  it("tells whose input is bad: that of the caller is a refusal, and that of the app is an error", async () => {
    const own = hostOf(() => 1);
    expect(await own.call("call", { ...read, input: { id: 3 } })).toMatchObject({ ok: false, code: "INVALID", problems: [{ pointer: "/input" }] });
    const app: AppManifest = { ...APP, procedures: [{ ...APP.procedures![0]!, calls: ["workflows.read"] }, APP.procedures![1]!] };
    const other = hostOf((_input: unknown, ctx: ProcedureContext) => ctx.client.call(["workflows", "read"], {}), { app });
    other.registry.register(createProcedure().path(["workflows", "read"]).input(zodAdapter(z.object({ id: z.string() }))).output(zodAdapter(z.unknown())).handler(async () => 1).build() as AnyProcedure);
    await expect(other.call("call", { ...read, input: {} })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("gives an error of the handler to the caller, and not as a refusal", async () => {
    const host = hostOf(() => {
      throw new RangeError("the handler failed");
    });
    await expect(host.call("call", { ...read, input: {} })).rejects.toThrow("the handler failed");
  });

  it("refuses bad code with the words for its author, and gives a failure of the host as an error with no words", async () => {
    const lost = hostOf(() => Promise.reject(new Error("no such file")), { load: true });
    await expect(lost.call("call", read)).rejects.toMatchObject({ code: "STORE_FAILED", message: expect.not.stringContaining("no such file") });
    const bad = hostOf(() => Promise.reject(new AppCodeError("The module parts/health.ts imports node:fs.")), { load: true });
    expect(await bad.call("call", read)).toEqual({ ok: false, code: "INVALID", problems: [{ pointer: "/operation", message: "The module parts/health.ts imports node:fs." }] });
    for (const made of [undefined, {}]) {
      const empty = hostOf(() => (() => made) as unknown as AppProcedureFactory, { load: true });
      expect(await empty.call("call", read)).toMatchObject({ ok: false, code: "INVALID", problems: [{ pointer: "/operation", message: expect.stringContaining("gives no procedure") }] });
    }
  });

  it("stops a handler that passes its time budget: the signal aborts, and its client sends no more calls", async () => {
    for (const [operation, input, retryable] of [["call", read, true], ["callWrite", reset, false]] as const) {
      let go = (): void => undefined;
      let later: Promise<unknown> | undefined;
      let signal: AbortSignal | undefined;
      const host = hostOf(
        async (_input: unknown, ctx: ProcedureContext) => {
          signal = ctx.signal;
          await new Promise<void>((resolve) => (go = resolve));
          later = ctx.client.call(["workflows", "list"], {});
          return later;
        },
        { more: { codeBudgetMs: 20 } },
      );
      await expect(host.call(operation, { ...input, input: {} })).rejects.toMatchObject({ code: "CODE_TIMEOUT", retryable });
      expect(signal?.aborted).toBe(true);
      go();
      await vi.waitFor(() => expect(later).toBeDefined());
      await expect(later).rejects.toMatchObject({ code: "CODE_TIMEOUT" });
      expect(host.seen).toEqual([]);
    }
    for (const codeBudgetMs of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) expect(() => hostOf(() => 1, { more: { codeBudgetMs } })).toThrow("codeBudgetMs");
  });

  it("sets the path of the procedure, so an app does not take the path of a different one", async () => {
    let path: unknown;
    const load = vi.fn<AppCodeHost["load"]>(() => (sdk) => {
      const made = factoryOf(() => 1)(sdk);
      path = made.path;
      return made;
    });
    const host = hostOf(load, { load: true });
    await host.call("call", { ...read, input: {} });
    expect(path).toEqual(["apps", "code"]);
    expect(load.mock.calls).toEqual([[{ workspace: "garden", name: "health" }, APP.procedures![0]]]);
  });

  it("refuses an app with no code, no such procedure, no grant or a problem, and a host with no code", async () => {
    const host = hostOf(() => 1);
    await host.call("save", { manifest: STOCK });
    expect(await host.call("call", { name: "stock", operation: "parts.low" })).toMatchObject({ code: "INVALID", problems: [{ pointer: "/name", message: expect.stringContaining("no code") }] });
    expect(await host.call("call", { name: "ghost", operation: "a" })).toMatchObject({ code: "NOT_FOUND", problems: [{ pointer: "/name" }] });
    expect(await host.call("call", { ...read, operation: "health.none" })).toMatchObject({ code: "NOT_FOUND", problems: [{ pointer: "/operation" }] });
    const { components: _shown, ...hidden } = APP;
    const closed = hostOf(() => 1, { app: { ...hidden, access: { roles: [{ name: "reader" }], grants: [{ role: "reader", operations: ["health.reset"] }] } } });
    expect(await closed.call("call", read)).toMatchObject({ code: "FORBIDDEN", problems: [{ pointer: "/operation", message: expect.stringContaining("grant") }] });
    const bad = hostOf(() => 1, { app: { ...APP, needs: { ...APP.needs, rights: [] } } });
    expect(await bad.call("call", read)).toMatchObject({ code: "INVALID", problems: [{ pointer: "/name" }] });
    const none = hostOf(() => 1, { more: { code: undefined } });
    expect(await none.call("call", read)).toMatchObject({ code: "FORBIDDEN", problems: [{ pointer: "", message: "This host runs no code of an app." }] });
  });

  it("does not start with a procedure in `open` that no family has", () => {
    const code: AppCodeHost = { open: new Set(["apps.remove"]), load: () => factoryOf(() => 1) };
    expect(() => createAppEngine({ store: memoryAppStore(), workspaces: MODEL, code })).toThrow(RangeError);
  });

  it("gives the handler the signal of the call. A capability refuses a handler that declares no effects", async () => {
    const scope = { workspace: "garden", rights: [], calls: [], open: HOST_PROCEDURES };
    const { signal } = new AbortController();
    const capability = narrowCapability(undefined, { effects: { reads: ["apps"], writes: [] } });
    const client = { call: vi.fn() } as never;
    const procedure = (effects?: { reads: string[]; writes: string[] }): AnyProcedure =>
      procedureOfFactory(({ procedure: start, z: zod, zodAdapter: adapter }) => {
        const made = start().input(adapter(zod.unknown())).output(adapter(zod.unknown()));
        return (effects === undefined ? made : made.meta({ effects })).handler((async (_input: unknown, ctx: ProcedureContext) => ctx.signal === signal) as never).build() as AnyProcedure;
      });
    expect(await runAppProcedure(procedure(), {}, scope, { client, signal })).toBe(true);
    await expect(runAppProcedure(procedure(), {}, scope, { client, signal, capability })).rejects.toMatchObject({ reason: "effects-undeclared" });
    expect(await runAppProcedure(procedure({ reads: ["apps"], writes: [] }), {}, scope, { client, signal, capability })).toBe(true);
    await expect(runAppProcedure(procedure({ reads: [], writes: ["apps"] }), {}, scope, { client, signal, capability })).rejects.toMatchObject({ reason: "effects-exceeded" });
  });

  it("opens a new procedure with the rights of the host, and not with the rights of this package", async () => {
    const call = vi.fn(async () => 7);
    const scope = { workspace: "garden", rights: ["beds.write"], calls: ["beds.water"], open: new Set(["beds.water"]) };
    const appRights = createAppRights([appFamily("beds", "Beds", { write: ["beds.water"] })]);
    expect(await narrowedClient({ call } as never, { ...scope, appRights }).call(["beds", "water"], {})).toBe(7);
    await expect(narrowedClient({ call } as never, scope).call(["beds", "water"], {})).rejects.toBeInstanceOf(AppScopeRefusal);
  });

  it("gives a client alone that tells each refusal and sends each good call", async () => {
    const call = vi.fn(async () => 7);
    const refused: AppScopeRefusal[] = [];
    const client = narrowedClient({ call } as never, { workspace: "garden", rights: ["workflows.read"], calls: ["workflows.list"], open: HOST_PROCEDURES }, (one) => void refused.push(one));
    expect(await client.call(["workflows", "list"], { workspace: "garden" }, { timeout: 5 } as never)).toBe(7);
    expect(await client.call(["workflows", "list"], undefined)).toBe(7);
    expect(call.mock.calls).toEqual([
      [["workflows", "list"], { workspace: "garden" }, { timeout: 5 }],
      [["workflows", "list"], { workspace: "garden" }, undefined],
    ]);
    await expect(client.call(["workflows", "remove"], {})).rejects.toBeInstanceOf(AppScopeRefusal);
    expect(refused).toMatchObject([{ code: "FORBIDDEN", retryable: false, procedure: "workflows.remove" }]);
    expect(client).not.toHaveProperty("stream");
    await expect(narrowedClient({ call } as never, { workspace: "garden", rights: [], calls: [], open: HOST_PROCEDURES }).call(["workflows", "list"], {})).rejects.toThrow(/outside its needs/);
  });
});
