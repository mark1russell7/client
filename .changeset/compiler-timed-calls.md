---
"@procedures/compiler": patch
---

The compiled program gives the result of the interpreter also when its calls take time.

- With `failFast`, a parallel task starts no call after the first error.
- Each iteration of `map` and `reduce` has its own values, so parallel iterations do not share a variable.
- A procedure that throws `undefined` gives the error of the interpreter.

PATCH: repairs, before 1.0.0.
