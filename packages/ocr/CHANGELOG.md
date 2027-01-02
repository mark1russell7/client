# @procedures/ocr

## 0.77.2

### Patch Changes

- Updated dependencies [7ba2059]
- Updated dependencies [cfec49f]
- Updated dependencies [57bdf50]
- Updated dependencies [a3cf3ce]
- Updated dependencies [cfec49f]
- Updated dependencies [8222ce9]
- Updated dependencies [cfec49f]
  - @procedures/client@0.77.7
  - @procedures/shell@0.79.0

## 0.77.1

### Patch Changes

- 0403197: A stopped command is no answer. These packages read the exit code 1 or the output of a program as an answer, for example "no such process". A program that a time limit, an abort or a signal stopped has the exit code 1 too, so the caller got a wrong answer. Now the procedure throws an error that names the cause. `pnpm.outdated` gives `success: false` with the cause.
- Updated dependencies
- Updated dependencies [0403197]
  - @procedures/client@0.77.2
  - @procedures/shell@0.78.0

## 0.77.0

### Patch Changes

- Updated dependencies [ffefde2]
- Updated dependencies [06c78a4]
  - @procedures/shell@0.77.0
  - @procedures/client@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6
  - @procedures/shell@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
- Updated dependencies [539495b]
  - @procedures/shell@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/shell@0.76.4
  - @procedures/client@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
- Updated dependencies [105a502]
  - @procedures/client@0.76.3
  - @procedures/shell@0.76.3

## 0.76.2

### Patch Changes

- @procedures/client@0.76.2
  - @procedures/shell@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1
  - @procedures/shell@0.76.1

## 0.76.0

### Patch Changes

- Updated dependencies [410ed5c]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/shell@0.76.0

## 0.75.1

### Patch Changes

- @procedures/shell@0.75.1
  - @procedures/client@0.75.1

## 0.75.0

### Patch Changes

- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [401947d]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0
  - @procedures/shell@0.75.0

## 0.74.1

### Patch Changes

- Updated dependencies [17acd86]
  - @procedures/shell@0.74.1
  - @procedures/client@0.74.1

## 0.74.0

### Patch Changes

- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [f6887c1]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [4395c07]
- Updated dependencies [20898a9]
- Updated dependencies [c8c697b]
- Updated dependencies [20898a9]
- Updated dependencies [613eae8]
- Updated dependencies [333fc00]
- Updated dependencies [018ab2b]
- Updated dependencies [9d401f4]
- Updated dependencies [20898a9]
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [20898a9]
- Updated dependencies [d420311]
  - @procedures/client@0.74.0
  - @procedures/shell@0.74.0

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0
  - @procedures/shell@0.73.0

## 0.72.0

### Patch Changes

- Updated dependencies [6ec35b3]
- Updated dependencies [52ceba6]
  - @procedures/shell@0.72.0
  - @procedures/client@0.72.0

## 0.71.5

### Patch Changes

- @procedures/client@0.71.5
  - @procedures/shell@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4
  - @procedures/shell@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3
  - @procedures/shell@0.71.3

## 0.71.2

### Patch Changes

- @procedures/client@0.71.2
  - @procedures/shell@0.71.2

## 0.71.1

### Patch Changes

- @procedures/client@0.71.1
  - @procedures/shell@0.71.1

## 0.71.0

### Patch Changes

- 9cfa8af: The new package `@procedures/speech` gives the text of a recording with a local speech engine. The first engine is `whisper-cli` of whisper.cpp. The procedure `speech.transcribe` starts the engine as argv through `shell.run`, with no shell. It gives a transcript as data: each segment has its speaker, its start and end in seconds, its text and a confidence from 0 to 1. The confidence is the mean probability of the word tokens of the segment.
  
  The entry `@procedures/speech/parse` has the pure parts for a browser: the parser of the full JSON output of whisper.cpp (`parseWhisperJson`), the merge of one track for each speaker by time (`mergeTracks`) and the text of a transcript (`transcriptText`). The search finds the engine (`WHISPER_CLI_EXE`, `WHISPER_CPP_DIR`, the install paths, the `PATH`) and the model files (`WHISPER_MODEL_DIR`, the folders of the host, the `models` folders next to the engine).
  
  The search for the program of a local engine moved from `@procedures/ocr` to `@procedures/shell/cli`: `findProgram`, `requireProgram`, `programCandidates`, `programFilesFolders`, `programNotFound`, `HOMEBREW_FOLDERS` and the error `ProgramMissingError`. `@procedures/ocr` gives the same names as before, and `OcrToolMissingError` now extends `ProgramMissingError`.
- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
- Updated dependencies [9cfa8af]
  - @procedures/client@0.71.0
  - @procedures/shell@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11
  - @procedures/shell@0.70.11

## 0.70.10

### Patch Changes

- @procedures/client@0.70.10
  - @procedures/shell@0.70.10

## 0.70.9

### Patch Changes

- Updated dependencies [1818948]
  - @procedures/client@0.70.9
  - @procedures/shell@0.70.9

## 0.70.8

### Patch Changes

- @procedures/client@0.70.8
  - @procedures/shell@0.70.8

## 0.70.7

### Patch Changes

- @procedures/client@0.70.7
  - @procedures/shell@0.70.7

## 0.70.6

### Patch Changes

- @procedures/client@0.70.6
  - @procedures/shell@0.70.6

## 0.70.5

### Patch Changes

- Updated dependencies [a580544]
  - @procedures/client@0.70.5
  - @procedures/shell@0.70.5

## 0.70.4

### Patch Changes

- @procedures/client@0.70.4
  - @procedures/shell@0.70.4

## 0.70.3

### Patch Changes

- @procedures/client@0.70.3
  - @procedures/shell@0.70.3

## 0.70.2

### Patch Changes

- @procedures/client@0.70.2
  - @procedures/shell@0.70.2

## 0.70.1

### Patch Changes

- Updated dependencies [1aff15d]
  - @procedures/shell@0.70.1
  - @procedures/client@0.70.1

## 0.70.0

### Patch Changes

- Updated dependencies [fcb8e9b]
  - @procedures/client@0.70.0
  - @procedures/shell@0.70.0

## 0.69.10

### Patch Changes

- Updated dependencies [cce6d48]
  - @procedures/shell@0.69.10
  - @procedures/client@0.69.10

## 0.69.9

### Patch Changes

- @procedures/client@0.69.9
  - @procedures/shell@0.69.9

## 0.69.8

### Patch Changes

- @procedures/client@0.69.8
  - @procedures/shell@0.69.8

## 0.69.7

### Patch Changes

- @procedures/client@0.69.7
  - @procedures/shell@0.69.7

## 0.69.6

### Patch Changes

- @procedures/client@0.69.6
  - @procedures/shell@0.69.6

## 0.69.5

### Patch Changes

- @procedures/client@0.69.5
  - @procedures/shell@0.69.5

## 0.69.4

### Patch Changes

- @procedures/client@0.69.4
  - @procedures/shell@0.69.4

## 0.69.3

### Patch Changes

- @procedures/client@0.69.3
  - @procedures/shell@0.69.3

## 0.69.2

### Patch Changes

- @procedures/client@0.69.2
  - @procedures/shell@0.69.2

## 0.69.1

### Patch Changes

- @procedures/client@0.69.1
  - @procedures/shell@0.69.1

## 0.69.0

### Patch Changes

- @procedures/client@0.69.0
  - @procedures/shell@0.69.0

## 0.68.19

### Patch Changes

- @procedures/client@0.68.19
  - @procedures/shell@0.68.19

## 0.68.18

### Patch Changes

- @procedures/client@0.68.18
  - @procedures/shell@0.68.18

## 0.68.17

### Patch Changes

- @procedures/client@0.68.17
  - @procedures/shell@0.68.17

## 0.68.16

### Patch Changes

- @procedures/client@0.68.16
  - @procedures/shell@0.68.16

## 0.68.15

### Patch Changes

- @procedures/client@0.68.15
  - @procedures/shell@0.68.15

## 0.68.14

### Patch Changes

- @procedures/client@0.68.14
  - @procedures/shell@0.68.14

## 0.68.13

### Patch Changes

- @procedures/client@0.68.13
  - @procedures/shell@0.68.13

## 0.68.12

### Patch Changes

- Updated dependencies [382be9d]
  - @procedures/shell@0.68.12
  - @procedures/client@0.68.12

## 0.68.11

### Patch Changes

- 0d9a5e4: The new procedure `ocr.pageCount` gives the number of pages of a PDF file. A caller can then read each page with `ocr.page`, from page 1 to that number.
  
  - The count comes from `pdfinfo` of Poppler, through `shell.run` with argv. `ocr.page` uses the same Poppler programs, so each page in the count is a valid page of `ocr.page`.
  - The input is `{ file, timeout? }`, and the output is `{ pages }`. The effects are the effects of `ocr.image`: it reads `fs` and `process`, and it writes `process`.
  - The new exports are `ocrPageCount`, `pdfinfoArgs`, `parsePdfinfoPages` (also on the entry `./parse`), `PDFINFO`, `OcrPageCountInput`, `OcrPageCountOutput` and their schemas.
  - The search finds `pdfinfo` as the other programs of Poppler: `executables.pdfinfo`, then `PDFINFO_EXE`, then `POPPLER_PATH`, the install folders and the `PATH`.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The other procedures do not change.
- @procedures/client@0.68.11
  - @procedures/shell@0.68.11

## 0.68.10

### Patch Changes

- ee0504e: The new pure function `tableOfText` gives the rows and the columns of a table from the boxes of its words. Each row has one cell for each column, with its text, its confidence and its box. A right-aligned column of numbers stays one column.
- 4b926ae: When `pdftotext` or `pdftoppm` fails and its output comes from Xpdf, not from Poppler, the call fails with an `OcrToolMissingError` with `other: "Xpdf"`. The error tells you to install Poppler or to set `POPPLER_PATH`. Before, the call failed with the usage text of Xpdf. The new field `others` of a `ProgramSpec` lists the different programs with the same name, and the new export `XPDF` describes Xpdf.
- Updated dependencies [c2899fe]
  - @procedures/shell@0.68.10
  - @procedures/client@0.68.10

## 0.68.9

### Patch Changes

- c163988: `ocr.page` and `ocr.image` take the optional input `upright`. With `upright: true`, tesseract finds the orientation of the page first (`--psm 0`). A page on its side is then read in the mode `--psm 1`, and each box is turned into the frame of the upright page. The result has `orientation`: the turn in the clock direction and the confidence of the engine.
  
  The parsers have the new functions `turnText`, `turnBox` and `parseTesseractOsd`. An `OcrEngine` can have an `orientation` step. Without `upright`, the result does not change.
- @procedures/client@0.68.9
  - @procedures/shell@0.68.9

## 0.68.8

### Patch Changes

- @procedures/client@0.68.8
  - @procedures/shell@0.68.8

## 0.68.7

### Patch Changes

- @procedures/client@0.68.7
  - @procedures/shell@0.68.7

## 0.68.6

### Patch Changes

- f2c2fa2: A new package, `@procedures/ocr`: the text of a PDF page or of an image, as lines and words. Each line and each word has its text, its confidence from 0 to 1 and its box (the `Rect` record of `@mark1russell7/layout-contract`).
  
  - `ocr.page` reads the text layer of a PDF page with `pdftotext -bbox-layout` first. Only a page with no text layer gets OCR: `pdftoppm` makes an image of the page, and tesseract reads it. The boxes are in PDF points. The modes `text` and `ocr` give only the text layer, or always OCR.
  - `ocr.image` reads an image with tesseract. The boxes are in the pixels of the image.
  - The programs start as argv through `shell.run`. The host finds each program (`executables`, then `TESSERACT_EXE`, `PDFTOTEXT_EXE`, `PDFTOPPM_EXE` or `POPPLER_PATH`, then the install folders and the `PATH`). A missing program gives an `OcrToolMissingError`.
  - The parsers `parseTesseractTsv` and `parsePdftotextBbox` start no process. A browser can also load the entry `./parse`.
  - An OCR engine is an `OcrEngine` adapter. `tesseractEngine` is the first one.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The new package adds procedures and changes no procedure of another package.
- @procedures/client@0.68.6
  - @procedures/shell@0.68.6
