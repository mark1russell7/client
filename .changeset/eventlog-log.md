---
"@procedures/eventlog": patch
---

The new function `openLog` opens a log of durable events in a table of a SQLite connection. It has the append, the read with a cursor, the ack of a consumer and the positions of the consumers. The append examines the envelope, the catalog entry, the producer, the JSON Schema of the data, an access rule and a daily byte budget of each producer. The log sets the time of the append and the actor. A patch, as the rule for 0.x gives for a new feature.
