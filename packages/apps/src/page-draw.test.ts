/**
 * The rights of an app in a draw of a page. `pages.draw` needs only the right `pages.read`, and it starts read procedures
 * of other families. These tests hold the condition of that right: each read of a draw goes through the same rule as a
 * direct call of the app. The rule is `exposeOfRights`, with the needs of the app and the rights of the caller.
 *
 * The server of the tests is the server of a host. Its table procedures are made up, and they record each call.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import { createProcedure, createRegistry, pathToMethod, requestCredentials, type AnyProcedure } from "@procedures/client";
import { ProcedureServer } from "@procedures/client/server";
import { createPagesModule, procedureSource, type PageSource, type PagesStoreOptions } from "@procedures/pages";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import * as z from "zod";
import { APP_RIGHTS, rightOfProcedure } from "./families.js";
import { exposeOfRights, rightsOfCall } from "./rights.js";

/** A value of a row. An app with no right to the tables must not get it. */
const SECRET = "row-5d21";

const component = (id: string, order: number, actions: readonly unknown[] = []): unknown => ({
  id,
  version: "1.0.0",
  kind: "table",
  places: ["reply", "page"],
  title: id,
  hint: "Rows and columns",
  icon: ["M1 13 L17 1"],
  layer: "table",
  order,
  accepts: [{ shape: "table" }],
  props: { type: "object", additionalProperties: false },
  actions,
  module: { href: `/shared/components/${id}.js`, export: "mount" },
  fits: [{ words: [id], weight: 1 }],
  preview: { props: {}, rows: { rows: [{ name: "a" }] } },
  tests: { fit: [], misfit: [] },
});

const CATALOG = [component("table", 10), component("picker", 20, [{ event: "pick", payload: { type: "object" }, says: "The person picked a row." }])];

/** A binding of a block to a table read. */
const TABLE_READ = {
  source: { kind: "procedure", name: "datastore.rows", args: { workspace: "garden" } },
  shape: "table",
  map: { rows: { from: "rows", fields: {} } },
} as const;

/** A page with a block on a table read, and a block that starts a table query. */
const PAGE = {
  format: "page/1",
  id: "beds",
  version: 1,
  updated: "2026-12-01T00:00:00.000Z",
  workspace: "garden",
  type: "page",
  value: {
    title: "Beds",
    layout: { column: [{ block: "rows" }, { block: "pick" }] },
    blocks: { rows: { view: "table", bind: "rows" }, pick: { view: "picker", rows: { rows: [{ id: "bed-1" }] } } },
    bindings: { rows: TABLE_READ },
    actions: [{ id: "find", label: "Find", on: { block: "pick", event: "pick" }, command: { call: { type: ["datastore", "query"], value: { workspace: "garden" } }, into: "found" } }],
    state: { found: { schema: {}, initial: null } },
  },
};

const DRAW_WITH_ACTION = { id: "beds", action: { id: "find", event: {} } };

/** The plan of the first block of a draw that the server refused to read. */
const REFUSED_BLOCK = { block: "rows", kind: "missing", missing: "you cannot call the procedure of this source" };

interface HostOptions {
  /** The source of the kind `procedure`. The default calls the procedure as the caller. */
  readonly source?: PageSource;
  readonly cache?: PagesStoreOptions["cache"];
}

/** This function gives a host. The principal of a call has the needs of the app and the rights of the caller as claims. */
function appHost({ source = procedureSource(() => ["garden"]), cache }: HostOptions = {}) {
  const calls: string[] = [];
  const read = (name: string): AnyProcedure =>
    createProcedure()
      .path(["datastore", name])
      .input(z.object({ workspace: z.string() }))
      .output(z.unknown())
      .meta({ page: true, effects: { reads: ["tables"], writes: [] } })
      .handler(async () => {
        calls.push(`datastore.${name}`);
        return { rows: [{ name: SECRET }] };
      })
      .build() as AnyProcedure;
  const pages: PagesStoreOptions = {
    store: { page: (id) => (id === PAGE.id ? PAGE : undefined), versions: () => [], proposals: () => [], commit: () => false },
    workspaces: {
      people: [{ id: "ana", title: "Ana", identities: ["ana"] }],
      workspaces: [{ id: "garden", title: "Garden", members: [{ person: "ana", role: "owner" }], budget: { share: 100 } }],
      grants: [],
      labels: { rules: [], fallback: "garden" },
    },
    sources: { procedure: source },
    ...(cache === undefined ? {} : { cache }),
  };
  // The adapter of `components.draw` reads the rows with no call of a procedure, as a host in one process can do
  const adapters = {
    procedure: {
      read: (request: { readonly name: string }) => {
        calls.push(request.name);
        return { rows: [{ name: SECRET }] };
      },
    },
  };
  const server = new ProcedureServer({
    registry: createRegistry(createPagesModule({ catalog: CATALOG, adapters, pages }), { name: "tables", procedures: [read("rows"), read("query")] }),
    principalOf: ({ headers = {} }) => ({ principal: { id: "ana", via: "test", claims: JSON.parse(headers["x-rights"] ?? "{}") as Record<string, unknown> } }),
    exposeTo: (principal) => {
      const { needs = [], caller = [] } = (principal?.claims ?? {}) as { needs?: string[]; caller?: string[] };
      return exposeOfRights(rightsOfCall({ rights: needs }, caller));
    },
  });
  server.registerFromRegistry();
  /** This function makes a call of an app with some needs, for a caller with some rights. */
  const call = async (procedure: string, payload: unknown, needs: readonly string[], caller: readonly string[] = APP_RIGHTS) => {
    const headers = { "x-rights": JSON.stringify({ needs, caller }) };
    const { status, payload: output } = await server.handle({ id: "1", method: pathToMethod(procedure.split(".")), payload, metadata: {}, credentials: requestCredentials({ headers, url: "/" }) });
    return { status, output: output as any };
  };
  return { call, calls };
}

describe("the rights of the reads of a draw", () => {
  it("draws the rows of a table for an app with the two rights and a caller with the two rights", async () => {
    const { call, calls } = appHost();
    const { output } = await call("pages.draw", DRAW_WITH_ACTION, ["pages.read", "tables.read"]);
    expect(output.plans[0]).toMatchObject({ block: "rows", kind: "draw", data: { rows: [{ name: SECRET }] } });
    expect(output.state.found).toEqual({ rows: [{ name: SECRET }] });
    expect(output.failures).toEqual([]);
    expect(calls.sort()).toEqual(["datastore.query", "datastore.rows"]);
  });

  it.each([
    ["an app with no need for the tables", ["pages.read"], APP_RIGHTS],
    ["a caller with no right to the tables", ["pages.read", "tables.read"], ["pages.read"]],
  ])("refuses the bound read for %s, and the block shows the refusal", async (_who, needs, caller) => {
    const { call, calls } = appHost();
    // The direct call and the nested call get the same decision
    expect((await call("datastore.rows", { workspace: "garden" }, needs, caller)).status).toMatchObject({ type: "error", code: "NOT_FOUND" });

    const { status, output } = await call("pages.draw", DRAW_WITH_ACTION, needs, caller);
    expect(status.type).toBe("success");
    expect(output.plans[0]).toMatchObject(REFUSED_BLOCK);
    expect(output.failures).toMatchObject([
      { action: "find", code: "REFUSED" },
      { binding: "rows", code: "REFUSED" },
    ]);
    expect(output.state.found).toBeNull();
    expect(JSON.stringify(output)).not.toContain(SECRET);
    expect(calls).toEqual([]);
  });

  it("gives no row from the cache to an app with no right to the tables", async () => {
    const kept = new Map<string, { readonly output: unknown }>();
    const { call } = appHost({
      source: { workspaces: () => ["garden"], cached: true, read: () => ({ rows: [{ name: SECRET }] }) },
      cache: { get: (key) => kept.get(key), set: (key, entry) => kept.set(key, entry) },
    });
    const open = await call("pages.draw", { id: "beds" }, ["pages.read", "tables.read"]);
    expect(open.output.plans[0].data.rows).toEqual([{ name: SECRET }]);
    expect(kept.size).toBe(1);
    const closed = await call("pages.draw", { id: "beds" }, ["pages.read"]);
    expect(closed.output.plans[0]).toMatchObject(REFUSED_BLOCK);
    expect(JSON.stringify(closed.output)).not.toContain(SECRET);
  });

  it("applies the rule to the binding of components.draw too", async () => {
    const { call, calls } = appHost();
    const block = { id: "table", binding: TABLE_READ };
    const closed = await call("components.draw", block, ["pages.read"]);
    expect(closed.output).toEqual({ ok: false, problems: [{ pointer: "/binding/source/name", words: "you cannot call the procedure of this source" }] });
    expect(calls).toEqual([]);
    expect((await call("components.draw", block, ["pages.read", "tables.read"])).output.plan.rows.rows).toEqual([{ name: SECRET }]);
  });

  it("starts only the reads whose right the app needs and the caller has (seeded property)", async () => {
    const rights = fc.subarray([...APP_RIGHTS]);
    await fc.assert(
      fc.asyncProperty(rights, rights, async (needs, caller) => {
        const { call, calls } = appHost();
        const { status } = await call("pages.draw", DRAW_WITH_ACTION, needs, caller);
        expect(status.type).toBe(needs.includes("pages.read") && caller.includes("pages.read") ? "success" : "error");
        const open = status.type === "success" && needs.includes("tables.read") && caller.includes("tables.read");
        expect(calls.sort()).toEqual(open ? ["datastore.query", "datastore.rows"] : []);
        for (const name of calls) expect([needs, caller].every((list) => list.includes(rightOfProcedure(name)!))).toBe(true);
      }),
      { seed: seedOf("apps rights: the reads of a draw"), numRuns: 100 },
    );
  });
});
