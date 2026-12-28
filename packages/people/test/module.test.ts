// The module of the package: the paths of the procedures, their effects, and an import that registers nothing.
import { PROCEDURE_REGISTRY } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { createPeopleRecordsModule, memoryProjectsStore, memoryWorkspacesStore, peopleModule } from "../src/index.js";
import defaultModule from "../src/module.js";
import { MODEL } from "./host.js";

const workspaces = { store: memoryWorkspacesStore(MODEL), callerOf: () => ({ person: "bo" }), proveDecision: () => ({ ok: true }) as const };
const procedures = createPeopleRecordsModule({ workspaces, projects: { store: memoryProjectsStore(), kinds: [] } }).procedures;
const paths = (from: typeof procedures): string[] => from.map((one) => one.path.join("."));

describe("the module", () => {
  it("has the procedures of the workspaces and of the projects, and tells which ones only read", () => {
    const reads = procedures.filter((one) => one.metadata?.effects?.writes?.length === 0);
    expect(paths(reads)).toEqual([
      "people.workspaces.users",
      "people.workspaces.preview",
      "people.workspaces.explain",
      "people.workspaces.changes",
      "people.workspaces.grants",
      "people.projects.get",
      "people.projects.list",
      "people.projects.of-record",
      "people.projects.preview-move",
      "people.projects.ledger",
      "people.projects.shares",
    ]);
    const writes = procedures.filter((one) => !reads.includes(one));
    expect(paths(writes)).toEqual([
      ...["propose", "decide", "nest", "archive", "unarchive", "share", "approve", "unshare"].map((name) => `people.workspaces.${name}`),
      ...["create", "update", "add", "remove", "merge", "split", "move", "move-member", "share", "unshare"].map((name) => `people.projects.${name}`),
    ]);
    expect(paths(procedures.filter((one) => one.metadata?.effects?.destructive))).toEqual(["people.workspaces.decide", "people.workspaces.unshare", "people.projects.unshare"]);
    for (const one of procedures) expect([one.path, one.metadata?.description]).toEqual([one.path, expect.stringMatching(/^[A-Z].{20,}/u)]);
  });

  it("has only the workspaces when the host has no projects", () => {
    expect(paths(createPeopleRecordsModule({ workspaces }).procedures)).toEqual(paths(procedures).filter((path) => path.startsWith("people.workspaces.")));
  });

  it("registers nothing on import, and the module with no host is empty", () => {
    expect(PROCEDURE_REGISTRY.getAll().filter((one) => one.path[0] === "people")).toEqual([]);
    expect(peopleModule.procedures).toEqual([]);
    expect(defaultModule).toBe(peopleModule);
  });
});
