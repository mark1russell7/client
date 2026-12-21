---
"@procedures/json": patch
---

`stringifyCsv` and the procedure `csv.stringify` get the option `formulas: "escape"`. It puts a `'` before each text that a spreadsheet reads as a formula. The new function `formulaSafe` gives the same guard for one text. The default `"keep"` does not change the text. PATCH: an additive change of the client group (D13).
