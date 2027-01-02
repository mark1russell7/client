---
"@procedures/compiler": patch
---

The wraps gate finds more problems, names the file of each error, and tells no folder to the telemetry.

- An error of a `wrap.json`, a `package.json` or a list names its file, also for a file that is not JSON.
- The gate finds the home in each `node_modules` folder up the tree, as Node.js does.
- `writeWrap()` reads each entry and the list before its first write. Thus an error of one entry changes no file.
- `typesOf()` knows `.d.cts` and the condition `node`. The condition `types` can name a source file.
- Two entries with two paths of one manifest file are an error.
- A function with the name of a member of `Object.prototype`, for example `toString`, needs a procedure or an entry.
- The procedures of the gate give the event loop a turn between two entries, and the signal of the call stops them there.
- An error of the gate with no code gets the code `WRAPS_FAILED`. Its message goes to the caller only, and no span or record gets it.
- New exports of `./wraps`: `wrapEntryState()`, `writeWrapEntry()` and the type `WrapEntryState`.
- New exports of `./wraps-module`: `WRAPS_FAILED_CODE` and the types `WrapsGate`, `WrapsGateOptions`, `WrapSignal` and `WrapWrite`.

PATCH: repairs and new exports, before 1.0.0.
