---
"@procedures/compiler": patch
---

The new entry `./wraps` and the new bin `procedures-wraps` give the wraps gate of one package. `procedures-wraps generate` writes the manifest of the home that `wrap.json` names, and `procedures-wraps check` fails for a new export with no procedure and no entry in `wraps.unwrapped.json`, and for a stale entry. The home is the package itself or a package in `node_modules`, and the generator also reads a TypeScript source file of an entry. The wraps script of the monorepo now uses this gate. A patch, as the rule for 0.x gives for a new feature.
