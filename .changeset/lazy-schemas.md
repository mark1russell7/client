---
"@procedures/client": patch
"@procedures/compiler": patch
---

The schemas of a procedure are built at their first use.

- `lazySchema(build)` of `@procedures/client` gives a schema that calls `build` one time, at the first validation or description. The registration and a copy of a procedure build nothing. The entry `./browser` has it too.
- `builtSchema(schema)` gives the schema that a lazy one stands for. Use it for a library that reads the identity of a schema.
- `exportsModule` of `@procedures/compiler` uses it for the input and the output of each procedure. The load of 95 manifests with 2451 procedures took about 1000 ms and 185 MB of heap. It now takes about 50 ms and 7 MB.
- The core procedures use it too. Their JSON Schemas are the same as before.

A patch: the rule for 0.x gives a PATCH for a new feature.
