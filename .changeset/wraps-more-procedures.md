---
"@procedures/collections": patch
"@procedures/collections-summary-tree": patch
"@procedures/cue": patch
"@procedures/optional": patch
"@procedures/service": patch
"@procedures/sqlite": patch
"@procedures/text": patch
"@procedures/bundle-mcp": patch
---

More functions of the libraries are procedures.

- `@procedures/collections`: the functions of a lazy sequence (`map`, `filter`, `flatMap`, `take`, `skip`, `chunk`, `window`, `zip` and the others), `toMap`, `ttlCache`, `lruCache` and `hasCapability`. A sequence gives a list of at most 100,000 items.
- `@procedures/collections-summary-tree`: `leaves`.
- `@procedures/cue`: `resolveFeatures`.
- `@procedures/optional`: `filter` and `tryCatch`. The error of `tryCatch` is a record with no stack.
- `@procedures/service`: `quotaStep`.
- `@procedures/sqlite`: `ensureProjection`, `listRecoveries` and `sqliteFault`. A host with a root refuses the first two.
- `@procedures/text`: `text.lines.textLines`, `text.redact.findSecretShapes`, `text.redact.findSecretShapesInValue` and `text.redact.redactSecretShapes`.
- `@procedures/bundle-mcp`: the list of the tools does not change. `mcpExclude` names the three new procedures of `@procedures/sqlite`.

A patch: the rule for 0.x gives a PATCH for a new feature. No export goes or changes its type.
