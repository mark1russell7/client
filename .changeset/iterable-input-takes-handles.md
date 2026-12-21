---
"@procedures/compiler": patch
"@procedures/collections": patch
---

An `Iterable` input takes a list or a handle of an iterable class of the package.

- The generator gives a parameter of an `Iterable` type the schema `anyOf`: first the handle of each iterable class of the package, then the list. When the type of the items holds a type parameter, the input takes each iterable class. Else the class must agree with the type of the items.
- The loader gets an object from the handle scope only for a value with the form of a handle. Before, a procedure with a handle input needed a scope also for a call with a list.
- A procedure with such an input stays an operator of sub-programs. The operator takes only the list, because a sub-program has no handle scope.
- `@procedures/collections`: `collections.toArray`, `collect`, `count`, `reduce` and the other functions of an iterable take the handle that `collections.range` or a constructor of a collection gives. Their effects now read the scope `handles`.

A patch: the rule for 0.x gives a PATCH for a new feature, and a list input works as before.
