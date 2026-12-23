---
"@procedures/netdiag": patch
---

A new wrap made from the types of its home: `@procedures/netdiag` has the functions of `@mark1russell7/netdiag`. They read the facts of a network, find the cause of a fault, and give the next probe and the next step.

Three procedures are written by hand. `netdiag.visitTarget` starts the standard probes of one target, and it sends packets only to the hosts in the grants of the caller. `netdiag.tools.availability` tells which outside tools start on this computer. `netdiag.standard` gives the standard catalog, its actions and its policy as JSON. `createNetdiagModule({ tools, clock, probes })` takes the settings of a host.

PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The new package adds procedures and changes no procedure of another package.
