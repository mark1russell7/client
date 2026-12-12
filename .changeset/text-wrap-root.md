---
"@procedures/text": patch
---

`@procedures/text` gives the functions of the root entry of `@mark1russell7/text` as procedures, in the namespace `text`.

- The generator of `@procedures/compiler` writes each procedure from the types of the entry: the six escapes, `countOf`, `searchKey`, `wordSearch` and `errorMessage`. Each procedure has no effects.
- `text.wordSearch` takes the query and the text in one input, and tells if the text has each word of the query.
- The new exports `textManifest` and `textHomeProcedures` give the manifest and the generated procedures.
- `text.load` and `text.search` do not change.

A patch, as the rule for 0.x gives for a new feature.
