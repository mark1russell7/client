---
"@procedures/gh": patch
---

The REST client and the retries of `@procedures/gh` keep the limits of GitHub.

- A GraphQL answer that refuses a call for its rate stops the next calls, as a refusal with the status 403 does.
- The writes of many clients of one token keep one distance. The option `cacheChars` sets the size of the store of answers.
- `retryRead` refuses a count of tries that is not a whole number of 1 or more, and reads again after a `gh` that its time limit stopped.
- `rateHold` takes a clock and a signal, and writes one record for each hold.
- `changeOfRun` takes the names of its two variables, and `gh.run.change` gives the reason of a run with no change.
- The entries `/states` and `/stack` give `null` or a problem for an answer that they cannot read, and not a wrong state.

PATCH: additions and repairs, before 1.0.0.
