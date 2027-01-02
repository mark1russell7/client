---
"@procedures/browser": minor
---

This release has breaking changes. The field `source` of a `LaunchFailure` can be `requested`. This is the first try with a `channel` or an `executablePath` of the caller. Before, its value was `bundled`. The facts of a `BrowserLaunchError` have the new field `systems`, and its cause is an `AggregateError` when two or more browsers did not start. Before, the cause was the first failure.

Migration: add the case `requested` to a `switch` over the source. Read each failure from `error.facts.failures`, not from `error.cause`.

Consumers: a program that logs the cause sees all the failures. No package of this repository reads the field.
