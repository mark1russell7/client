---
"@procedures/shell": patch
---

`shell.run` takes `stdin`, a text that the program reads from its standard input, as `shell.exec` already does. A tool of `defineCliTool` gives it with the option `stdin`. So a wrapper can give a document to a program with no temporary file.
