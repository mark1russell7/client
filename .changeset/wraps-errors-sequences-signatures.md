---
"@procedures/compiler": patch
---

The generator of exports manifests makes a procedure for more functions.

- An `Error` has the codec `error`: a record of `name`, `message`, `code`, `errno`, `errcode` and `cause`. The record has no stack. The field `errors` of the overlay names the parameters of the type `unknown` that take an error.
- A generator or an `Iterable` at the top of an output is a list, with the codec `iterated`. The loader stops at 100,000 items (`MAX_ITERATED_ITEMS`) with an error.
- The input leaves out an optional option whose type is not JSON, for example a callback with no result. The new field `omitted` of a procedure names each one.
- The field `signature` of the overlay names one signature of a function with more than one.
- The key of a record of any key (`keyof any`) is a string or a number.
- An entry of `wraps.unwrapped.json` can have the field `procedure`: the path of the procedure that covers the function.

A patch: the rule for 0.x gives a PATCH for a new feature. An old manifest gives the same procedures as before.
