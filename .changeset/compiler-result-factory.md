---
"@procedures/compiler": patch
---

A constructed input can come from a function that gives a `Result` of `@mark1russell7/optional`. The value of an `Ok` goes to the function of the procedure. An `Err` refuses the call with `VALIDATION_ERROR`, and the message has the error of the function. The keyword `x-procedures-construct` then has the field `result`.

Such a function counts only when no other function gives the type itself. Thus the manifest of each other package stays the same.

PATCH: before 1.0.0, a backward-compatible feature raises PATCH.
