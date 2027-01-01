---
"@procedures/json": minor
---

An error of the caller tells its place, and not the text of the caller. HTTP gives it the status 400.

- No message of a `JsonError` has a value, a key or a path of the input. The message of an error goes into the trace, so the trace had the data of the caller before.
- The new field `details` has that text, and stays in the process: `pointer`, `path`, `key`, `text` and `expected`.
- The new field `callerStatus` gives 409 for `TEST_FAILED` and 400 for each other code. Before, HTTP gave 500, and the server wrote a failure log.
- `json.patch` refuses a `move` of a missing location to the same location. Before, the operation passed.

MINOR: a breaking change before 1.0.0. To migrate:

- Does your code read a pointer or a value from the message of an error? Read `error.details`.
- Does your code examine the status 500 for a bad input? Examine the status 400, or 409 for `TEST_FAILED`. The field `code` of the reply does not change.
