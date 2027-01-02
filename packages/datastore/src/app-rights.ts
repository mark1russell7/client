/**
 * The right that a call of an app needs, for each procedure of this package. The module puts it in the field `appRight` of
 * the metadata, so a host reads it from its registry. A procedure of the module with no right here stops the import.
 */

import { appFamily, type AppFamily } from "@procedures/access/app-rights";

/** The rights of the procedures `datastore.*` of this package. */
export const DATASTORE_RIGHTS: AppFamily = /* @__PURE__ */ appFamily("tables", "Tables and their rows", {
  // The procedures of a catalog save nothing: each one gets the catalog as its input, or reads it from a store
  read: [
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
  write: ["datastore.data.write", "datastore.data.writeMany", "datastore.data.patch", "datastore.data.delete", "datastore.data.transact", "datastore.graph.set", "datastore.graph.delete", "datastore.key.set", "datastore.key.add", "datastore.bucket.put", "datastore.bucket.delete", "datastore.bucket.restore", "datastore.bucket.sweep", "datastore.entries.save", "datastore.entries.delete", "datastore.graphql.mutate"],
  // The definitions of a store show each of its containers, so a read of them is not in the level read.
  // A text in the language of a store can use each table, so no right on one table is sufficient
  manage: ["datastore.store.change", "datastore.store.import", "datastore.store.drift", "datastore.migration.plan", "datastore.migration.run", "datastore.native.read", "datastore.native.write"],
});
