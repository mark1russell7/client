---
"@procedures/client": patch
"@procedures/peer": patch
---

The import of `@procedures/peer` builds no schema.

- The schemas of `server.*`, `manifest.*`, `session.copy.*`, `host.*` and the event publisher are built at their first use. The import of the peer and the client built 349 schemas before.
- `zodAdapter` keeps a schema of `lazySchema` lazy. Before, it built the schema immediately.
