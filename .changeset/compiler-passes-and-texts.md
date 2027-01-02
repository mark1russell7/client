---
"@procedures/compiler": patch
---

The checks, the texts and the two forms of compiled code agree with the interpreter in more cases.

- A program that nests too deep gives the diagnostic `depth-limit`, not an overflow of the stack. The new option `maxDepth` sets the limit.
- A call of a path with no handler gives the diagnostic `no-handler`. The diagnostics have one fixed order.
- The closure code gives each call a new copy of a literal.
- The source text keeps one list of names for a chain, so its size grows with the count of steps.
- An error of a name shows the nearest ten names and the count of the others.
- A diagram marks the nearest visible node of each error. `program.diagram` takes `capability`, and its output has `ok`.
- The functions of `./api` are also the procedures `api.issues`, `api.build` and `api.read`, in the new entry `./api/module`.
- The new entry `./passes` has each pass and helper. The root entry keeps them with a deprecation mark.
- `compiler.wraps.check` and `compiler.wraps.generate` take the folder in the field `dir`. The field `package` stays as a deprecated name.
- The names `programModule`, `ProgramCheckOptions` and the types `Export*` of the overlay have a deprecation mark and a new name.

PATCH: repairs, new optional fields and new exports, before 1.0.0.
