---
"@procedures/compiler": patch
"@procedures/bench": patch
"@procedures/collections": patch
"@procedures/cue": patch
"@procedures/coeval": patch
"@procedures/collections-graph": patch
"@procedures/collections-summary-tree": patch
"@procedures/conventions": patch
"@procedures/crawler": patch
"@procedures/files": patch
"@procedures/generators": patch
"@procedures/geo": patch
"@procedures/highways": patch
"@procedures/ireko": patch
"@procedures/layout-contract": patch
"@procedures/market": patch
"@procedures/netdiag": patch
"@procedures/packing": patch
"@procedures/service": patch
"@procedures/site-pages": patch
"@procedures/statistics": patch
"@procedures/strategy-search": patch
"@procedures/testkit": patch
"@procedures/text": patch
"@procedures/typeset": patch
"@procedures/vex": patch
---

The exports manifest gives the correct form for more types, and the loader obeys the abort of its caller.

- A type that fails takes each definition that refers to it away, so no reference of a manifest points to nothing.
- In a union of records, a value goes to the member that accepts it and knows the most of its properties. A fault in a property of a member with a codec is now a `VALIDATION_ERROR`, and not a wrong value with no sign.
- A union can hold a function beside a codec, a list of functions, or a function in more than one branch.
- A tuple with a rest, an index signature with the key `number` or a template text, and a list that holds itself through its own name have correct schemas.
- An `undefined` item of a list or of a `Map` is `null` in an input and in an output. The new codec `undefined` gives the item back.
- An output type that is a class or an interface gives the named properties of its record, also in a list and in an argument of a sub-program.
- The abort of a call ends the read of an async sequence that waits with no end.
- The kind of a handle names the package that owns the class, also for a package that a workspace links.
- A function that the overlay exempts makes no constructed input, unless `constructors` names it. An unknown name in the overlay is an error of the generator.
- The instruction of a sub-program comes after the own text of the parameter, so a caller sees both.
- `program.check`, `program.compile`, `program.diagram` and `program.explain` accept the program as `{ "$literal": program }`. A client whose registry does not have these procedures uses this form, so it starts no call of the program.
- The manifests of the wrap packages have the new schemas and texts. No procedure came or went.

PATCH: repairs and additions, before 1.0.0.
