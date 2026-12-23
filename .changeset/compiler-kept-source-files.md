---
"@procedures/compiler": patch
---

The generator of an exports manifest keeps the parsed source files from one manifest to the next. A second manifest in one process does not parse the library of TypeScript again. A file with a new text gives a new parsed file.
