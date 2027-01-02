/**
 * The stores of the engine, as parameters. The host gives an adapter of its own store, and this package keeps no record.
 *
 * - The model of the workspaces and its changes are one store. The projects, their members and their ledgers are a second store.
 * - Each read gives a version. Each commit names the version of the read, and the store writes nothing when it has a newer one (`stale`).
 *   After a stale commit, the engine reads the store again and checks each rule again.
 * - A commit writes all its parts in one step, or none. For example, one SQLite transaction writes them.
 * - The data of a read is of unknown type. The engine checks it on each read.
 * - The time limit of a call comes from the host, for example from `timeoutInterceptor` of `@procedures/client`.
 */

import type { PeopleEvent } from "@procedures/access/workspaces";
import { PeopleRefusedError } from "./errors.js";
import type { LedgerEntry } from "./projects/ledger.js";
import type { ProjectMembership } from "./projects/members.js";
import { countRetry } from "./telemetry.js";
import type { WorkspaceChange } from "./workspaces/change.js";

/** The result of a commit. `stale`: the version of the store is not `expected`, so the store wrote nothing. */
export type CommitResult = { readonly ok: true; readonly version: string } | { readonly ok: false; readonly reason: "stale" };

/** One version of the workspaces in the store. */
export interface WorkspacesSnapshot {
  readonly version: string;
  /** The model as the store keeps it (`parseModel` reads it). A change keeps each field that this package does not know. */
  readonly model: unknown;
  /** The changes, in any order (`parseWorkspaceChange` reads each). */
  readonly changes: readonly unknown[];
}

/** The event of one commit of the workspaces, for the audit log of the host. */
export interface WorkspacesEvent {
  readonly type: "change.proposed" | "change.approved" | "change.rejected" | "workspace.archived" | "workspace.unarchived" | "record-grants.changed";
  readonly workspace: string;
  /** The person who did it. */
  readonly actor: string;
  /** The ISO time. */
  readonly at: string;
  /** The id of the change, or of the project of a share. */
  readonly subject?: string | undefined;
  /**
   * The change of rights of an approved member change, in the form of the events of `@procedures/access`. It has the role before and
   * the fields that the change cleared. Thus one audit trail holds the changes of the two packages.
   */
  readonly rights?: PeopleEvent | undefined;
  /** The trace of the call, as a W3C `traceparent`. */
  readonly traceparent?: string | undefined;
}

/** One commit of the workspaces. */
export interface WorkspacesCommit {
  /** The version of the read. */
  readonly expected: string;
  /** The next model. Absent: the model stays. */
  readonly model?: Readonly<Record<string, unknown>> | undefined;
  /** A new change, or a change with its decision. It replaces the stored change of the same id. */
  readonly change?: WorkspaceChange | undefined;
  /** The record of the proof of a decision, as `proveDecision` gave it. */
  readonly proof?: unknown;
  readonly event: WorkspacesEvent;
}

/** The store of the workspaces. */
export interface WorkspacesStore {
  read(): WorkspacesSnapshot | Promise<WorkspacesSnapshot>;
  commit(write: WorkspacesCommit): CommitResult | Promise<CommitResult>;
}

/** One version of the projects in the store. */
export interface ProjectsSnapshot {
  readonly version: string;
  /** The records of the projects, in any order and with no members. */
  readonly projects: readonly unknown[];
  /** The member rows of all projects, in any order. */
  readonly members: readonly unknown[];
}

/** One commit of the projects. */
export interface ProjectsCommit {
  /** The version of the read. */
  readonly expected: string;
  /** The records to write. Each replaces the stored record of the same id, and keeps each field that this package does not know. */
  readonly projects: readonly Readonly<Record<string, unknown>>[];
  /** The new member rows. `membershipId` gives the id of a row. */
  readonly added: readonly ProjectMembership[];
  /** The member rows to remove. */
  readonly removed: readonly ProjectMembership[];
  /** The entries to append to the ledger, in this order. */
  readonly entries: readonly LedgerEntry[];
  /** The trace of the call, as a W3C `traceparent`. */
  readonly traceparent?: string | undefined;
}

/** The store of the projects. */
export interface ProjectsStore {
  read(): ProjectsSnapshot | Promise<ProjectsSnapshot>;
  commit(write: ProjectsCommit): CommitResult | Promise<CommitResult>;
  /** This function gives the entries of the ledgers of some projects, in the order of their commits. */
  ledger(projects: readonly string[]): readonly unknown[] | Promise<readonly unknown[]>;
}

/** The options that the two engines share. */
export interface EngineOptions {
  /** The clock, in milliseconds since the epoch (default `Date.now`). */
  readonly now?: (() => number) | undefined;
  /** This function gives the random part of an id: 1 to 12 small letters and digits. */
  readonly random?: (() => string) | undefined;
}

/** The most times that the engine does one operation when other writes come first. */
export const COMMIT_ATTEMPTS = 5;

/** The answer of one pass whose commit was stale. */
export const STALE: unique symbol = Symbol("stale");

/** This function does a pass again when its commit was stale. Each pass reads the store again, so the engine checks each rule again. */
export async function untilFresh<T>(operation: string, pass: () => Promise<T | typeof STALE>): Promise<T> {
  for (let tries = 1; ; tries += 1) {
    const result = await pass();
    if (result !== STALE) return result;
    if (tries >= COMMIT_ATTEMPTS) throw new PeopleRefusedError("stale", "Other writes came first. Send the call again.");
    countRetry(operation);
  }
}

/** This function gives the default random part of an id. */
export function randomPart(): string {
  return globalThis.crypto.randomUUID().slice(0, 8);
}

/** This function gives an id with the time and a random part, for example `20261214-031500-a1b2c3d4`. */
export function stampId(iso: string, random: string): string {
  return `${iso.slice(0, 19).replace(/[-:]/g, "").replace("T", "-")}-${random}`;
}
