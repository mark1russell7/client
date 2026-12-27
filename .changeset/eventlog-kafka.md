---
"@procedures/eventlog": patch
---

The event log runs on Kafka 2.4 or later: the address `kafka://[user:password@]host[:9092]/<log>` of `openEventBackend`, and the new exports `connectKafka` and `KAFKA_PORT` of `@procedures/eventlog/brokers`.
