---
"@procedures/browser": minor
---

This release has breaking changes. A render gives an error for a page file that does not exist, and it starts no browser. Before, `renderScreenshot` gave a picture of the error page of the browser.

Migration: make the file before the render, or catch the error. A web page that does not load still gives a picture of the error page in `renderScreenshot`.

Consumers: no package of this repository takes a picture of a file that can be absent.
