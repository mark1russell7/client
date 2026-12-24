---
"@procedures/compiler": patch
"@procedures/service": patch
"@procedures/strategy-space": patch
"@procedures/layout-contract": patch
---

The generator of a wrap keeps a member of a union that is an options object with an optional property that is not JSON. The member stays without that property, and `omitted` names it. Before, the generator dropped the full member. `service.failSpan` and `service.recoverSpan` thus keep their `Schedule` form with service 0.15.

`@procedures/service` has four new procedures: `service.descriptionOf`, `service.edgesOf`, `service.graphOf` and `service.nodeId`. A patch: each change is an addition.
