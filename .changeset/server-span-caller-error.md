---
"@procedures/client": patch
---

`tracingInterceptor` follows the rule of OpenTelemetry for a server span: a caller error leaves the status of the span unset. A caller error has a code that `errorCodeToHTTPStatus` gives a 4xx status, for example `VALIDATION_ERROR`, `FORBIDDEN` or `NOT_FOUND`. The span keeps `error.type`, `rpc.status_code`, `procedure.error.code` and the exception event. A server error, an unknown code, a nested call and a client call keep the status of an error. Thus an SLO of the server spans does not count caller errors as bad calls.
