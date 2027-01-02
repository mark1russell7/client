import { afterEach, describe, it, expect } from "vitest";
import { ProcedureRegistry, defineProcedure, outputSchema, type AnyProcedure } from "@procedures/client";
import { serverCreateProcedure, getPeer, type ServerCreateOutput } from "./server.create.js";

const cleanups: Array<() => Promise<unknown>> = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

const ping = defineProcedure({
  path: ["test", "ping"],
  input: outputSchema<unknown>(),
  output: outputSchema<unknown>(),
  metadata: { description: "ping", effects: { reads: [], writes: [] } },
  handler: () => "pong",
}) as AnyProcedure;

describe("server.create", () => {
  it("counts the procedures when autoRegister has its default (audit pass 2)", async () => {
    const registry = new ProcedureRegistry();
    registry.register(ping);
    const out = await serverCreateProcedure.handler!({ transports: [{ type: "local" }] }, { registry } as never) as { procedureCount: number; serverId: string };
    try {
      expect(out.procedureCount).toBe(1);
    } finally {
      await getPeer(out.serverId)?.stop();
    }
  });

  it("gives 0 when autoRegister is false", async () => {
    const registry = new ProcedureRegistry();
    registry.register(ping);
    const out = await serverCreateProcedure.handler!({ transports: [{ type: "local" }], autoRegister: false }, { registry } as never) as { procedureCount: number; serverId: string };
    try {
      expect(out.procedureCount).toBe(0);
    } finally {
      await getPeer(out.serverId)?.stop();
    }
  });

  describe("from a host with rules", () => {
    const hidden = defineProcedure({
      path: ["secret", "read"],
      input: outputSchema<unknown>(),
      output: outputSchema<unknown>(),
      metadata: { description: "hidden", effects: { reads: [], writes: [] } },
      handler: () => "hidden",
    }) as AnyProcedure;

    /** This function creates a peer on a free port, and gives the status of a call of it. */
    async function create(input: Record<string, unknown>, ctx: Record<string, unknown>) {
      const registry = new ProcedureRegistry();
      registry.register(ping);
      registry.register(hidden);
      const out = await serverCreateProcedure.handler!({ transports: [{ type: "http", port: 0 }], ...input }, { registry, ...ctx } as never) as ServerCreateOutput;
      cleanups.push(async () => getPeer(out.serverId)?.stop());
      const call = async (path: string, token?: string): Promise<number> =>
        (await fetch(`${out.endpoints[0]!.address}/${path}`, { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: "{}" })).status;
      return { out, call };
    }

    it("serves no procedure that the host of the caller hides", async () => {
      const { out, call } = await create({}, { expose: (path: readonly string[]) => path[0] === "test" });
      expect(await call("test/ping")).toBe(200);
      expect(await call("secret/read")).toBe(404);
      expect(out.procedureCount).toBe(1);
    });

    it("applies the rule of the input and the rule of the host together", async () => {
      const { call } = await create({ expose: ["secret.*"] }, { expose: (path: readonly string[]) => path[0] === "test" });
      expect(await call("test/ping")).toBe(404);
      expect(await call("secret/read")).toBe(404);
    });

    it("makes a token when the host authenticated the caller, and gives it in the output", async () => {
      const { out, call } = await create({}, { principal: { id: "token", via: "token" } });
      expect(out.token).toMatch(/^[\w-]{43}$/);
      expect(await call("test/ping")).toBe(401);
      expect(await call("test/ping", out.token)).toBe(200);
    });

    it("keeps the token of the input, and makes none for a call in the process", async () => {
      const given = await create({ token: "given" }, { principal: { id: "token", via: "token" } });
      expect(given.out.token).toBeUndefined();
      expect(await given.call("test/ping")).toBe(401);
      expect(await given.call("test/ping", "given")).toBe(200);
      const local = await create({}, {});
      expect(local.out.token).toBeUndefined();
      expect(await local.call("test/ping")).toBe(200);
    });
  });
});
