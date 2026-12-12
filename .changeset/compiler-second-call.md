---
"@procedures/compiler": patch
"@procedures/generators": patch
"@procedures/geo": patch
"@procedures/algebra": patch
"@procedures/optional-read": patch
---

The generator of `@procedures/compiler` wraps three more kinds of export:

- A function that gives a function becomes one procedure with the inputs of the two calls. The procedure calls the first function, then the function that it gives, and gives the result. The new field `secondCall` of the procedure names the inputs of the second call. A rest parameter in the second call, or a second-call input with the name of a first-call input, stays unwrapped.
- A type that is an indexed access, a conditional type or a substitution gets the schema of its constraint.
- A function parameter that gives `T | Promise<T>` takes a sub-program that gives `T`. A function parameter that gives only a promise stays unwrapped.

Thus `@procedures/generators` gives more functions of `@mark1russell7/rigor-generators` as procedures, for example `generators.mulberry32`, `generators.sampler`, `generators.familyMap`, `generators.coveringRows` and `generators.shrinkPointAsync`. The tests of the package include property tests and a check of the spans of each call.

The same rule gives new procedures to three other wraps: `geo.pointLocator` and `geo.regionSimplifier`, `algebra.overValues`, and the five decoder makers of `optional.read` (`decodeArray`, `decodeFields`, `decodeOneOf`, `decodeOptional` and `decoderOf`). Thus each function of the entry `/read` of `@mark1russell7/optional` has a procedure.

A patch, as the rule for 0.x gives for a new feature.
