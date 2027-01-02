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
- A parameter of the type `object` also takes a list. A text with a pattern has the field `pattern`.
- The field `omitted` names the parameters that a constructed input leaves out.

PATCH: each input that was valid stays valid, except a text that does not agree with the template of its type.
