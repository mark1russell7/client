// Random runs of the projects on a store with faults, against a small model. No run loses a member, doubles a row or writes a half of a change.
import fc from "fast-check";
import { seedOf, seedsFrom } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { memoryProjectsStore, type MemberFacts, type ProjectAnswer, type ProjectsStore } from "../src/index.js";
import { membershipId, projectOf, type ProjectMembership } from "../src/projects/index.js";
import { club, note, refs } from "./host.js";

/** The seeds of the properties. `SEED=<n>` gives other seeds, and a failure prints its seed. */
const SEEDS = seedsFrom(process.env["SEED"], [seedOf("people random runs") | 0]);
const PROJECTS = 5;
const RECORDS = 6;

/** The answer of the store to one commit: a write, a stale answer, an error before the write, or an error after it (`lost`). */
type Fault = "none" | "stale" | "error" | "lost";
type Step =
  | { readonly do: "add" | "remove"; readonly project: number; readonly records: readonly number[] }
  | { readonly do: "merge"; readonly project: number; readonly into: number }
  | { readonly do: "move-member"; readonly project: number; readonly to: number; readonly record: number }
  | { readonly do: "split"; readonly project: number };

const project = fc.nat(PROJECTS - 1);
const step: fc.Arbitrary<Step> = fc.oneof(
  { weight: 3, arbitrary: fc.record({ do: fc.constantFrom("add" as const, "remove" as const), project, records: fc.uniqueArray(fc.nat(RECORDS - 1), { minLength: 1, maxLength: 3 }) }) },
  { weight: 2, arbitrary: fc.record({ do: fc.constant("merge" as const), project, into: project }) },
  { weight: 2, arbitrary: fc.record({ do: fc.constant("move-member" as const), project, to: project, record: fc.nat(RECORDS - 1) }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constant("split" as const), project }) },
);
/** Four faults one after the other are fewer than the attempts of the engine, so a run of stale answers ends in a write. */
const faults = fc.array(fc.constantFrom<Fault>("none", "none", "stale", "error", "lost"), { minLength: 10, maxLength: 40 });

/** A store that follows a plan of faults. `failed` gives the fault of the last commit, one time. */
function faulty(plan: readonly Fault[]): { readonly store: ProjectsStore; start(): void; failed(): Fault } {
  const base = memoryProjectsStore();
  let left: Fault[] = [];
  let last: Fault = "none";
  let stale = 0;
  return {
    start: () => void (left = [...plan]),
    failed: () => {
      const fault = last;
      last = "none";
      return fault;
    },
    store: {
      ...base,
      commit: (write) => {
        const fault = left.shift() ?? "none";
        if (fault === "stale" && (stale += 1) < 5) return { ok: false, reason: "stale" };
        stale = 0;
        last = fault;
        if (fault === "error") throw new Error("the disk is full");
        const result = base.commit(write);
        if (fault === "lost") throw new Error("the answer is lost");
        return result;
      },
    },
  };
}

/** The model of a run: the own records of each project, and the project that each one joined. */
class Model {
  readonly own: Set<number>[] = Array.from({ length: PROJECTS }, () => new Set());
  readonly into: (number | undefined)[] = Array.from({ length: PROJECTS });

  root(one: number): number {
    const next = this.into[one];
    return next === undefined ? one : this.root(next);
  }

  group(one: number): number[] {
    return this.own.flatMap((_records, other) => (this.root(other) === this.root(one) ? [other] : []));
  }

  members(one: number): number[] {
    return [...new Set(this.group(one).flatMap((other) => [...this.own[other]!]))].sort();
  }

  /** This function does one step, and tells if it changes the model. */
  run(one: Step): boolean {
    if (one.do === "merge") {
      const from = this.root(one.project);
      if (from === this.root(one.into)) return false;
      this.into[from] = this.root(one.into);
      return true;
    }
    if (one.do === "split") {
      const joined = this.into[one.project] !== undefined;
      this.into[one.project] = undefined;
      return joined;
    }
    const before = this.members(one.project);
    if (one.do === "move-member") {
      if (!before.includes(one.record) || this.root(one.project) === this.root(one.to)) return false;
      for (const other of this.group(one.project)) this.own[other]!.delete(one.record);
      // The record goes into the named project, also when that one joined another project
      if (!this.members(one.to).includes(one.record)) this.own[one.to]!.add(one.record);
      return true;
    }
    // One record that is not a member refuses the whole remove
    if (one.do === "remove" && !one.records.every((record) => before.includes(record))) return false;
    if (one.do === "add") for (const record of one.records) before.includes(record) || this.own[this.root(one.project)]!.add(record);
    else for (const other of this.group(one.project)) for (const record of one.records) this.own[other]!.delete(record);
    return this.members(one.project).length !== before.length;
  }
}

describe("a random run of the projects", () => {
  it("agrees with the model after each step, with stale answers and errors of the store", async () => {
    const seen = { changed: 0, still: 0, error: 0, lost: 0 };
    for (const seed of SEEDS) {
      await fc.assert(
        fc.asyncProperty(fc.array(step, { minLength: 1, maxLength: 25 }), faults, async (steps, plan) => {
          const { store, start, failed } = faulty(plan);
          const records = new Map<string, MemberFacts>(Array.from({ length: RECORDS }, (_none, index) => [`note:r${index}`, { title: `Record ${index}`, workspaces: ["garden"] }]));
          const host = club({ projects: store, records });
          const ids: string[] = [];
          for (let index = 0; index < PROJECTS; index += 1) ids.push(await host.project("bo", `P${index}`, "garden"));
          start();
          const model = new Model();
          for (const one of steps) {
            const id = ids[one.project]!;
            const input = one.do === "merge" ? { project: id, into: ids[one.into]! } : one.do === "move-member" ? { member: note(`r${one.record}`), from: id, to: ids[one.to]! } : one.do === "split" ? { project: id } : { project: id, members: one.records.map((record) => note(`r${record}`)) };
            const before = JSON.stringify(await store.read());
            const answer = await host.call<ProjectAnswer>("bo", `projects.${one.do}`, input).catch(() => undefined);
            const fault = failed();
            if (fault === "error") {
              // The store failed, so the call failed and nothing of the change is in the store
              expect(answer).toBeUndefined();
              expect(JSON.stringify(await store.read())).toBe(before);
              seen.error += 1;
              continue;
            }
            const changes = model.run(one);
            seen[fault === "lost" ? fault : changes ? "changed" : "still"] += 1;
            // A call with a lost answer fails, and its whole change is in the store
            if (fault === "lost") expect([answer, changes]).toEqual([undefined, true]);
            else if (changes) expect(answer?.changed).toBeGreaterThan(0);
            else expect(JSON.stringify(await store.read())).toBe(before);
            for (const [index, other] of ids.entries()) {
              const view = await host.get("bo", other);
              expect(view.id).toBe(ids[model.root(index)]);
              expect(refs(view).sort()).toEqual(model.members(index).map((record) => `r${record}`));
            }
          }
          const { projects, members } = await store.read();
          expect(projects.map((one) => projectOf(one)?.id).sort()).toEqual([...ids].sort());
          const rows = (members as readonly ProjectMembership[]).map((row) => membershipId(row.project, row.kind, row.ref));
          expect(new Set(rows).size).toBe(rows.length);
        }),
        { seed, numRuns: 100 },
      );
    }
    // The runs reach each case
    expect(Math.min(...Object.values(seen))).toBeGreaterThan(50);
  });
});
