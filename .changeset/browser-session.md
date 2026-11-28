---
"@procedures/browser": patch
---

The new function `openBrowserSession()` starts one headless browser for many pages. `withBrowserSession()` also closes the browser after its work, also after an error. Each page opens in a new tab over the Chrome DevTools Protocol, and the tab closes after its file. `session.printPdf()` prints a page with the settings of `renderPdf()`. `session.screenshot()` takes a picture of a page.

`session.launches` gives the number of browsers that the session started. With a session, a print of 143 pages starts 1 browser, not 143 browsers.
