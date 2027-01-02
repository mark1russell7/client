---
"@procedures/pdf": patch
---

`pdf.render` prints over the Chrome DevTools Protocol, so a dialog of the page does not stop the print. The search reads `BROWSER_PROGRAM` first, and `PDF_BROWSER` still works. The README and the schema of the input name the two variables.

An error of a browser that stops starts with `The browser stopped`, and it has the exit code.

PATCH: repairs, before 1.0.0.
