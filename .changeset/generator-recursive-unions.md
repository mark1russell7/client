---
"@procedures/compiler": patch
"@procedures/generators": patch
"@procedures/geo": patch
---

The exports generator keeps the name of a union that holds itself. TypeScript makes one flat union of `Expr | undefined` and of `Envelope | Expr`, so the name `Expr` was lost there. The generator then walked the type to its limit of 64 levels, and the function had no procedure or a schema with fewer members.

- A named union that holds itself stays one member of a larger union, as a reference to its definition. Each other union gives the same schema as before.
- An optional field that is only `undefined`, for example `weight?: undefined`, tells the members of a union apart. It holds no JSON value, so the schema leaves it out. Before, such a field gave the function no procedure.
- The manifests of `@procedures/generators` and `@procedures/geo` are made again. A copy of the members of a recursive union is now a reference. The input and output of each procedure accept the same values.

PATCH: before 1.0.0, a backward-compatible fix raises PATCH.
