---
"@procedures/browser": patch
---

A screenshot tells that the page did not load.

- A page that does not load gives a picture of an error page, as before. The new optional field `loadError` of the result of `renderScreenshot` and `renderScreenshotBytes` tells the cause, for example `net::ERR_CONNECTION_REFUSED`. `session.screenshot` with `errorPage: true` gives it too.
- `loadError` also tells an address that the `hostPolicy` refused, also after a redirect.
- The new option `errorPage: false` of `renderScreenshot` and `renderScreenshotBytes` gives an error for such a page, and an old output file stays.

PATCH: a repair with a new optional field and a new optional option, before 1.0.0.
