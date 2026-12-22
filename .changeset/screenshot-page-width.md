---
"@procedures/browser": patch
"@procedures/shell": patch
---

`renderScreenshot` and `renderScreenshotBytes` give the page the width that `size` asks for. Before, the flag `--window-size` set the size, and a page of 390 px had the layout of approximately 500 px, because the window of a browser has a minimum width. The size comes from the Chrome DevTools Protocol, as for `session.screenshot`.

New, with the old behavior as the default: the option `launcher` of a screenshot, the options `budget` and `errorPage` of `session.screenshot`, and one command span for each browser of a session. A session keeps the scale of the flag `--force-device-scale-factor`. `@procedures/shell/command` exports `startCommandSpan` for a program that a package starts with `spawnProgram`.

Deprecated: `screenshotArgs`, and the option `runner` of a screenshot. With `runner`, the flags still set the size.
