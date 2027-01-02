---
"@procedures/gh": patch
---

The clients of the GitHub API give traces, metrics and records.

- `createRestClient`, `createConditionalGet` and `createGraphqlMeter` give each request a client span and a point of `gh.request.duration`. The span has the template of the path.
- Each wait for a limit has a span and a point of `gh.request.wait.duration`, also in `rateHold`.
- New counters have the answers 304, the refusals, the requests that a limit held back and the faults of a store.
- `createInstallationToken` and `readBehindMerge` count their results.
- A refusal, a used budget or a floor writes one WARN record for each block. No signal has a token, a query, a body or the message of an error.
- `REQUEST_METRICS` and `REQUEST_ATTRIBUTES` have the names.

PATCH: new telemetry and two new exports, before 1.0.0.
