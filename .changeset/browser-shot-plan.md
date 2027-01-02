---
"@procedures/browser": patch
---

`takeShots` keeps the result of a plan when the browser stops, and stops a plan when the site does not answer.

- An error of a new context is the failure of its shot. An error at the close of a context or of the browser adds the event `browser.close.failed` to the span. Before, each of them lost the counts and the list of the failures.
- `away` is also true for a name that does not exist, an address with no route and a reset connection. The same is true for a failed proxy and a time-out with no answer. Before, each shot of the plan waited for its full time limit.
- A time-out of a page whose site answered is the failure of that page only. The new optional function `url` of `ShotPage` tells it, and a page of Playwright has it.

PATCH: a repair with a new constant `SHOT_CLOSE_EVENT` and a new optional field, before 1.0.0.
