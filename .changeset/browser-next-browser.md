---
"@procedures/browser": minor
---

This release has breaking changes. A browser that ends with any exit code and makes no file starts the next browser, in the PDF print and in the screenshot. Before, the screenshot did this only for the exit code 0.

Migration: no change in the code. A render can use two times the option `timeout`, as the print did before.

Consumers: `@procedures/pdf` and each caller of `renderScreenshot` get the second try.
