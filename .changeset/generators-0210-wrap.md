---
"@procedures/generators": minor
"@procedures/compiler": patch
"@procedures/sqlite": patch
---

`@procedures/generators` takes `@mark1russell7/rigor-generators` 0.2.10. The package gives 36 of the 40 functions of the library as procedures, in the namespace `generators`.

- New procedures: `productRows`, `matrixRows`, `breaksRule` and `coveringSubset` give the rows of a test design, with the forbidden combinations of the library. `logGamma`, `logBeta` and `betaShares` give the functions of a beta law. `oneAtATimePoints` gives the points of a one-at-a-time design.
- `coveringRows` and `tupleCoverage` take the new option `forbid`.
- The input of `generators.sha256Hex` is `{ "value": "abc" }`. Before, it was `{ "text": "abc" }`, because the library renamed the parameter. The procedure takes a text. A `Uint8Array` has no JSON form yet (item d40-bytes-codec).
- `createSha256` has no procedure. It gives an object with the methods `update` and `digest`.

The generator of `@procedures/compiler` has a new rule. A parameter of a union type with some members that are not JSON takes the members that are JSON. An example is the string of `string | Uint8Array`. The procedure then takes a part of the inputs of the function, so each input is correct. The description of the parameter names the other members.

A definition and an output do not get this rule. There, the value can be a member that is not JSON.

In `@procedures/sqlite`, the rule changes the detail of three exemptions, but no procedure. `ensureProjection`, `openCheckedEventLog` and `openEventLog` stay exempt for a different part of their signature.

`@procedures/generators` gets a MINOR: the rule for 0.x gives a MINOR for a breaking change. The input of `generators.sha256Hex` changes its property `text` to `value`. `@procedures/compiler` and `@procedures/sqlite` get a PATCH: the rule for 0.x gives a PATCH for a new feature and for a fix.
