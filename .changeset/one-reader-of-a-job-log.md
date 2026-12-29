---
"@procedures/gh": patch
---

The reader of a job log takes the log as a stream, and it finds the error lines.

- `readJobLog(chunks, rule)` of `@procedures/gh/job-log` reads a log that comes in chunks of text or bytes. It gives the groups, the steps with their time stamps, and the error lines. A cut at any place gives the same result, and the function keeps no line. When the stream breaks, it throws the error of the stream.
- `jobLogErrors(lines, rule)` gives the error lines of a log, each one time, with its step. The echo of a script is not an error line. `JOB_LOG_ERROR_RULE` is the usual rule.
- `jobLogLineReader()` gives the lines of a stream.
- `gh.run.log` has the new output `errors`: the first 20 error lines. Its span has the count of the lines, the steps and the error lines.
