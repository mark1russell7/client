---
"@procedures/client": patch
---

The entry `./testing` has `describeCallTelemetry` and `captureCall`. They are a test suite for the telemetry of the procedures of a package. For each case, the suite makes one call and examines the span, the duration metric, the error code and the trace of each command. A case can name a secret text, and the suite fails when that text is in the telemetry.

The suite takes the functions of the test runner and the capture as parameters, so the entry has no new dependency. A PATCH, because the exports are new and nothing else changes.
