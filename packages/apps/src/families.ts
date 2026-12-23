/**
 * The procedure families of the app SDK, and the right that each procedure needs.
 *
 * The SDK of an app is a set of typed procedures of the platform. A family holds the procedures of one subject, for
 * example tables. A right has the form `<family>.<level>`, for example `tables.read`. Each procedure needs one right.
 *
 * This list has no schema. The schema of a procedure is in its package or in the host, and a second copy goes out of
 * date. `servedFamilies` joins the list with the procedures of a host, and gives their schemas.
 */

import type { ProcedureEntry } from "@procedures/client";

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

/** A procedure of the SDK, with the description and the schemas that a host gives. */
export interface ServedProcedure extends AppProcedure {
  /** This value is true when the host has the procedure. A procedure that the host does not have has no more fields. */
  readonly served: boolean;
  /** What the procedure does, in words. */
  readonly description?: string;
  /** The JSON Schema of the input. */
  readonly input?: unknown;
  /** The JSON Schema of the output. */
  readonly output?: unknown;
}

/** A family of the SDK, with the facts that a host gives for each procedure. */
export interface ServedFamily extends Omit<AppFamily, "procedures"> {
  /** The procedures of the family, in the order of the list. */
  readonly procedures: readonly ServedProcedure[];
}

/** This function makes a family. `levels` gives the names of the procedures of each level of rights. */
function family(name: string, title: string, levels: Readonly<Record<string, readonly string[]>>): AppFamily {
  const procedures = Object.entries(levels).flatMap(([level, names]) => names.map((procedure) => Object.freeze({ name: procedure, right: `${name}.${level}` })));
  return Object.freeze({ name, title, procedures: Object.freeze(procedures) });
}

/** The families of the SDK. A procedure that is not in this list is not open to an app. */
export const APP_FAMILIES: readonly AppFamily[] = Object.freeze([
  family("tables", "Tables and their rows", {
    // The five procedures of a catalog save nothing: each one gets the catalog as its input, or reads it from a store
    read: [
      "datastore.tables",
      "datastore.rows",
      "datastore.query",
      "datastore.capabilities",
      "datastore.catalog.check",
      "datastore.catalog.change",
      "datastore.catalog.fromGraphql",
      "datastore.catalog.fromSchemas",
      "datastore.catalog.needs",
      "datastore.catalog.toSchemas",
      "datastore.file.list",
      "datastore.file.read",
      "datastore.query.bind",
      "datastore.query.name",
      "datastore.query.expand",
      "datastore.explain",
      "datastore.data.get",
      "datastore.data.list",
      "datastore.document.indexes",
      "datastore.document.map",
      "datastore.document.query",
      "datastore.document.search",
      "datastore.document.span",
      "datastore.document.unmap",
      "datastore.graph.get",
      "datastore.graph.list",
      "datastore.graph.find",
      "datastore.graph.indexes",
      "datastore.feature.list",
      "datastore.search",
    ],
    write: ["datastore.rowSave", "datastore.rowDelete", "datastore.data.write", "datastore.data.patch", "datastore.data.delete", "datastore.data.transact", "datastore.graph.set", "datastore.graph.delete"],
    // A text in the language of a store can use each table, so no right on one table is sufficient.
    // The definitions of a store show each of its containers, so a read of them is not in the level read
    manage: ["datastore.tableMake", "datastore.change", "datastore.store.change", "datastore.store.import", "datastore.store.drift", "datastore.migration.plan", "datastore.migration.run", "datastore.native.read", "datastore.native.write"],
  }),
  family("workflows", "Workflow documents", {
    read: ["workflow.check", "workflow.outputChoices"],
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
    ],
  }),
  family("pages", "Pages and their components", {
    // A draw starts read procedures of other families. Each one needs its own right: see `exposeOfRights`
    read: ["components.list", "components.describe", "components.rank", "components.validate", "components.draw", "charts.check", "charts.propose", "pages.read", "pages.draw"],
    write: ["pages.change"],
  }),
  family("apps", "Apps and their manifests", {
    read: ["apps.check", "apps.describe", "apps.ofArtifact", "apps.families", "apps.rightsOfCall", "apps.checkNeeds", "apps.diff", "apps.applyChanges"],
  }),
]);

/** The families that have no procedure yet. A manifest cannot name a right of them. */
export const WAITING_FAMILIES: readonly string[] = Object.freeze(["access", "events"]);

/** The right of each procedure of the families. */
const RIGHT_OF: ReadonlyMap<string, string> = new Map(APP_FAMILIES.flatMap((one) => one.procedures.map((procedure) => [procedure.name, procedure.right] as const)));

/** The names of the known rights, in the order of the families. */
export const APP_RIGHTS: readonly string[] = Object.freeze([...new Set(RIGHT_OF.values())]);

/** This function gives the right that a call of a procedure needs, or undefined for a procedure outside the families. */
export function rightOfProcedure(procedure: string): string | undefined {
  return RIGHT_OF.get(procedure);
}

/**
 * This function joins the families with the procedures of a host.
 *
 * @param entries - The procedures of the host, as `describeRegistry` of `@procedures/client` gives them.
 */
export function servedFamilies(entries: readonly ProcedureEntry[]): ServedFamily[] {
  const byName = new Map(entries.map((entry) => [entry.key, entry]));
  return APP_FAMILIES.map(({ name, title, procedures }) => ({
    name,
    title,
    procedures: procedures.map((procedure): ServedProcedure => {
      const entry = byName.get(procedure.name);
      if (entry === undefined) return { ...procedure, served: false };
      return {
        ...procedure,
        served: true,
        ...(entry.description === undefined ? {} : { description: entry.description }),
        ...(entry.input === undefined ? {} : { input: entry.input }),
        ...(entry.output === undefined ? {} : { output: entry.output }),
      };
    }),
  }));
}
