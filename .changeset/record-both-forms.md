---
"@procedures/compiler": patch
"@procedures/collections": patch
"@procedures/collections-summary-tree": patch
---

A record handle takes two forms in an input: a handle or the inline object. The inline object is the record with a sub-program for each function field. Before, a record that no pure factory gives was a handle only, so the inline form was dropped, for example the record `Handler` of a package with effects that are not pure.

- The input schema of such a record is `anyOf` a handle or the inline object. The handle stays the first member. An output stays a handle only.
- The loader opens each form. A value with the one key `handle` comes from the handle scope of the caller. Any other object is the inline form, and its sub-programs become functions. An inline record with its own field `handle` is no longer read as a handle.
- The generator gives no inline form in three cases: the input names more than one record, another member of the input has a sub-program, or the record is not JSON in an input.
- The manifests of `@procedures/collections` and `@procedures/collections-summary-tree` are written again. Each procedure that takes a record accepts the inline form too, and no procedure changes its output. The manifests grow, because each use of a generic record has its own definition.

PATCH for each package: before 1.0.0, a backward-compatible feature raises PATCH. Each input accepts more values than before, and no value that was accepted is refused.
