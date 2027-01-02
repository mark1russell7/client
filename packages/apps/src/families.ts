/**
 * The procedure families of the app SDK, joined with the procedures of a host.
 *
 * The SDK of an app is a set of typed procedures of the platform. Each procedure carries the right that a call of it needs,
 * in the field `appRight` of its metadata. The rules of the rights are in `@procedures/access/app-rights`.
 *
 * - `appRightsOf` gives the rules for the procedures of a registry, on top of the list `APP_FAMILIES`.
 * - The functions of this module with no list, for example `refusalOfCall`, use only `APP_FAMILIES`.
 *
 * The families have no schema. `servedFamilies` joins them with the procedures of a host, and gives their schemas.
 */

import { appFamiliesOf, appFamily, createAppRights, type AppFamily, type AppProcedure, type AppRights, type AppRightSource } from "@procedures/access/app-rights";
import type { ProcedureEntry } from "@procedures/client";

export { rightsOfCall } from "@procedures/access/app-rights";
export type { AppFamily, AppProcedure, AppRights, AppRightsNeeds, AppRightSource } from "@procedures/access/app-rights";

/**
 * The families of the SDK for a check with no registry. It also has the names of the procedures that a host makes.
 * A procedure of a registry carries its own right, and `appRightsOf` adds it. Thus a new procedure needs no change here.
 */
export const APP_FAMILIES: readonly AppFamily[] = Object.freeze([
  appFamily("tables", "Tables and their rows", {
    // The ten procedures of a catalog save nothing: each one gets the catalog as its input, or reads it from a store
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
  appFamily("workflows", "Workflow documents", {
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
  appFamily("pages", "Pages and their components", {
    // A draw starts read procedures of other families. Each one needs its own right: see `exposeOfRights`
    read: ["components.list", "components.describe", "components.rank", "components.validate", "components.draw", "charts.check", "charts.propose", "pages.read", "pages.draw"],
    write: ["pages.change"],
  }),
  appFamily("apps", "Apps and their manifests", {
    read: ["apps.check", "apps.describe", "apps.ofArtifact", "apps.families", "apps.rightsOfCall", "apps.checkNeeds", "apps.diff", "apps.applyChanges", "apps.nextSteps", "apps.checkInstructions"],
  }),
]);

/** The families that have no procedure yet. A manifest cannot name a right of them. */
export const WAITING_FAMILIES: readonly string[] = Object.freeze(["access", "events"]);

/** The rules of the rights for `APP_FAMILIES`. They are the default of each check. */
export const DEFAULT_APP_RIGHTS: AppRights = createAppRights(APP_FAMILIES);

/** The names of the rights of `APP_FAMILIES`, in the order of the families. */
export const APP_RIGHTS: readonly string[] = DEFAULT_APP_RIGHTS.names;

/** This function gives the right that a call of a procedure of `APP_FAMILIES` needs, or undefined. Refer to `AppRights`. */
export const rightOfProcedure: AppRights["rightOfProcedure"] = DEFAULT_APP_RIGHTS.rightOfProcedure;

/** This function gives the rights of a list that only read. Refer to `AppRights`. */
export const readRights: AppRights["readRights"] = DEFAULT_APP_RIGHTS.readRights;

/** This function gives the rights that a list of procedures needs. It throws a `RangeError` for a name that no family has. */
export const rightsOfProcedures: AppRights["rightsOfProcedures"] = DEFAULT_APP_RIGHTS.rightsOfProcedures;

/** This function gives the reason why the rights of a call do not permit a procedure, or undefined. Refer to `AppRights`. */
export const refusalOfCall: AppRights["refusalOfCall"] = DEFAULT_APP_RIGHTS.refusalOfCall;

/** This function tells if the rights of a call permit a procedure of `APP_FAMILIES`. Refer to `AppRights`. */
export const permitsProcedure: AppRights["permitsProcedure"] = DEFAULT_APP_RIGHTS.permitsProcedure;

/** This function gives the names of the procedures of `APP_FAMILIES` that the rights of a call permit. */
export const proceduresOfRights: AppRights["proceduresOfRights"] = DEFAULT_APP_RIGHTS.proceduresOfRights;

/** This function gives the expose rule of a call of an app, for `APP_FAMILIES`. Refer to `AppRights`. */
export const exposeOfRights: AppRights["exposeOfRights"] = DEFAULT_APP_RIGHTS.exposeOfRights;

/**
 * This function gives the rules of the rights for the procedures of a host. It starts from `APP_FAMILIES`, and it adds the
 * right that each procedure carries. Thus a new procedure of a package opens with no release of this package.
 *
 * It throws a `RangeError` for a right with a bad form, and for a read right on a procedure that declares a write.
 *
 * @param procedures - The procedures of the host, for example `registry.getAll()`.
 */
export function appRightsOf(procedures: Iterable<AppRightSource>): AppRights {
  return createAppRights(appFamiliesOf(procedures, APP_FAMILIES));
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

/**
 * This function joins the families with the procedures of a host.
 *
 * @param entries - The procedures of the host, as `describeRegistry` of `@procedures/client` gives them.
 * @param appRights - The rules of the host, as `appRightsOf` gives them. The default is the list `APP_FAMILIES`.
 */
export function servedFamilies(entries: readonly ProcedureEntry[], appRights: AppRights = DEFAULT_APP_RIGHTS): ServedFamily[] {
  const byName = new Map(entries.map((entry) => [entry.key, entry]));
  return appRights.families.map(({ name, title, procedures }) => ({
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
