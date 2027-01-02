---
"@procedures/compiler": patch
---

The generator of an exports manifest gives a procedure for more functions, and its schemas agree with the types.

- A parameter with an `undefined` member can be absent. A parameter of the type `unknown` stays necessary.
- The description of a template literal type has the text of the type. The type `object` takes a list and an object. A branded number, bigint or boolean is its primitive value.
- `NonNullable` of a named union with `null` has no `null`.
- Each error class of JavaScript has the codec `error`. A type that extends `Error` keeps its own JSON fields, and its output does not fail.
- An output `T | Promise<T>` is the value of the promise. Each built-in iterator type is the list of its items.
- A function with a `this` parameter gets an exemption, because a procedure has no `this`.
- A namespace export has one exemption with the names of its functions, and the new reason `namespace`.
- A destructured parameter gets a name that no other parameter has.
- A rest parameter of the type `any` is a list, and another value is an error.
- A parameter of a base class takes the handle of a subclass. A second class with the same name gets a kind of its own.
- A record with a factory that takes no JSON gets a handle.
- A function that takes a handle and gives no value writes `handles`.
- The field `omitted` and the description name the parameters that a constructed input leaves out.
- The text of a sub-program names the JSON form of each parameter with a codec.
- A definition that holds itself does not hide an `Iterable` or a function in the input of a sub-program.
- A type name with no ASCII letter gives the definition `Type`.
- The store of parsed files has a limit.

Make the manifest of each wrapped package again after this release.

PATCH: repairs and a new exemption reason, before 1.0.0.
