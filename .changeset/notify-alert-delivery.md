---
"@procedures/notify": patch
---

New: the entry `@procedures/notify/alert-delivery` delivers the alert notices of `@mark1russell7/otel-sink` through ntfy, Pushover and email. Set `SINK_ALERT_DELIVERY=@procedures/notify/alert-delivery` for the command `otel-sink`. `alertCallsOf` gives the procedure calls of a notice as data. PATCH: an additive change of the client group (D13).
