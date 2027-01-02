/**
 * The rights of an app, as data and plain functions. The data is the procedures that an app can call, each with the right
 * that it needs. The functions check a call against the rights.
 *
 * - A family holds the procedures of one subject, for example tables. A right has the form `<family>.<level>`, for
 *   example `tables.read`. Each procedure needs one right.
 * - An app gets no right of its own. Its manifest names the rights that it needs, and each caller has rights. A call has
 *   only the rights that are in the two lists. No right gives another right: `tables.write` does not give `tables.read`.
 * - A host has no map of its own. It gives the names of its procedures, and this module gives their rights.
 *
 * The list has no schema. The schema of a procedure is in its package or in the host, and a second copy goes out of
 * date. The procedures `apps.families` and `apps.rightsOfCall` of `@procedures/apps` give this module to a caller.
 *
 * The entry has no I/O, so a browser can use it.
 */

import type { ProcedurePath } from "@procedures/client";

/** A procedure of the SDK and the right that a call of it needs. */
export interface AppProcedure {
  /** The name of the procedure, for example `datastore.rows`. */
  readonly name: string;
  /** The right that a call needs, for example `tables.read`. */
  readonly right: string;
}

/** A family of procedures of the SDK. */
export interface AppFamily {
  /** The name of the family. It is the first part of each right of the family. */
  readonly name: string;
  /** The title that a person sees. */
  readonly title: string;
  /** The procedures of the family. */
  readonly procedures: readonly AppProcedure[];
}

/** The part of the needs of a manifest that names rights. */
export interface AppRightsNeeds {
  /** The names of the rights, for example `tables.read`. */
  readonly rights?: readonly string[] | undefined;
}

/** This function makes a family. `levels` gives the names of the procedures of each level of rights. */
function family(name: string, title: string, levels: Readonly<Record<string, readonly string[]>>): AppFamily {
  const procedures = Object.entries(levels).flatMap(([level, names]) => names.map((procedure) => Object.freeze({ name: procedure, right: `${name}.${level}` })));
  return Object.freeze({ name, title, procedures: Object.freeze(procedures) });
}

/** The families of the SDK. A procedure that is not in this list is not open to an app. */
export const APP_FAMILIES: readonly AppFamily[] = Object.freeze([
  family("tables", "Tables and their rows", {
    // The procedures of a catalog save nothing: each one gets the catalog as its input, or reads it from a store
    read: [
      "datastore.tables",
      "datastore.rows",
      "datastore.query",
      "datastore.capabilities",
      "datastore.access.check",
      "datastore.access.name",
      "datastore.access.reach",
      "datastore.catalog.check",
      "datastore.catalog.change",
      "datastore.catalog.fromGraphql",
      "datastore.catalog.fromRows",
      "datastore.catalog.fromSchemas",
      "datastore.catalog.fromText",
      "datastore.catalog.needs",
      "datastore.catalog.part",
      "datastore.catalog.tables",
      "datastore.catalog.toSchemas",
      "datastore.catalog.toText",
      "datastore.file.list",
      "datastore.file.read",
      "datastore.query.bind",
      "datastore.query.name",
      "datastore.query.expand",
      "datastore.explain",
      "datastore.fault.list",
      "datastore.data.get",
      "datastore.data.list",
      "datastore.data.stream",
      "datastore.document.indexes",
      "datastore.document.map",
      "datastore.document.query",
      "datastore.document.search",
      "datastore.document.span",
      "datastore.document.toNames",
      "datastore.document.toStored",
      "datastore.document.unmap",
      "datastore.graph.get",
      "datastore.graph.list",
      "datastore.graph.find",
      "datastore.graph.indexes",
      "datastore.key.scan",
      "datastore.bucket.read",
      "datastore.bucket.versions",
      "datastore.feature.list",
      "datastore.search",
      "datastore.graphql.schema",
      "datastore.graphql.query",
    ],
    write: ["datastore.rowSave", "datastore.rowDelete", "datastore.data.write", "datastore.data.writeMany", "datastore.data.patch", "datastore.data.delete", "datastore.data.transact", "datastore.graph.set", "datastore.graph.delete", "datastore.key.set", "datastore.key.add", "datastore.bucket.put", "datastore.bucket.delete", "datastore.bucket.restore", "datastore.bucket.sweep", "datastore.entries.save", "datastore.entries.delete", "datastore.graphql.mutate"],
    // The definitions of a store show each of its containers, so a read of them is not in the level read.
    // A text in the language of a store can use each table, so no right on one table is sufficient
    manage: ["datastore.tableMake", "datastore.change", "datastore.store.change", "datastore.store.import", "datastore.store.drift", "datastore.migration.plan", "datastore.migration.run", "datastore.native.read", "datastore.native.write"],
  }),
  family("workflows", "Workflow documents", {
    // The host makes the procedures `workflows.*` of its saved workflows, as it makes those of the tables
    read: ["workflow.check", "workflow.outputChoices", "workflows.list", "workflows.read", "workflows.readRun"],
    write: [
      "workflow.create",
      "workflow.set",
      "workflow.setName",
      "workflow.setWorkspace",
      "workflow.addTrigger",
      "workflow.addJob",
      "workflow.removeJob",
      "workflow.renameJob",
      "workflow.setNeed",
      "workflow.addStep",
      "workflow.addProcedureStep",
      "workflow.moveStep",
      "workflow.removeStep",
      "workflow.takeOutput",
      "workflows.save",
      "workflows.remove",
      "workflows.run",
    ],
  }),
  family("pages", "Pages and their components", {
    // A draw starts read procedures of other families. Each one needs its own right: see `exposeOfRights`
    read: ["components.list", "components.describe", "components.rank", "components.validate", "components.draw", "charts.check", "charts.propose", "pages.read", "pages.draw"],
    write: ["pages.change"],
  }),
  family("apps", "Apps and their manifests", {
    read: ["apps.check", "apps.describe", "apps.ofArtifact", "apps.families", "apps.rightsOfCall", "apps.checkNeeds", "apps.diff", "apps.applyChanges", "apps.nextSteps", "apps.checkInstructions"],
  }),
]);

/** The families that are not open to an app, also when a host has procedures of them. A manifest cannot name a right of them. */
export const WAITING_FAMILIES: readonly string[] = Object.freeze(["access", "events"]);

/** The right of each procedure of the families. */
const RIGHT_OF: ReadonlyMap<string, string> = new Map(APP_FAMILIES.flatMap((one) => one.procedures.map((procedure) => [procedure.name, procedure.right] as const)));

/** The names of the known rights, in the order of the families. */
export const APP_RIGHTS: readonly string[] = Object.freeze([...new Set(RIGHT_OF.values())]);

/** The rights that only read, in the order of the families. A host gives a call that writes nothing only these rights. */
const READ_RIGHTS: ReadonlySet<string> = new Set(APP_RIGHTS.filter((right) => right.endsWith(".read")));

/** This function gives the right that a call of a procedure needs, or undefined for a procedure outside the families. */
export function rightOfProcedure(procedure: string): string | undefined {
  return RIGHT_OF.get(procedure);
}

/**
 * This function gives the rights of a call: the needs of the app that the caller also has. The result has the order of
 * the needs, and each right comes one time. An app with no `rights` in its needs gets no right.
 *
 * @param needs - The needs part of the manifest of the app.
 * @param callerRights - The names of the rights of the caller.
 */
export function rightsOfCall(needs: AppRightsNeeds, callerRights: readonly string[]): string[] {
  const caller = new Set(callerRights);
  return [...new Set(needs.rights ?? [])].filter((right) => caller.has(right));
}

/** This function gives the rights of a list that only read. A right that no family has does not pass. */
export function readRights(rights: readonly string[]): string[] {
  return rights.filter((right) => READ_RIGHTS.has(right));
}

/**
 * This function gives the rights that a list of procedures needs, in the order of the families. A host gives the names
 * of its procedures, and gets the rights that a manifest can name there. Thus the host has no map of its own.
 *
 * It throws a `RangeError` for a name that no family has. A wrong name in the list of a host is an error at its start.
 *
 * @param procedures - The names of the procedures, for example `datastore.rows`.
 */
export function rightsOfProcedures(procedures: Iterable<string>): string[] {
  const needed = new Set<string>();
  for (const name of procedures) {
    const right = rightOfProcedure(name);
    if (right === undefined) throw new RangeError(`No right of an app gives "${name}", so a host cannot open it to an app.`);
    needed.add(right);
  }
  return APP_RIGHTS.filter((right) => needed.has(right));
}

/**
 * This function gives the reason why the rights of a call do not permit a procedure, or undefined when they permit it.
 * The check of a manifest and the scope of a running call use this one rule.
 *
 * @param rights - The result of `rightsOfCall`, or the rights in the needs of a manifest.
 * @param procedure - The name of the procedure, for example `datastore.rowSave`.
 * @param open - The names of the procedures that the host opens to an app. The default is each procedure of the families.
 */
export function refusalOfCall(rights: readonly string[], procedure: string, open?: ReadonlySet<string>): string | undefined {
  const right = open === undefined || open.has(procedure) ? rightOfProcedure(procedure) : undefined;
  if (right === undefined) return `No right of an app gives "${procedure}".`;
  return rights.includes(right) ? undefined : `"${procedure}" needs the right "${right}", and this call does not have it.`;
}

/**
 * This function tells if the rights of a call permit a procedure. It refuses each procedure outside the families, also
 * with each right. `refusalOfCall` gives the reason of a refusal.
 *
 * @param rights - The result of `rightsOfCall`.
 * @param procedure - The name of the procedure, for example `datastore.rowSave`.
 */
export function permitsProcedure(rights: readonly string[], procedure: string): boolean {
  return refusalOfCall(rights, procedure) === undefined;
}

/** This function gives the names of the procedures that the rights of a call permit, in the order of the families. */
export function proceduresOfRights(rights: readonly string[]): string[] {
  return APP_FAMILIES.flatMap((family) => family.procedures.map((procedure) => procedure.name)).filter((name) => permitsProcedure(rights, name));
}

/**
 * This function gives the name of the procedure of a path, by the rule of `pathToKey` of `@procedures/client`.
 * In a part, `%` is `%25` and `.` is `%2E`.
 * The copy keeps the client and its packages out of the bundle of a browser. A test compares the two.
 */
function nameOfPath(path: ProcedurePath): string {
  // path-check: a browser entry with no import that runs cannot load the codec. A test compares the two.
  return path.map((part) => part.replaceAll("%", "%25").replaceAll(".", "%2E")).join(".");
}

/**
 * This function gives the expose rule of a call of an app: true for each procedure that the rights permit. A host gives
 * the rule to its server for each caller, for example in the option `exposeTo` of `ProcedureServer`.
 *
 * The server applies the one rule to the call and to each nested call whose name is data. Thus `pages.draw` starts only
 * the read procedures that the app can also call directly.
 *
 * ```ts
 * exposeTo: (principal) => exposeOfRights(rightsOfCall(manifest.needs, rightsOf(principal)))
 * ```
 *
 * @param rights - The result of `rightsOfCall`.
 */
export function exposeOfRights(rights: readonly string[]): (path: ProcedurePath) => boolean {
  return (path) => permitsProcedure(rights, nameOfPath(path));
}
