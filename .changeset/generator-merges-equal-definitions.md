---
"@procedures/compiler": patch
"@procedures/dag": patch
"@procedures/collections-graph": patch
"@procedures/geo": patch
"@procedures/optional": patch
"@procedures/optional-read": patch
"@procedures/strategy-search": patch
"@procedures/strategy-space": patch
---

The exports generator merges equal schema definitions into one. A generic type gave one definition for each use, for example `Err_E` and `Err_E_2` to `Err_E_9` in `@procedures/optional` with the same schema. Each tool schema carries the definitions that it reaches, so each copy cost tokens of context.

- Two definitions are equal when their schemas are equal after each reference points to its merged name. The merge repeats, so a definition that refers to two copies merges too. The first name by code unit stays.
- Two recursive definitions of the same shape merge. A cycle of two or more definitions merges only when its members were merged before.
- The manifests of seven wraps are made again. The manifest of `@procedures/optional` falls from 30 KB to 20 KB. The input and output of each procedure accept the same values as before. Only the names of the definitions change, and a name that stood for a copy is gone.

PATCH: before 1.0.0, a backward-compatible change raises PATCH. No procedure changes its path, its input or its output.
