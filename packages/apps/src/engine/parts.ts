/**
 * The parts of an app in a workspace: the manifest of `app/1` as tables, views, workflows, pages, roles and needs. The module has no I/O.
 *
 * `app/1` has shapes, operations, access and needs. It has no list of views or workflows, so this module has the one rule for each part:
 *
 * - A table is a stored shape of the kind `table`.
 * - A view is a `table` or a `list` that is not stored, and that an operation makes from the shapes that it reads.
 * - A workflow is an operation that the host knows as one of its workflows.
 * - A page comes from the power `pages`. A role is a role of the access. A need is a power or another app.
 *
 * Each part has the JSON Pointers of its fields, so a page shows a problem of `apps.check` on its part. The host gives the
 * facts of the workspace (`AppWorkspaceFacts`), because only the host knows its tables, its workflows and its addresses.
 */

import { formatPointer } from "@mark1russell7/optional/read";
import type { AppManifest, AppOperation, AppShape, AppSource } from "../types.js";
import type { ManifestProblem } from "./history.js";

/** The kinds of the parts, in the order of a page of an app. */
export const APP_PART_KINDS = ["tables", "views", "workflows", "pages", "roles", "needs"] as const;

/** One kind of the parts. */
export type AppPartKind = (typeof APP_PART_KINDS)[number];

/** One part of an app. */
export interface AppPart {
  /** The name of the part, for example the name of the table. */
  readonly name: string;
  /** The address of the part on the host, or null when the host gives none. */
  readonly href: string | null;
  /** More words on the part, for example the tables that a view reads. */
  readonly note?: string;
  /** The JSON Pointers of the fields of the manifest that make the part. A problem at or below one of them is a problem of the part. */
  readonly pointers: readonly string[];
}

/** The parts of an app, by kind. */
export type AppParts = Readonly<Record<AppPartKind, readonly AppPart[]>>;

/** A part that a host can have an address for. */
export type AppLinkPart =
  /** A table, a workflow, the page of the app, or another app that this app needs. */
  | { readonly kind: "table" | "workflow" | "page" | "app"; readonly name: string }
  /** A view, with the names of the shapes that it reads. */
  | { readonly kind: "view"; readonly name: string; readonly reads: readonly string[] };

/** The facts of a workspace for the parts and the preview of an app. The host gives only facts that the caller can read. */
export interface AppWorkspaceFacts {
  /** The names of the tables of the workspace. */
  readonly tables: Pick<ReadonlySet<string>, "has">;
  /** This function gives the workflow that an operation names, or `undefined` for each other operation. `found` is true when the workspace has the workflow. */
  readonly workflowOf?: ((operation: string) => { readonly id: string; readonly found: boolean } | undefined) | undefined;
  /** This function gives the address of a part, or `undefined`. A view with no address gets the address of its first table. */
  readonly link?: ((part: AppLinkPart) => string | undefined) | undefined;
}

/** The parts of an app with no manifest that a reader can read. */
export const NO_PARTS: AppParts = Object.freeze({ tables: [], views: [], workflows: [], pages: [], roles: [], needs: [] });

/** This function tells if a shape is a table: the platform keeps its records. */
export const isTable = (shape: AppShape): boolean => shape.kind === "table" && shape.stored === true;

/** This function gives the operation that makes a view, or `undefined`. A stored shape is not a view. The first operation of the manifest wins. */
function viewSource(manifest: AppManifest, shape: AppShape): AppOperation | undefined {
  if (shape.stored === true || (shape.kind !== "table" && shape.kind !== "list")) return undefined;
  return manifest.operations.find((operation) => operation.output === shape.name && (operation.reads ?? []).length > 0);
}

/** A view of an app: its shape, and the operation that makes it. */
export interface AppView {
  /** The name of the shape. */
  readonly name: string;
  /** The kind of the shape. */
  readonly kind: "list" | "table";
  /** The name of the operation that makes the view. */
  readonly operation: string;
  /** The words of that operation. */
  readonly description?: string;
  /** The names of the shapes that the view reads. */
  readonly reads: readonly string[];
}

/** This function gives the views of a manifest in the order of its shapes. */
export function viewShapesOf(manifest: AppManifest): readonly AppView[] {
  return manifest.shapes.flatMap((shape): AppView[] => {
    const source = viewSource(manifest, shape);
    if (source === undefined) return [];
    const { name: operation, description, reads = [] } = source;
    return [{ name: shape.name, kind: shape.kind === "table" ? "table" : "list", operation, ...(description === undefined ? {} : { description }), reads }];
  });
}

/** This function gives the words for the operations that the grants of a role name. */
function callWords(calls: ReadonlySet<string>): string {
  if (calls.has("*")) return "Calls each operation.";
  return calls.size === 0 ? "Calls no operation." : `Calls ${calls.size} ${calls.size === 1 ? "operation" : "operations"}.`;
}

/**
 * This function gives the parts of a manifest that has no problem of its form. The order of each kind is the order of the manifest.
 *
 * @param manifest - The manifest.
 * @param facts - The facts of the workspace.
 * @param place - The source of the app. A folder app keeps its own records, so its page is the address of a table that the workspace does not have.
 */
export function partsOfApp(manifest: AppManifest, facts: AppWorkspaceFacts, place: AppSource = "saved"): AppParts {
  const link = (part: AppLinkPart): string | null => facts.link?.(part) ?? null;
  const page = link({ kind: "page", name: manifest.identity.name });
  const stored = new Set(manifest.shapes.filter(isTable).map((shape) => shape.name));
  const tableLink = (name: string): string | null => (facts.tables.has(name) ? link({ kind: "table", name }) : place === "folder" ? page : null);
  const parts = { tables: [] as AppPart[], views: [] as AppPart[] };
  manifest.shapes.forEach((shape, s) => {
    const { name } = shape;
    const pointers = [`/shapes/${s}`, ...manifest.lifecycle.upgrades.flatMap((upgrade, u) => (upgrade.shape === name ? [`/lifecycle/upgrades/${u}`] : []))];
    if (isTable(shape)) {
      const own = place === "folder" && page !== null && !facts.tables.has(name);
      parts.tables.push({ name, href: tableLink(name), ...(own ? { note: "The page of the app shows its records." } : {}), pointers });
      return;
    }
    const source = viewSource(manifest, shape);
    if (source === undefined) return;
    const { reads = [] } = source;
    const first = reads.find((read) => stored.has(read));
    parts.views.push({ name, href: link({ kind: "view", name, reads }) ?? (first === undefined ? null : tableLink(first)), note: `Reads ${reads.join(", ")}.`, pointers: [...pointers, `/operations/${manifest.operations.indexOf(source)}`] });
  });
  return {
    ...parts,
    workflows: manifest.operations.flatMap(({ name, description }, o): AppPart[] => {
      const flow = facts.workflowOf?.(name);
      if (flow === undefined) return [];
      return [{ name: flow.id, href: flow.found ? link({ kind: "workflow", name: flow.id }) : null, ...(description === undefined ? {} : { note: description }), pointers: [`/operations/${o}`] }];
    }),
    pages: manifest.needs.powers.pages === undefined ? [] : [{ name: manifest.identity.title, href: page, ...(page === null ? { note: "The app has no page yet." } : {}), pointers: ["/needs/powers/pages"] }],
    roles: manifest.access.roles.map(({ name, description }, r): AppPart => {
      const grants = manifest.access.grants.flatMap((grant, g) => (grant.role === name ? [{ calls: grant.operations, pointer: `/access/grants/${g}` }] : []));
      const words = callWords(new Set(grants.flatMap(({ calls }) => calls)));
      return { name, href: null, note: description === undefined ? words : `${description} ${words}`, pointers: [`/access/roles/${r}`, ...grants.map(({ pointer }) => pointer)] };
    }),
    needs: [
      ...Object.keys(manifest.needs.powers).map((name): AppPart => ({ name, href: null, note: "A power of the platform.", pointers: [formatPointer(["needs", "powers", name])] })),
      ...manifest.needs.apps.map(({ name, version }, a): AppPart => ({ name, href: link({ kind: "app", name }), note: `An app, version ${version}.`, pointers: [`/needs/apps/${a}`] })),
    ],
  };
}

/**
 * This function gives the problems of a saved app that only the workspace shows. It does not have a table (`no-table`) or a workflow (`no-workflow`).
 * A folder app keeps its own records, so do not call this function for one.
 */
export function placeProblems(manifest: AppManifest, facts: AppWorkspaceFacts): readonly ManifestProblem[] {
  return [
    ...manifest.shapes.flatMap((shape, s) => (isTable(shape) && !facts.tables.has(shape.name) ? [{ code: "no-table", pointer: `/shapes/${s}/name`, message: `The workspace has no table "${shape.name}". Make the table first.` }] : [])),
    ...manifest.operations.flatMap(({ name }, o) => (facts.workflowOf?.(name)?.found === false ? [{ code: "no-workflow", pointer: `/operations/${o}/name`, message: `The workspace has no saved workflow "${name}".` }] : [])),
  ];
}
