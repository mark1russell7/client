---
"@procedures/client": patch
---

The heartbeat of the WebSocket server is a schedule of the loop core of `@mark1russell7/service`, not a raw `setInterval`.

- A beat that is late does not move the later beats, and it does not cause a burst of beats.
- The new option `clock` of `WebSocketServerTransport` gives the clock of the heartbeat. A test gives a fake clock.

A patch: the option is new and optional, and no released export changes.
