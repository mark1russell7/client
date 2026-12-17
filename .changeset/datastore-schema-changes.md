---
"@procedures/datastore": patch
---

Typed changes of a catalog. The entry `./catalog` has `applyChanges`, `undoChanges` and `readersOf`. A rename writes one record. A drop keeps the record, and it is refused when a view or a formula reads the record.

`schemaAlgebra` is the change algebra for the versions and proposals of `@mark1russell7/coeval`. The procedure `datastore.catalog.change` applies changes and gives their words and their undo. `openDatastore` refuses a change that the rows in the store do not follow. It reads the rows only for a stricter rule.
