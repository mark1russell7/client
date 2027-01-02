---
"@procedures/compiler": patch
---

The loader of an exports manifest keeps the owner of each object, and each error has a code and a path.

- The decode of a recursive union reads a value one time when a constant field tells its member.
- A cyclic output and an output with too many levels are errors with a code, the path of the value and the path of the procedure. A sub-program with too many levels is a `VALIDATION_ERROR`.
- The cause of an error keeps its shape when it is not an error. The errors of an `AggregateError` are in the JSON form.
- A function that gives an object of its input gives the handle of that input. Thus the object has one owner.
- An abort after the function gave its object closes the object.
- A failed close does not hide the reason of a refused handle. The error of the close goes to the span of the call.
- The load of a package is the span `exports.load`. The span of a call has the count of the items of a lazy sequence.

PATCH: repairs, before 1.0.0.
