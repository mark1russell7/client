---
"@procedures/eventlog": patch
---

The event log can be on a message broker, and one address picks the backend.

- The new entry `@procedures/eventlog/brokers` has `openEventBackend`. Its address is `memory:`, `sqlite:<path>`, `nats://host/<log>` or `redis://host/<log>`. It gives a log and its doorbell, and no code of a producer or a consumer changes.
- `Broker` is the contract of a broker: a conditional publish, the last record of a key, a read from a position, a removal and a ring. `openBrokerLog` makes a log on it. `connectNats`, `connectRedis` and `createMemoryBroker` give a broker.
- Each call of a broker has a span and a point of `messaging.client.operation.duration`. A failure gives a log record.
- The package has no new dependency. The connection has no TLS in this version.

A patch: the rule for 0.x gives a PATCH for a new feature. No export goes away.
