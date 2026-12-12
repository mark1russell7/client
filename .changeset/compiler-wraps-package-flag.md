---
"@procedures/compiler": patch
---

The bin `procedures-wraps` reads its flags with the parse of `@procedures/cli-kit`. Thus `--package=<folder>` gives the same folder as `--package <folder>`. Before, the bin ignored the form `--package=<folder>` and checked the working folder, so the gate could pass or fail on the wrong package. An unknown flag, an extra argument and an empty folder stop the bin with the exit code 2, and the gate does not start. A command with no `--package` tells that it checks the working folder. A patch, as the rule for 0.x gives for a fix.
