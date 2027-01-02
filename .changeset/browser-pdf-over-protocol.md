---
"@procedures/browser": minor
---

This release has breaking changes. `renderPdf` prints over the Chrome DevTools Protocol, as a session does. Before, the browser printed with its command-line flags.

Migration: no change for a call with `html`, `file` and `output`. A test that gives `runner` can give `launcher`, because `runner` is deprecated. The time limit counts the whole render, and a dialog of the page closes at once.

Consumers: `@procedures/pdf` gives its `runner` as before, so its tests need no change. An error text of a browser that stops starts with `The browser stopped`, not with `made no PDF file`.
