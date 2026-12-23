---
"@procedures/datastore": minor
"@procedures/apps": patch
---

A person can change the definitions of a store as a text in the GraphQL schema language, in SQL or in JSON Schema.

- The procedure `datastore.catalog.fromText` gives the plan of a text: the typed changes, their words, their undo and the capabilities that they need. The same change in the three languages gives the same typed changes.
- A wrong text gives each problem with its line, its column and its reason.
- `datastore.catalog.toText` writes a catalog as a text, and names the parts that the text does not show.
- The entry `@procedures/datastore/definition-text` has `planOfText` and `textOfCatalog` with no procedure.
- The right `tables.read` of an app permits the two procedures, because they are pure.

A minor: new procedures and a new entry. `jsonc-parser` is a new dependency.
