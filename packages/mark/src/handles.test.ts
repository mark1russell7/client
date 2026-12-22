/**
 * The handle scope of a command of `mark`. A chain opens a database, uses it and closes it in one
 * command. The end of the command closes each object, also when the program does not close it.
 *
 * - The command `mark client chain` goes through the local face of the cold host.
 * - A program of `--json` runs on the registry of the host, with a scope of the command.
 * - The warm mode goes over HTTP to the CLI server, and the HTTP face gives the scope.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import type { DatabaseSync } from "node:sqlite";
import * as z from "zod";
import { fakeProcess } from "@mark1russell7/service/testing";
import { Client, createRegistry, handleScopeOf, LocalTransport, type AnyProcedure, type HandleRef, type ProcedureContext } from "@procedures/client";
import { runProcedureHost, type RunningHost } from "@procedures/server";
import { sqliteModule } from "@procedures/sqlite/module";
import { executeArgs, type CliContext } from "./cli.js";
import { cliServerConnection } from "./client-mode.js";
import { markHostOptions } from "./command.js";

const hosts: RunningHost[] = [];
afterEach(async () => {
  process.exitCode = 0;
  vi.restoreAllMocks();
  for (const running of hosts.splice(0)) {
    await running.life.shutdown("the test ended");
    await running.life.done;
  }
});

/** The context of a test, and the databases that its programs used: `probe.see` keeps each one. */
function contextOf(): { readonly context: CliContext; readonly seen: DatabaseSync[] } {
  const seen: DatabaseSync[] = [];
  const see = {
    path: ["probe", "see"],
    input: z.object({ db: z.object({ handle: z.string() }) }),
    output: z.string(),
    metadata: { description: "This procedure tells if a database is open.", effects: { reads: ["handles"], writes: [] } },
    handler: async (input: { db: HandleRef }, ctx: ProcedureContext) => {
      const db = handleScopeOf(ctx).get<DatabaseSync>(input.db);
      seen.push(db);
      return db.isOpen ? "the database is open" : "the database is closed";
    },
  } as unknown as AnyProcedure;
  const registry = createRegistry(sqliteModule, { name: "probe", procedures: [see] });
  const client = new Client({ transport: new LocalTransport({ registry }) }).useRegistry(registry);
  return { context: { client, procedures: registry.getAll(), registry, verbose: false }, seen };
}

/** The printed lines of a test. */
function capture(): () => string {
  const lines: string[] = [];
  const keep = (...args: unknown[]): void => void lines.push(args.map(String).join(" "));
  for (const name of ["log", "error", "warn"] as const) vi.spyOn(console, name).mockImplementation(keep);
  return () => lines.join("\n");
}

const db = { $ref: "db" };
const uses = [
  { $proc: ["sqlite", "openDatabase"], input: { path: ":memory:" }, $name: "db" },
  { $proc: ["probe", "see"], input: { db } },
];
const close = { $proc: ["handle", "close"], input: { handle: { $ref: "db.handle" } } };

describe("the handle scope of a command", () => {
  for (const [name, steps] of [["closes", [...uses, close]], ["does not close", uses]] as const) {
    it(`runs a chain that ${name} its database, and leaves none open`, async () => {
      const output = capture();
      for (const argv of [
        ["client", "chain", "--steps", JSON.stringify(steps)],
        ["--json", JSON.stringify({ $proc: ["client", "chain"], input: { steps } })],
      ]) {
        const { context, seen } = contextOf();
        const proc = fakeProcess();
        await executeArgs([...argv, "--local"], context, { run: { process: proc } });
        expect(proc.exits, `${argv[0]!}: ${output()}`).toEqual([0]);
        expect(output()).toContain("the database is open");
        expect(seen.map((database) => database.isOpen), argv[0]).toEqual([false]);
      }
    });
  }

  it("closes the database of a program of --json that fails", async () => {
    const output = capture();
    const { context, seen } = contextOf();
    const proc = fakeProcess();
    const program = { $proc: ["client", "chain"], input: { steps: [...uses, { $proc: ["client", "throw"], input: { message: "the work failed" } }] } };
    await executeArgs(["--json", JSON.stringify(program), "--local"], context, { run: { process: proc } });
    expect(proc.exits).toEqual([1]);
    expect(output()).toContain("the work failed");
    expect(seen.map((database) => database.isOpen)).toEqual([false]);
  });

  it("runs the chain on the CLI server in the warm mode", async () => {
    capture();
    const { context, seen } = contextOf();
    const token = "a-test-token";
    const options = await markHostOptions({ id: "warm-handles", registry: context.registry!, transports: [{ type: "http", port: 0, host: "127.0.0.1", basePath: "/api" }], token });
    const server = await runProcedureHost({ name: "mark-handles-test", mode: "background", host: options, run: { process: fakeProcess() } });
    hosts.push(server);
    const endpoint = server.host.info.endpoints().find((each) => each.type === "http")!.address;
    const connection = await cliServerConnection({ endpoint, token }, ["client", "chain"]);
    const result = await connection!.call({ steps: uses }, () => undefined);
    expect(result).toMatchObject({ success: true });
    expect(seen.map((database) => database.isOpen)).toEqual([false]);
  });
});
