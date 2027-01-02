---
"@procedures/compiler": patch
---

The typed SDK and the OpenRPC document keep more facts of the manifest.

- Each definition of a schema gets one named type, for example `FilesReadInput_Range`. A `$ref` names this type.
- A tuple gives a tuple type, in the form of draft-07 and in the form of 2020-12.
- The keywords beside `anyOf` and `oneOf`, and each part of `allOf`, give an intersection.
- A required name with no property stays in the type. `patternProperties` gives an index signature.
- A deprecated procedure has the tag `@deprecated`.
- The new option `streams` of `toTypeScriptSdk()` and `sdk.typescript` is for a stream with no end. Its method then gives an `AsyncIterable` through `SdkClient.stream()`. Without the option, the method gives a promise as before, with a warning in its comment.
- Two paths with one type name get a hash of their own path as the suffix, not a number.
- The OpenRPC document has `x-unbounded-stream`, and the schema `false` stays a schema that takes no value.
- `SdkOpenrpcOutput` is the type `OpenRpcDocument`, and the output schema of `sdk.openrpc` has each field of a method.
- `sdk.openrpc` and `sdk.typescript` give `NOT_FOUND` with the list of the namespaces for a namespace with no procedure. The empty text is not a namespace.

PATCH: repairs and a new optional field, before 1.0.0.
