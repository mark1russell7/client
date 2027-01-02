---
"@procedures/bench": patch
"@procedures/coeval": patch
"@procedures/collections": patch
"@procedures/conventions": patch
"@procedures/generators": patch
"@procedures/geo": patch
"@procedures/netdiag": patch
"@procedures/optional": patch
"@procedures/predicates": patch
"@procedures/quantity": patch
"@procedures/service": patch
"@procedures/site-pages": patch
"@procedures/sqlite": patch
"@procedures/ste-lint": patch
"@procedures/strategy-space": patch
"@procedures/testkit": patch
"@procedures/text": patch
---

The manifests are made again with the repaired generator. No procedure, no path and no effect changes.

- A parameter whose type has an `undefined` member can be absent.
- A parameter of the type `object` also takes a list. The description of a template literal type has the text of the type.
- The field `omitted` names the parameters that a constructed input leaves out.

PATCH: each input that was valid stays valid.
