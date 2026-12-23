// A small host for the tests: a garden club with its stores in memory, its callers and its kinds of records.
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import type { ProjectRef } from "../src/projects/index.js";
import {
  createPeopleRecordsModule,
  memoryProjectsStore,
  memoryWorkspacesStore,
  type LedgerAnswer,
  type MemberFacts,
  type MemberSource,
  type MemoryWorkspacesStore,
  type PeopleRecordsOptions,
  type ProjectAnswer,
  type ProjectsStore,
  type ProjectView,
} from "../src/index.js";
import type { PendingModel } from "../src/workspaces/index.js";

export const NOW: number = Date.UTC(2026, 11, 20, 9, 0, 0);

/**
 * The model of the club. Ann decides, because she owns the fallback Vault.
 * Garden: ann (owner), bo (member). Shed: ann and di (owners), ed (reader). Nook is the own workspace of bo. Gus is in no workspace.
 */
export const MODEL: PendingModel = {
  people: ["ann", "bo", "di", "ed", "gus"].map((id) => ({ id, title: id, identities: [id] })),
  workspaces: [
    { id: "vault", title: "Vault", members: [{ person: "ann", role: "owner" }], budget: { share: 10 } },
    { id: "garden", title: "Garden", members: [{ person: "ann", role: "owner" }, { person: "bo", role: "member" }], budget: { share: 40 } },
    { id: "shed", title: "Shed", members: [{ person: "ann", role: "owner" }, { person: "di", role: "owner" }, { person: "ed", role: "reader" }], budget: { share: 40 } },
    { id: "nook", title: "Nook", members: [{ person: "bo", role: "owner" }], budget: { share: 10 } },
  ],
  grants: [],
  labels: { rules: [], fallback: "vault" },
};

/** The records of the club, by kind and ref. A test can change the map. */
export function clubRecords(): Map<string, MemberFacts> {
  return new Map<string, MemberFacts>([
    ["note:plan", { title: "Plan of the beds", workspaces: ["garden"], url: "/notes/plan" }],
    ["note:seeds", { title: "Seeds to buy", workspaces: ["garden"] }],
    ["note:tools", { title: "Tools to repair", workspaces: ["shed"] }],
    ["note:diary", { title: "Diary of bo", workspaces: ["garden"], personal: "bo" }],
    ["note:keys", { title: "Keys of the vault", workspaces: ["vault"] }],
    ["table:plants", { title: "Plants", workspaces: ["garden"] }],
    ["table:racks", { title: "Racks", workspaces: ["shed"] }],
  ]);
}

/** One call of the host for facts. */
export interface FactsCall {
  readonly kind: string;
  readonly refs: readonly string[];
}

export interface HostOptions {
  readonly model?: unknown;
  readonly workspaces?: Partial<PeopleRecordsOptions["workspaces"]>;
  readonly projects?: ProjectsStore;
  readonly records?: Map<string, MemberFacts>;
}

export interface Host {
  readonly store: MemoryWorkspacesStore;
  readonly projects: ProjectsStore;
  readonly records: Map<string, MemberFacts>;
  readonly asked: FactsCall[];
  /** This function does one call `people.<path>` as a person. */
  call<T>(person: string | undefined, path: string, input?: unknown): Promise<T>;
  /** This function makes a project and gives its id. */
  project(person: string, name: string, workspace: string, members?: readonly ProjectRef[]): Promise<string>;
  get(person: string, id: string): Promise<ProjectView>;
  ledger(person: string, id: string): Promise<LedgerAnswer["entries"]>;
}

export const note = (ref: string): ProjectRef => ({ kind: "note", ref });
export const table = (ref: string): ProjectRef => ({ kind: "table", ref });
export const sub = (ref: string): ProjectRef => ({ kind: "project", ref });
export const refs = (project: Pick<ProjectView, "members">): string[] => project.members.map((member) => member.ref);

/** This function gives the refusal of a call as its wire code and its text. */
export async function refusal(call: Promise<unknown>): Promise<string> {
  try {
    await call;
  } catch (error) {
    const { code, message } = error as { readonly code?: string; readonly message: string };
    return `${code ?? "no code"}: ${message}`;
  }
  return "no refusal";
}

/** This function makes a host. Each call goes through the registry of the procedures. */
export function club({ model = MODEL, workspaces = {}, projects = memoryProjectsStore(), records = clubRecords() }: HostOptions = {}): Host {
  const store = memoryWorkspacesStore(model);
  const asked: FactsCall[] = [];
  let ticks = 0;
  const now = (): number => NOW + 1000 * ticks++;
  const source = (kind: string, group: string): MemberSource => ({
    kind,
    title: group.slice(0, -1),
    group,
    facts: (wanted) => {
      asked.push({ kind, refs: wanted });
      return new Map(wanted.flatMap((ref) => {
        const facts = records.get(`${kind}:${ref}`);
        return facts === undefined ? [] : [[ref, facts] as const];
      }));
    },
  });
  const kinds: MemberSource[] = [source("note", "Notes"), { ...source("table", "Tables"), grant: (ref) => ({ kind: "table", id: ref }) }];
  // The caller of a call comes from the metadata of its context, as a login does in a real host
  const registry = createRegistry(
    createPeopleRecordsModule({
      workspaces: { store, callerOf: (context) => ({ person: context.metadata["person"] as string | undefined }), proveDecision: () => ({ ok: true }), now, ...workspaces },
      projects: { store: projects, kinds, now },
    }),
  );
  const call = async <T>(person: string | undefined, path: string, input: unknown = {}): Promise<T> =>
    outputValue((await invokePath(["people", ...path.split(".")], input, { registry, metadata: { person } })) as never) as Promise<T>;
  return {
    store,
    projects,
    records,
    asked,
    call,
    project: async (person, name, workspace, members = []) => (await call<ProjectAnswer>(person, "projects.create", { name, workspace, members })).project.id,
    get: async (person, id) => (await call<ProjectAnswer>(person, "projects.get", { project: id })).project,
    ledger: async (person, id) => (await call<LedgerAnswer>(person, "projects.ledger", { project: id })).entries,
  };
}
