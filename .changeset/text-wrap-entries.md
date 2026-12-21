---
"@procedures/compiler": patch
"@procedures/text": patch
---

`@procedures/text` gives the functions of the other entries of `@mark1russell7/text` as procedures, at `text.<entry>.<function>`.

- The 21 other entries have a manifest, and 36 of their 50 functions have a procedure. Examples are `text.bm25.bm25Rank`, `text.redact.redactSecrets`, `text.passage.splitPassages` and `text.classNames.classNames`. Each procedure has no effects.
- The new exports `textEntryManifests` and `textEntryProcedures` give the manifests and the procedures. A manifest gives the reason for each function with no procedure.
- The procedures at `text.<function>`, `text.load` and `text.search` do not change.

`@procedures/compiler`: one `wrap.json` can wrap many entries of a home.

- The new field `entries` of `wrap.json` lists more entries, each with its namespace, its manifest file and its overlay. A file with no `entries` works as before.
- `procedures-wraps`, `checkWrap()` and `writeWrap()` read each entry. The coverage of `writeWrap()` is the sum over the entries.
- The entry `./wraps` has the new function `wrapEntriesOf()` and the new type `WrapEntry`.

A patch, as the rule for 0.x gives for a new feature.
