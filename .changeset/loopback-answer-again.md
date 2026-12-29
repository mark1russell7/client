---
"@procedures/http": patch
"@procedures/geo": patch
---

A call of a public host survives a loopback answer of the resolver. On some machines, a public name resolves to a loopback address for a time, for example `127.0.0.2`.

- The host check of `@procedures/http` still refuses a loopback address, and connects to no such address. When all the addresses of a public name are loopback addresses, the check looks the name up again after a wait.
- The waits are 1, 2, 4 and then 8 seconds, less a random part. The whole time is at most 30 seconds, and it ends before the time limit of the call. The signal of the call stops it.
- The refusal names the host, its addresses, the resolver and the count of the lookups.
- The counter `http.host.lookups` counts these lookups by outcome. The active span gets the event `http.host.lookup` for each one, and each loopback answer writes a WARN log record.
- `createHttpModule()`, `createHostFetch()` and `createHostPolicy()` have the new options `loopbackWaitMs`, `clock` and `random`. With `loopbackWaitMs: 0`, the check looks up one time and writes no telemetry, as before. The policy proxy always does this.
- `checkHost()` takes a signal and the time that the call has left. The member `check` of `createHostFetch()` takes a signal and a time limit (`HostFetchCheckInit`). `geoSend` of `@procedures/geo` gives it the signal and the time limit of the request.
