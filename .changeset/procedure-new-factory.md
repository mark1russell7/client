---
"@procedures/procedure": patch
---

`procedure.new` adds a procedure to a module whose list is the return value of a function of `module.ts`, for example `createSinkProcedures(options)`. Before, it refused such a module. A function with two returns, or with no array literal in its return, gives an error that names the function, and nothing is written.
