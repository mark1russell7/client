---
"@procedures/pdf": patch
---

`pdf.join` joins PDF files into one PDF file, in order, with `pdfunite` of Poppler. For example, a long report printed in parts becomes one file.

- The pure function `pdfJoinArgs(files, output)` gives the argv of `pdfunite`: the input files in order, then the output file. It refuses an empty list of input files, and an output file that is also an input file.
- The function `joinPdf(options, ctx)` starts `pdfunite` with argv through `shell.run` of `@procedures/shell`. It gives the path and the size of the output file, and the number of input files.
- The option `tool` gives a different path of the program. A missing program gives a `PdfToolMissingError` that names the program and Poppler.
- The procedure declares `calls: ["shell.run"]` and its effects: it reads `fs` and `process`, it writes `fs` and `process`, and it is destructive. Under a root of the files, the host refuses it.
- The module of `@procedures/shell` comes with the module of this package, and `@procedures/shell` moves from `devDependencies` to `dependencies`.
- The version is a PATCH: the change adds to the API and changes no existing behavior.
