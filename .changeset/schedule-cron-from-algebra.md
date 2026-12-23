---
"@procedures/schedule": minor
---

The parser and the times of a cron expression come from `@mark1russell7/algebra/cron`. The package has no parser of its own.

- **A step in a day field limits the days, as in Vixie cron.** `0 0 */2 * *` started on each day before this change. It starts on each second day after it. `0 0 */10 * 1` starts on a Monday that is day 1, 11, 21 or 31.
- **The type `CronExpression` is the schedule of algebra with its text.** Its fields are sorted lists, and `stars` takes the place of `dayLimited`, `weekdayLimited` and `fixedTime`.
- The texts of the `BAD_CRON` errors changed. An expression has no limit of 9 years for its next time.

MINOR: a breaking change before 1.0.0.
