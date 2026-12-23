---
"@procedures/datastore": patch
---

The new function `fallbackStrategy` selects the transport of a live query. It tries its strategies in their order, for example a WebSocket, then an HTTP stream, then a poll. It keeps the first one that gives a message.
