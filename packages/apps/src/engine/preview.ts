/**
 * The preview of an app: what a page shows of the app at one of its states. The module has no I/O.
 *
 * - `head` is the last version that the caller reads, and `version` is an older version.
 * - `draft` is a manifest that is not saved. `folder` is an app of a folder of the host, and it has no version.
 * - A table shows its rows only when the workspace has the table. The page reads the rows with the rights of the caller.
 * - The host gives only the current tables of a workspace. Thus an older version shows no rows, and its parts have no address.
 * - A preview can show the app as one of its roles. It then has only the parts that the grants of the role give (`manifestOfRole`).
 *   The parts have no address, because an editor opens with the rights of the caller, and not with those of the role.
 * - A manifest with a problem of its form has no parts. The preview then has its title and the count of its problems.
 */

import { isRecord } from "@mark1russell7/optional/read";
import type { AppTheme } from "../style.js";
import type { AppManifest, AppSource } from "../types.js";
import { partsOfApp, viewShapesOf, type AppPart, type AppWorkspaceFacts } from "./parts.js";
import { manifestOfRole, type RoleView } from "./role-view.js";

/** The states of an app that a preview shows. */
export type AppPreviewState = "head" | "version" | "draft" | "folder";

/** The state of a preview with its numbers. */
export interface AppPreviewAt {
  /** The state. */
  readonly state: AppPreviewState;
  /** The version that the preview shows. A draft and a folder app have none. */
  readonly version: number | null;
  /** The last version that the caller reads. A new app and a folder app have none. */
  readonly head: number | null;
}

/** One table of a preview. */
export interface AppPreviewTable {
  /** The name of the table. */
  readonly name: string;
  /** True when the page can show the rows of the table. */
  readonly rows: boolean;
  /** This value is true when the role writes the table and does not read its rows. */
  readonly closed?: true;
  /** The address of the table on the host, or null. */
  readonly href: string | null;
  /** The fields of the table. */
  readonly fields: readonly { readonly name: string; readonly type: string }[];
}

/** One view of a preview. */
export interface AppPreviewView {
  /** The name of the view. */
  readonly name: string;
  /** The kind of its shape. */
  readonly kind: "list" | "table";
  /** The names of the shapes that the view reads. */
  readonly reads: readonly string[];
  /** The words of the operation that makes the view. */
  readonly note?: string;
}

/** One workflow or one role of a preview. */
export type AppPreviewItem = Omit<AppPart, "pointers">;

/** The preview of an app. */
export interface AppPreview extends AppPreviewAt {
  /** The app: its place, and the title and the version of its manifest. */
  readonly app: { readonly workspace: string; readonly name: string; readonly title: string; readonly version: string };
  /** The address of the page of the app, or null. A preview as a role has none. */
  readonly page: string | null;
  /** The tables. */
  readonly tables: readonly AppPreviewTable[];
  /** The views. */
  readonly views: readonly AppPreviewView[];
  /** The workflows. */
  readonly workflows: readonly AppPreviewItem[];
  /** The roles. */
  readonly roles: readonly AppPreviewItem[];
  /** The number of the problems of the manifest at this state. */
  readonly problems: number;
  /** The theme of the app, or null. */
  readonly theme: AppTheme | null;
  /** The role that sees the preview, or null for the whole app. */
  readonly role: string | null;
}

/** The facts of one preview. */
export interface AppPreviewFacts {
  /** The id of the workspace. */
  readonly workspace: string;
  /** The name of the app, for a manifest with no name. */
  readonly name: string;
  /** The source of the app. The default is `saved`. */
  readonly source?: AppSource | undefined;
  /** The manifest as the caller gave it. */
  readonly manifest: unknown;
  /** The same manifest when it has no problem of its form, or `undefined`. */
  readonly good: AppManifest | undefined;
  /** The state. */
  readonly at: AppPreviewAt;
  /** The number of the problems of the manifest. */
  readonly problems: number;
  /** The facts of the workspace. */
  readonly facts: AppWorkspaceFacts;
  /** The role that sees the preview. The default is the whole app. */
  readonly role?: RoleView | undefined;
  /**
   * The names of the tables with other rows that the host shows, for example test rows or the rows of an older version.
   * The parts then have no address.
   */
  readonly rows?: Pick<ReadonlySet<string>, "has"> | undefined;
}

/** This function gives the name, the title and the version of a manifest. It checks each value, because a draft can be bad. */
function identityOf(manifest: unknown, name: string): Omit<AppPreview["app"], "workspace"> {
  const identity = isRecord(manifest) && isRecord(manifest["identity"]) ? manifest["identity"] : {};
  const text = (key: string, other: string): string => {
    const value = identity[key];
    return typeof value === "string" && value !== "" ? value : other;
  };
  const own = text("name", name);
  return { name: own, title: text("title", own), version: text("version", "0.0.0") };
}

/** This function gives the preview of a manifest at one state. */
export function previewOfApp({ workspace, name, source = "saved", manifest, good, at, problems, facts, role, rows }: AppPreviewFacts): AppPreview {
  const base = { app: { workspace, ...identityOf(manifest, name) }, state: at.state, version: at.version, head: at.head, problems, theme: good?.theme ?? null, role: role?.role ?? null };
  if (good === undefined) return { ...base, page: null, tables: [], views: [], workflows: [], roles: [] };
  const seen = role === undefined ? good : manifestOfRole(good, role);
  const parts = partsOfApp(seen, facts, source);
  const now = at.state !== "version";
  const linked = now && role === undefined && rows === undefined;
  const shown = rows ?? (now ? facts.tables : new Set<string>());
  const item = ({ name: own, href, note }: AppPart): AppPreviewItem => ({ name: own, href: linked ? href : null, ...(note === undefined ? {} : { note }) });
  const fields = new Map(seen.shapes.map((shape) => [shape.name, (shape.fields ?? []).map((field) => ({ name: field.name, type: field.type }))]));
  return {
    ...base,
    page: role === undefined ? (facts.link?.({ kind: "page", name: good.identity.name }) ?? null) : null,
    tables: parts.tables.map(({ name: table, href }): AppPreviewTable => {
      const closed = role !== undefined && !role.reads.has(table);
      const open = !closed && shown.has(table);
      return { name: table, rows: open, ...(closed ? { closed } : {}), href: open && linked ? href : null, fields: fields.get(table)! };
    }),
    views: viewShapesOf(seen).map(({ name: view, kind, reads, description }) => ({ name: view, kind, reads, ...(description === undefined ? {} : { note: description }) })),
    workflows: parts.workflows.map(item),
    roles: parts.roles.map(item),
  };
}
