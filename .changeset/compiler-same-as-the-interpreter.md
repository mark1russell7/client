---
"@procedures/compiler": patch
"@procedures/json": patch
---

The compiled program and the check agree with the interpreter in more cases.

- With `failFast`, a failed task of `client.parallel` stops the next calls of its siblings in the compiled code also.
- A task that runs after an error keeps the values of its own iteration in `client.map` and `client.reduce`.
- A procedure that throws `undefined` gives the error text of the interpreter.
- The check of a program reports a `procedure.define` at the path of a procedure of the code, with the code `code-procedure`. The procedure keeps its effects.
- When a program defines a path more than one time, the check joins the effects of each body.
- The check of an input counts the code points of a text, and a `multipleOf` is exact on the decimal text. It reads Unicode patterns and examines the values of `patternProperties`.
- With a registry, the check accepts a complete input that the schema of the procedure accepts. A `pattern` that the check cannot decide gives a warning.
- The work of a check is in proportion to the schema and the value, and it has a limit.
- `examineShape` is a new export. It gives the problems of a value, and each rule that the check did not apply.
- `json.validate` lists each such rule in `unchecked`: a `$ref` with no target, a bad pattern, and a pattern that can take too long. The check counts the ways of a pattern on the text before it runs the pattern.

PATCH: repairs and additions, before 1.0.0.
