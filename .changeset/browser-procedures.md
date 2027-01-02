---
"@procedures/browser": patch
"@procedures/pdf": patch
"@procedures/mark": patch
---

The functions of a headless browser are now procedures, and a session runs a script in a page.

- `@procedures/browser` has the new procedures `browser.screenshot`, `browser.find`, `browser.bookmarks.list` and `browser.bookmarks.read`. The new entries are `@procedures/browser/register` and `@procedures/browser/module`.
- `browser.screenshot` applies a host policy to each request. The default policy allows public hosts only. A caller cannot name a program or a flag of the browser.
- `@procedures/pdf` has the new procedure `pdf.pages`, which counts the pages of a PDF file.
- `session.page(source, use)` gives an open page to a function: `evaluate`, `waitFor`, `text` and `send`.
- `mark` has the browser procedures.

PATCH: new exports and new procedures, before 1.0.0.
