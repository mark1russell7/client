---
"@procedures/cli-kit": patch
---

The new function `commandLineOf` gives the command line of an input of a command. It is the inverse of `parseCommandLine`: the parse of the command line gives the same input, and a property test holds this law. A value that the parse cannot give back exactly is a `CommandLineError` with a code and a field. The new entries `./module` and `./register` give the pure procedures `cli.parse`, `cli.help` and `cli.argv` over commands that are JSON Schema descriptions. A text input of `cli.parse` reads no file. A plain JSON Schema output now gives the fields of the result in the help. A patch, as the rule for 0.x gives for a new feature.
