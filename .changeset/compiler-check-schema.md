---
"@procedures/compiler": patch
"@procedures/json": patch
---

The check of a program agrees with the schema of the procedure that it examines.

- When the JSON Schema refuses an input that the schema of the registry accepts, the check does not refuse the program.
- The check joins the effects of each body that a path can have, also when a program defines the path two times.
- `procedure.define` at the path of a code procedure is the new problem `code-procedure`, because it fails at each run.
- The lengths of a text count code points, `multipleOf` is exact, and `patternProperties` applies.
- The new function `examineShape` also gives each rule that it did not apply. A check has a limit of work.
- `json.validate` lists those rules in `unchecked`. It does not run a pattern that can take too long on its text.

PATCH: repairs and a new export, before 1.0.0.
