---
"@procedures/eventlog": patch
---

A call to Kafka goes to the leader again when the partition has no leader or a new one, up to the time limit of the call. Before, a read or a write directly after the start of a topic could fail with "The Kafka partition was not ready". A server that is not the leader writes nothing, so the second try adds no second record.
