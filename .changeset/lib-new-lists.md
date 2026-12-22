---
"@procedures/lib": patch
---

`lib.new` adds a new package to the `devDependencies` of `@procedures/mark` and `@procedures/site`, the packages that list each package. Its last operations give the commands of the next steps: the install, the build and the coverage floor. Before, the first CI run of a new package failed on the missing lists.

A PATCH, as the rule for 0.x gives for a new feature.
