/**
 * The two stores in memory, for a test, an example or a host with no disk. The data goes away with the process.
 */

import type { LedgerEntry } from "./projects/ledger.js";
import { membershipId, type ProjectMembership } from "./projects/members.js";
import type { CommitResult, ProjectsStore, WorkspacesEvent, WorkspacesStore } from "./store.js";
import type { WorkspaceChange } from "./workspaces/change.js";

/** A store of the workspaces in memory, with its audit log. */
export interface MemoryWorkspacesStore extends WorkspacesStore {
  /** This function gives the events of the commits, the oldest first. */
  events(): readonly WorkspacesEvent[];
}

/** This function makes a store of the workspaces in memory. `model` is the first model. */
export function memoryWorkspacesStore(model: unknown): MemoryWorkspacesStore {
  let version = 0;
  let current = structuredClone(model);
  const changes = new Map<string, WorkspaceChange>();
  const events: WorkspacesEvent[] = [];
  return {
    read: () => structuredClone({ version: String(version), model: current, changes: [...changes.values()] }),
    commit: (write): CommitResult => {
      if (write.expected !== String(version)) return { ok: false, reason: "stale" };
      const { model: next, change, event } = structuredClone({ model: write.model, change: write.change, event: write.event });
      if (next !== undefined) current = next;
      if (change !== undefined) changes.set(change.id, change);
      events.push(event);
      version += 1;
      return { ok: true, version: String(version) };
    },
    events: () => structuredClone(events),
  };
}

/** This function makes an empty store of the projects in memory. */
export function memoryProjectsStore(): ProjectsStore {
  let version = 0;
  const projects = new Map<string, Readonly<Record<string, unknown>>>();
  const members = new Map<string, ProjectMembership>();
  const entries: LedgerEntry[] = [];
  const idOf = (row: ProjectMembership): string => membershipId(row.project, row.kind, row.ref);
  return {
    read: () => structuredClone({ version: String(version), projects: [...projects.values()], members: [...members.values()] }),
    commit: (write): CommitResult => {
      if (write.expected !== String(version)) return { ok: false, reason: "stale" };
      const next = structuredClone({ projects: write.projects, added: write.added, removed: write.removed, entries: write.entries });
      for (const record of next.projects) projects.set(String(record["id"]), record);
      for (const row of next.removed) members.delete(idOf(row));
      for (const row of next.added) members.set(idOf(row), row);
      entries.push(...next.entries);
      version += 1;
      return { ok: true, version: String(version) };
    },
    ledger: (ids) => structuredClone(entries.filter((entry) => ids.includes(entry.project))),
  };
}
