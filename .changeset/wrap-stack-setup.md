---
"@procedures/stack-setup": patch
---

A new wrap of kind 1, made from the types of its home, with no procedure written by hand: `@procedures/stack-setup` has 29 of 29 functions of the root entry and the entry `./schema` of `@mark1russell7/stack-setup`. The procedure `stack.setup.setupScript` gives the setup script of a host, `stack.setup.checkSetup` gives the faults of a setup layer, and `stack.setup.profileOrder` gives the order of its profiles. `stack.setup.schema.parseSetup` reads a layer from JSON.

The wrap is pure. `wraps.programs.json` has one new program, which joins `stack-setup` and `generators`.

PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The new package adds procedures and changes no procedure of another package.
