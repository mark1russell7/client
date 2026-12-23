/**
 * The made-up host of the tests of the engine: a store in memory, a model of two workspaces and the procedures `apps.*`.
 *
 * `ana` owns the workspace `garden`, `ben` is a member of it, and `cleo` only reads it. `dov` is in the workspace `orchard`.
 * The caller `agent:ben` is an agent of `ben`. The caller `agent@garden` is an agent of the workspace, with no person.
 */

import { subjectOf } from "@procedures/access";
import { workspaceSubject, type WorkspaceModel } from "@procedures/access/workspaces";
import { createRegistry, invokePath, outputValue, type Principal, type ProcedureRegistry } from "@procedures/client";
import { createAppsModule, type AppProposalDoc, type AppRecord, type AppsHostOptions, type AppStore, type AppVersionDoc, type AppWrite } from "../src/engine/index.js";

const member = (person: string, role: "owner" | "member" | "reader" = "member") => ({ person, role });

/** The model of the workspaces of the tests. */
export const MODEL: WorkspaceModel = {
  people: ["ana", "ben", "cleo", "dov"].map((id) => ({ id, title: id, identities: [id] })),
  workspaces: [
    { id: "garden", title: "Garden", members: [member("ana", "owner"), member("ben"), member("cleo", "reader")], budget: { share: 60 } },
    { id: "orchard", title: "Orchard", members: [member("dov", "owner")], budget: { share: 40 } },
  ],
  grants: [],
  labels: { rules: [], fallback: "orchard" },
};

/** The time of the clock of the tests: 2026-12-10. */
export const NOW = Date.UTC(2026, 11, 10);

/** The length of a day, in milliseconds. */
export const DAY_MS = 86_400_000;

/** A store in memory. It keeps each write that it gets in `writes`. */
export interface MemoryAppStore extends AppStore {
  readonly records: Map<string, AppRecord>;
  readonly versionDocs: Map<string, AppVersionDoc>;
  readonly proposalDocs: Map<string, AppProposalDoc>;
  readonly writes: AppWrite[];
}

/** This function gives a store in memory with some records. */
export function memoryAppStore(...records: readonly AppRecord[]): MemoryAppStore {
  const key = (workspace: string, name: string): string => `${encodeURIComponent(workspace)}/${name}`;
  const docsOf = <T>(docs: ReadonlyMap<string, T>, workspace: string, name: string): T[] => [...docs].flatMap(([id, doc]) => (id.startsWith(`${key(workspace, name)}/`) ? [doc] : []));
  const store: MemoryAppStore = {
    records: new Map(records.map((record) => [key(record.workspace, record.name), record])),
    versionDocs: new Map(),
    proposalDocs: new Map(),
    writes: [],
    app: (workspace, name) => store.records.get(key(workspace, name)),
    apps: (workspace) => [...store.records.values()].filter((record) => record.workspace === workspace),
    versions: (workspace, name) => docsOf(store.versionDocs, workspace, name),
    proposals: (workspace, name) => docsOf(store.proposalDocs, workspace, name),
    commit: (write) => {
      store.writes.push(write);
      const at = key(write.workspace, write.name);
      const versions = write.versions.map((doc) => [`${at}/${doc.version}`, doc] as const);
      if ((store.records.get(at)?.seq ?? 0) !== write.seq || versions.some(([id]) => store.versionDocs.has(id))) return false;
      store.records.set(at, write.record);
      for (const [id, doc] of versions) store.versionDocs.set(id, doc);
      if (write.proposal !== undefined) store.proposalDocs.set(`${at}/${write.proposal.number}`, write.proposal);
      return true;
    },
  };
  return store;
}

/** This function gives the subject of a caller of the tests. */
export function subjectOfTests(principal: Principal | undefined): ReturnType<typeof subjectOf> {
  if (principal?.id === "agent@garden") return workspaceSubject("garden");
  if (principal?.id.startsWith("agent:") === true) return { user: principal.id.slice("agent:".length), agent: true };
  return subjectOf(principal);
}

/** A host of the tests: its store, its registry and the calls of its procedures. */
export interface TestHost {
  readonly store: MemoryAppStore;
  readonly registry: ProcedureRegistry;
  /** This function calls the procedure `apps.<operation>` as a person, and gives its output. The default person is `ana`. */
  readonly call: <T = any>(operation: string, input: object, who?: string | null) => Promise<T>;
}

/** This function gives a host. Its workspace is `garden` when an input names none. */
export function testHost(more: Partial<Omit<AppsHostOptions, "store">> & { readonly store?: AppStore } = {}): TestHost {
  const store = more.store ?? memoryAppStore();
  const registry = createRegistry(createAppsModule({ workspaces: MODEL, subjectOf: subjectOfTests, clock: () => NOW, ...more, store }));
  return {
    store: store as MemoryAppStore,
    registry,
    call: async (operation, input, who = "ana") => outputValue(await invokePath(["apps", operation], { workspace: "garden", ...input }, { registry, ...(who === null ? {} : { principal: { id: who, via: "test" } }) })) as never,
  };
}
