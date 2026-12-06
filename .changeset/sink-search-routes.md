---
"@procedures/sink": patch
---

The procedures `sink.traces` and `sink.names` read the routes `GET /api/traces` and `GET /api/names` of the sink. The procedure `sink.logs` takes `text`: only the records whose body contains the text. A patch, as the rule for 0.x gives for a new feature.
