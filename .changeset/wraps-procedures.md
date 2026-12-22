---
"@procedures/compiler": patch
"@procedures/bundle-dev": patch
---

The wraps gate is two procedures: `compiler.wraps.check` and `compiler.wraps.generate`. The new entry `@procedures/compiler/wraps/module` gives them, and `@procedures/bundle-dev` has them. The bin `procedures-wraps` is their command line, with the same output and the same exit codes. Each run gives a span, a point of the duration metric and one log record with the number of problems.
