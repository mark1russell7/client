---
"@procedures/vex-compiler": patch
---

A new wrap: `@procedures/vex-compiler` prints a formula as a standalone ES module. A build calls it, and the module needs no library at run time.

- `vex.compiler.emitModule` gives the source of the module of one formula, or the reason that it has none.
- `vex.compiler.emitSheetModule` gives the source of the module of the formula columns of a sheet.

The two are written by hand, because a domain of the home holds functions. The input names the domains, as the procedures of `@procedures/vex` do. That package has the names in its new entry `./domains`.

PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The new package adds procedures and changes no procedure of another package.
