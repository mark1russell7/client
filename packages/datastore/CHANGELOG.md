# @procedures/datastore

## 0.72.0

### Patch Changes

- 10e5d57: The new package `@procedures/datastore` has the catalog of a datastore as data. The entry `/catalog` gives the types of the table, column and link records, with stable ids, and the function `checkCatalog` with the rules C1 to C9. Each problem has its rule, its record and the path of the bad field. `CATALOG_OF_CATALOG` describes the three collections of a catalog in the form of each other catalog, and `catalogRows` gives the records as rows of these tables. The procedure `datastore.catalog.check` is the same check with a typed call. It gives a span, a point of the histogram `procedures.datastore.duration` and a log record for a failure. The package has no store. A patch, as the rule for 0.x gives for a new feature.
- Updated dependencies [52ceba6]
  - @procedures/client@0.72.0
