---
"@procedures/json": patch
---

The plain functions have their own entries: `./value`, `./pointer`, `./patch` and `./yaml`, next to `./csv`.

- A light entry reaches no `@procedures/client` and no `zod`. Only `./yaml` reaches `yaml`.
- Each entry exports the same functions as the root, so an import from the root still works.
- The size of each entry has a limit, for example 12.7 kB of minified code for `./patch`.
- The escape and the parse of a JSON Pointer, and the check `isPlainObject`, come from `@mark1russell7/optional/read`. The package has no copy of them.

PATCH: new entries before 1.0.0, and no change of an old one.
