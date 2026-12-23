// A second host of the package: a library of tools with its own login, its own kinds of records and its stores in JSON files.
// It makes a new workspace with two projects and a guest, and each person sees what the role gives.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { afterEach, describe, expect, it } from "vitest";
import {
  createPeopleRecordsModule,
  type ChangeAnswer,
  type CommitResult,
  type MemberSource,
  type ProjectAnswer,
  type ProjectsStore,
  type ProjectSummary,
  type SharesAnswer,
  type UsersAnswer,
  type WorkspacesStore,
} from "../src/index.js";
import { membershipId, type LedgerEntry, type ProjectMembership } from "../src/projects/index.js";
import type { PendingModel, WorkspaceChange } from "../src/workspaces/index.js";
import { refusal } from "./host.js";

const folders: string[] = [];
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true });
});

/** The first model of the library: the office of Kim, a workspace of the staff, and the people that it knows. */
const FIRST: PendingModel = {
  people: [
    { id: "kim", title: "Kim", identities: ["card:100"] },
    { id: "lou", title: "Lou", identities: ["card:200"] },
    { id: "guest", title: "The guest", identities: ["card:900"] },
  ],
  workspaces: [
    { id: "office", title: "Office", members: [{ person: "kim", role: "owner" }], budget: { share: 50 } },
    { id: "staff", title: "Staff", members: [{ person: "kim", role: "owner" }, { person: "lou", role: "member" }], budget: { share: 50 } },
  ],
  grants: [],
  labels: { rules: [], fallback: "office" },
};

/** One JSON file with a version. Each commit reads the file, compares the version and writes the file. */
function jsonFile<T extends object>(path: string, first: T) {
  const read = (): T & { version: number } => (existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as T & { version: number }) : { ...first, version: 0 });
  const commit = (expected: string, next: (data: T) => T): CommitResult => {
    const data = read();
    if (String(data.version) !== expected) return { ok: false, reason: "stale" };
    writeFileSync(path, JSON.stringify({ ...next(data), version: data.version + 1 }));
    return { ok: true, version: String(data.version + 1) };
  };
  return { read, commit };
}

function workspacesFile(path: string): WorkspacesStore {
  const file = jsonFile<{ model: unknown; changes: WorkspaceChange[] }>(path, { model: FIRST, changes: [] });
  return {
    read: () => ({ ...file.read(), version: String(file.read().version) }),
    commit: ({ expected, model, change }) =>
      file.commit(expected, (data) => ({ model: model ?? data.model, changes: change === undefined ? data.changes : [...data.changes.filter((one) => one.id !== change.id), change] })),
  };
}

function projectsFile(path: string): ProjectsStore {
  const file = jsonFile<{ projects: Readonly<Record<string, unknown>>[]; members: ProjectMembership[]; entries: LedgerEntry[] }>(path, { projects: [], members: [], entries: [] });
  const idOf = (row: ProjectMembership): string => membershipId(row.project, row.kind, row.ref);
  return {
    read: () => ({ ...file.read(), version: String(file.read().version) }),
    commit: ({ expected, projects, added, removed, entries }) =>
      file.commit(expected, (data) => {
        const written = new Set(projects.map((one) => one["id"]));
        const gone = new Set([...added, ...removed].map(idOf));
        return { projects: [...data.projects.filter((one) => !written.has(one["id"])), ...projects], members: [...data.members.filter((row) => !gone.has(idOf(row))), ...added], entries: [...data.entries, ...entries] };
      }),
    ledger: (ids) => file.read().entries.filter((entry) => ids.includes(entry.project)),
  };
}

/** The tools on the shelves, by number. Each tool is in one workspace. */
const TOOLS: Readonly<Record<string, { readonly name: string; readonly workspace: string }>> = {
  "1": { name: "Hammer", workspace: "workshop" },
  "2": { name: "Saw", workspace: "workshop" },
  "3": { name: "Safe key", workspace: "staff" },
};
const tools: MemberSource = {
  kind: "tool",
  title: "Tool",
  group: "Tools",
  facts: (refs) => new Map(refs.flatMap((ref) => (TOOLS[ref] === undefined ? [] : [[ref, { title: TOOLS[ref].name, workspaces: [TOOLS[ref].workspace] }] as const]))),
};

/** This function starts the library on a folder. A second start on the same folder reads the same files. */
function library(folder: string) {
  const store = workspacesFile(join(folder, "workspaces.json"));
  const module = createPeopleRecordsModule({
    workspaces: {
      store,
      // The login of the library is a card. The model maps the card to a person
      callerOf: async (context) => {
        const { model } = await store.read();
        return { person: (model as PendingModel).people.find((one) => one.identities.includes(String(context.metadata["card"])))?.id };
      },
      proveDecision: ({ proof }) => (proof === "stamp" ? { ok: true } : { ok: false, problem: "Put the stamp on the paper." }),
    },
    projects: { store: projectsFile(join(folder, "projects.json")), kinds: [tools] },
  });
  const registry = createRegistry(module);
  return async <T>(card: number, path: string, input: unknown = {}): Promise<T> =>
    outputValue((await invokePath(["people", ...path.split(".")], input, { registry, metadata: { card: `card:${card}` } })) as never) as Promise<T>;
}

const KIM = 100;
const LOU = 200;
const GUEST = 900;
const tool = (ref: string) => ({ kind: "tool", ref });

describe("a second host", () => {
  it("makes a new workspace with two projects and a guest, and keeps them after a new start", async () => {
    const folder = mkdtempSync(join(tmpdir(), "people-library-"));
    folders.push(folder);
    const call = library(folder);
    const decide = async (input: object): Promise<ChangeAnswer> => {
      const { change } = await call<ChangeAnswer>(KIM, "workspaces.propose", input);
      expect(await refusal(call(KIM, "workspaces.decide", { change: change.id, verdict: "approve" }))).toBe("FORBIDDEN: Put the stamp on the paper.");
      return call(KIM, "workspaces.decide", { change: change.id, verdict: "approve", proof: "stamp" });
    };
    expect((await decide({ kind: "make", workspace: "workshop", title: "Workshop", why: "A place for the tools." })).applied).toBe(true);
    expect((await decide({ kind: "member", workspace: "workshop", person: "guest", role: "reader", why: "A look at the tools." })).applied).toBe(true);

    const make = async (name: string, ...refs: string[]): Promise<string> => (await call<ProjectAnswer>(KIM, "projects.create", { name, workspace: "workshop", members: refs.map(tool) })).project.id;
    const bench = await make("Bench", "1", "2");
    const doors = await make("Doors", "2", "3");
    await call(KIM, "projects.create", { name: "Payroll", workspace: "staff" });

    // A new start on the same files gives the same answers
    const later = library(folder);
    const names = async (card: number): Promise<string[]> => (await later<{ projects: ProjectSummary[] }>(card, "projects.list")).projects.map((one) => one.name);
    expect(await names(KIM)).toEqual(["Bench", "Doors", "Payroll"]);
    expect(await names(LOU)).toEqual(["Payroll"]);
    expect(await names(GUEST)).toEqual(["Bench", "Doors"]);

    // The guest reads the two projects with only the tools of the workshop, and writes nothing
    const seen = (await later<ProjectAnswer>(GUEST, "projects.get", { project: doors })).project;
    expect(seen).toMatchObject({ name: "Doors", writes: false, members: [{ ref: "2", title: "Saw" }] });
    expect(seen.members).toHaveLength(1);
    const { grid } = await later<UsersAnswer>(GUEST, "workspaces.users");
    expect(JSON.stringify([seen, grid, await later<SharesAnswer>(GUEST, "projects.shares", { project: doors }), await later(GUEST, "projects.ledger", { project: doors })])).not.toMatch(/safe key|staff|office|payroll/iu);
    for (const [path, input] of [["projects.add", { project: bench, members: [tool("2")] }], ["projects.update", { project: bench, name: "Mine" }], ["projects.merge", { project: bench, into: doors }], ["projects.create", { name: "Mine", workspace: "workshop" }]] as const) {
      expect([path, await refusal(later(GUEST, path, input))]).toEqual([path, expect.stringMatching(/^FORBIDDEN: /)]);
    }
    expect(await refusal(later(LOU, "projects.get", { project: bench }))).toBe(`NOT_FOUND: unknown project "${bench}".`);
    expect(await refusal(later(555, "projects.list"))).toMatch(/^UNAUTHORIZED: /);

    // The two projects become one, and come apart again
    expect((await later<ProjectAnswer>(KIM, "projects.merge", { project: doors, into: bench })).project.members.map((one) => one.ref)).toEqual(["1", "2", "3"]);
    expect(await names(GUEST)).toEqual(["Bench"]);
    await later(KIM, "projects.split", { project: doors });
    expect(await names(GUEST)).toEqual(["Bench", "Doors"]);
  });
});
