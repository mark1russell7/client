---
"@procedures/client": patch
"@procedures/compiler": patch
---

An effect can name one origin of the network, for example `network:api.example.com`. The name `network` covers each origin, and an origin does not cover `network`. Thus a host can permit one API and refuse each other origin. A narrowing gives the meet of the two names. The admission, `permitsEffects`, `checkEffects`, the narrowing of the wire, the tool hints and the cache rules use the same order.

- New in `@procedures/client`: `networkResource(url)` gives the name of the origin of a URL. `coversResource`, `permitsResource`, `meetResource`, `joinResource` and `overlapsResource` give the order.
- New in `@procedures/compiler`: `apiOperationEffects(operation)` gives the effects of an `api-operation/1` document, with its origin. Two branches that read two origins have `network` in `mustEffects`.
- Each name with no part, for example `fs` or `collection:items`, has the same rules as before.
