---
"@procedures/browser": minor
---

This release has breaking changes. The option `realPath` is in the new type `FindBrowsersOptions` of `findBrowsers`. The type `FindBrowserOptions` of `findBrowser` does not have it, because `findBrowser` did not read it.

Migration: remove `realPath` from a call of `findBrowser`, and name the options of `findBrowsers` with `FindBrowsersOptions`.

Consumers: no package of this repository gives `realPath`.
