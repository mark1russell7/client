/**
 * The made-up pages of the tests: a store in memory, a model of workspaces, a page and the procedures that it reads.
 *
 * The page `garden` is in the workspace `garden`. A grant lets that workspace read `weather`, and no grant lets it read
 * `orchard`. The reader `ana` reads `garden`, `weather` and `orchard`. The reader `ben` reads only `garden`.
 */

import { z } from "zod";
import type { WorkspaceModel } from "@procedures/access/workspaces";
import { createProcedure, createRegistry, defineModule, invokePath, outputValue, type AnyProcedure, type Principal, type ProcedureRegistry } from "@procedures/client";
import { diffValues, emptyValue, type PageValue, type StoredPage } from "@mark1russell7/render-page";
import { versionId } from "@mark1russell7/coeval/versions";
import type { ComponentRecord } from "@mark1russell7/splay/catalog";
import { CATALOG, TABLE } from "./catalog.js";
import { createPagesModule, type PagesHostOptions } from "../src/module.js";
import { procedureSource } from "../src/page-sources.js";
import type { PageProposal, PageStore, PageVersion, PageWrite } from "../src/page-store.js";
import type { PagesStoreOptions } from "../src/pages.js";

/** A table that emits the event `pick`. */
export const PICKER: ComponentRecord = { ...TABLE, id: "picker", title: "Picker", order: 40, actions: [{ event: "pick", payload: { type: "object" }, says: "The person picked a row." }] };

/** The catalog of the pages. */
export const PAGE_CATALOG: readonly ComponentRecord[] = [...CATALOG, PICKER];

const member = (person: string, role: "owner" | "member" | "reader" = "member") => ({ person, role });
const person = (id: string) => ({ id, title: id, identities: [id] });

/** The model of the workspaces of the tests. */
export const MODEL: WorkspaceModel = {
  people: ["ana", "ben", "cleo", "dov"].map(person),
  workspaces: [
    { id: "garden", title: "Garden", members: [member("ana", "owner"), member("ben"), member("cleo", "reader")], budget: { share: 40 } },
    { id: "weather", title: "Weather", members: [member("ana")], budget: { share: 30 } },
    { id: "orchard", title: "Orchard", members: [member("ana"), member("dov")], budget: { share: 30 } },
  ],
  grants: [{ from: "garden", to: "weather", access: ["read"] }],
  labels: { rules: [], fallback: "orchard" },
};

/** The principal of a person of the model. */
export const as = (id: string): Principal => ({ id, via: "test" });

/** This function gives a binding of the procedure `rows.read` on the rows of one workspace. */
export const rowsOf = (workspace: string): PageValue["bindings"][string] => ({
  source: { kind: "procedure", name: "rows.read", args: { workspace } },
  shape: "table",
  map: { rows: { from: "rows", fields: {} } },
});

/** The value of the page `garden`: a table of each workspace, a picker, and two actions. */
export const GARDEN: PageValue = {
  title: "Garden",
  layout: { column: [{ block: "own" }, { block: "rain" }, { block: "trees" }, { block: "pick" }] },
  blocks: {
    own: { view: "table", bind: "own" },
    rain: { view: "table", bind: "rain" },
    trees: { view: "table", bind: "trees" },
    pick: { view: "picker", rows: { rows: [{ id: "bed-1" }] } },
  },
  bindings: { own: rowsOf("garden"), rain: rowsOf("weather"), trees: rowsOf("orchard") },
  actions: [
    { id: "count", label: "Count the rows", on: { block: "pick", event: "pick" }, command: { call: { type: ["rows", "count"], value: { workspace: "garden" } }, into: "count" } },
    { id: "count-trees", label: "Count the trees", on: { block: "pick", event: "pick" }, command: { call: { type: ["rows", "count"], value: { workspace: "orchard" } }, into: "count" } },
    { id: "choose", label: "Choose a bed", on: { block: "pick", event: "pick" }, command: { set: "bed", value: { type: "ref", value: ["event", "id"] } } },
  ],
  state: { count: { schema: { type: "integer", minimum: 0 }, initial: 0 }, bed: { schema: { type: ["string", "null"] }, initial: null, keep: "link" } },
};

/** The time of the first version. */
export const FIRST = "2026-12-01T00:00:00.000Z";

/** This function gives a stored page of version 1. */
export const pageOf = (id: string, workspace: string, value: PageValue): StoredPage => ({ format: "page/1", id, version: 1, updated: FIRST, workspace, type: "page", value });

/** This function gives the document of version 1 of a stored page. */
export const firstVersion = (page: StoredPage): PageVersion => ({ id: versionId(page.id, 1), page: page.id, version: 1, changes: diffValues(emptyValue(), page.value), at: page.updated, by: "ana" });

/** A store in memory. It keeps each write that it gets in `writes`. */
export interface MemoryStore extends PageStore {
  readonly pages: Map<string, StoredPage>;
  readonly versionDocs: Map<string, PageVersion>;
  readonly proposalDocs: Map<string, PageProposal>;
  readonly writes: PageWrite[];
}

/** This function gives a store in memory with the pages, each with the document of its version 1. */
export function memoryStore(...pages: readonly StoredPage[]): MemoryStore {
  const store: MemoryStore = {
    pages: new Map(pages.map((page) => [page.id, page])),
    versionDocs: new Map(pages.map((page) => [versionId(page.id, 1), firstVersion(page)])),
    proposalDocs: new Map(),
    writes: [],
    page: (id) => store.pages.get(id),
    versions: (id) => [...store.versionDocs.values()].filter((doc) => doc.page === id),
    proposals: (id) => [...store.proposalDocs.values()].filter((doc) => doc.page === id),
    commit: (write) => {
      store.writes.push(write);
      if (store.pages.get(write.id)?.version !== write.head) return false;
      if (write.proposal !== undefined) {
        const kept = store.proposalDocs.get(write.proposal.doc.id);
        if (write.proposal.before === "absent" ? kept !== undefined : kept === undefined || kept.decided !== undefined) return false;
        store.proposalDocs.set(write.proposal.doc.id, write.proposal.doc);
      }
      if (write.page !== undefined) store.pages.set(write.id, write.page);
      if (write.version !== undefined) store.versionDocs.set(write.version.id, write.version);
      return true;
    },
  };
  return store;
}

const READS = { reads: ["rows"], writes: [] as string[] };

/**
 * The procedures that the page reads. `rows.read` gives one row with the name of its workspace. `rows.count` gives the
 * output `count`. `rows.drop` is a write, and `rows.hidden` has no flag for pages.
 */
export const rowProcedures = (output: { count: unknown; calls: string[] }): AnyProcedure[] => {
  const input = z.object({ workspace: z.string() });
  const make = (name: string, meta: Record<string, unknown>, run: (workspace: string) => unknown): AnyProcedure =>
    createProcedure()
      .path(["rows", name])
      .input(input)
      .output(z.unknown())
      .meta(meta)
      .handler(async ({ workspace }: { workspace: string }) => {
        output.calls.push(`${name}:${workspace}`);
        return run(workspace);
      })
      .build() as AnyProcedure;
  const rows = (workspace: string) => ({ rows: [{ from: `row-of-${workspace}` }] });
  return [
    make("read", { page: true, effects: READS }, rows),
    make("count", { page: true, effects: READS }, () => output.count),
    make("drop", { page: true, effects: { writes: ["rows"] } }, rows),
    make("hidden", { effects: READS }, rows),
  ];
};

/** The source of the kind `procedure`: the argument `workspace` names the workspace of the rows. */
export const rowSource = procedureSource((request) => [String(request.args["workspace"])]);

/** A host of the tests: its store, its registry, the output of `rows.count` and the calls that its procedures got. */
export interface TestHost {
  readonly store: MemoryStore;
  readonly registry: ProcedureRegistry;
  readonly output: { count: unknown; calls: string[] };
  /** This function calls a procedure as a person, and gives its output. */
  readonly call: <T = any>(key: string, input: unknown, who?: string) => Promise<T>;
}

/** This function gives a host with the page `garden` and the procedures of the rows. */
export function testHost(more: { readonly pages?: Partial<PagesStoreOptions>; readonly host?: PagesHostOptions; readonly store?: MemoryStore } = {}): TestHost {
  const store = more.store ?? memoryStore(pageOf("garden", "garden", GARDEN));
  const output = { count: 3 as unknown, calls: [] as string[] };
  const registry = createRegistry(
    createPagesModule({
      catalog: PAGE_CATALOG,
      clock: () => Date.UTC(2026, 11, 16),
      ...more.host,
      pages: { store, workspaces: MODEL, sources: { procedure: rowSource }, ...more.pages },
    }),
    defineModule("rows", rowProcedures(output)),
  );
  return {
    store,
    registry,
    output,
    call: async (key, input, who) => outputValue(await invokePath(key.split("."), input, { registry, ...(who === undefined ? {} : { principal: as(who) }) })) as never,
  };
}
