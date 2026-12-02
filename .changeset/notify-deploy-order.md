---
"@procedures/notify": patch
---

`twilioServerlessDeploy` takes an optional `order` in the plan. When the live build has a higher order, the deploy changes nothing and gives the live order in `newer`. So older code does not replace newer code.
