/**
 * What one role of an app sees: the part of a manifest that the grants of the role give. The module has no I/O.
 *
 * - A grant names operations of the app, and `*` names each operation. The operations of the role are the only source of its view.
 * - The role reads the rows of a table that one of its operations reads. It changes the rows of a table that one of its operations writes.
 * - The role sees a table that one of its operations reads or writes. It sees a view that one of its operations makes.
 * - `manifestOfRole` gives the manifest with only these parts. A host then draws it as each other manifest, so no other place decides what a role sees.
 */

import type { AppManifest, AppOperation } from "../types.js";

/** The operations and the tables of one role. */
export interface RoleView {
  /** The name of the role. */
  readonly role: string;
  /** The names of the operations that the role can call. */
  readonly operations: ReadonlySet<string>;
  /** The names of the shapes that the operations of the role read. */
  readonly reads: ReadonlySet<string>;
  /** The names of the shapes that the operations of the role write. */
  readonly writes: ReadonlySet<string>;
}

/** This function gives the view of a role, or undefined for a role that the manifest does not have. */
export function roleViewOf(manifest: AppManifest, role: string): RoleView | undefined {
  if (!manifest.access.roles.some((one) => one.name === role)) return undefined;
  const calls = new Set(manifest.access.grants.filter((grant) => grant.role === role).flatMap((grant) => grant.operations));
  const operations = manifest.operations.filter((operation) => calls.has("*") || calls.has(operation.name));
  return { role, operations: new Set(operations.map((operation) => operation.name)), reads: new Set(operations.flatMap((operation) => operation.reads ?? [])), writes: new Set(operations.flatMap((operation) => operation.writes ?? [])) };
}

/** This function gives the shapes that an operation names: its input, its output, and what it reads and writes. */
const shapesOf = (operation: AppOperation): string[] => [operation.input, operation.output, ...(operation.reads ?? []), ...(operation.writes ?? [])].filter((name) => name !== undefined);

/** This function gives the manifest that a role sees: its operations, the shapes of these operations, and the one role with its grants. */
export function manifestOfRole(manifest: AppManifest, view: RoleView): AppManifest {
  const operations = manifest.operations.filter((operation) => view.operations.has(operation.name));
  const shapes = new Set(operations.flatMap(shapesOf));
  return {
    ...manifest,
    shapes: manifest.shapes.filter((shape) => shapes.has(shape.name)),
    operations,
    access: { roles: manifest.access.roles.filter((role) => role.name === view.role), grants: manifest.access.grants.filter((grant) => grant.role === view.role) },
  };
}
