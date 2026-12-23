---
"@procedures/apps": patch
---

The code parts of an app are in `app/1`: the components and the procedures of an app of its own, with their checks.

- `components` and `procedures` are two optional fields of the manifest. Each item names a module in the folder of the app and an export of it.
- `checkApp` has six new problem codes: `code-form`, `code-place`, `code-name`, `code-link`, `code-props` and `code-needs`. A call of a handler needs a right in `needs.rights`.
- `checkApp` and `apps.check` take two facts of the host. `source` tells if the app is in a folder or saved, and `open` names the procedures that the host opens. A saved app has no code part.
- `readCode` gives the code parts with their defaults, or their problems. `rightsOfHost` and `operationWrites` are the two rules that a host shares with it.
- `apps.describe` gives the names of the components and of the procedures.
- The changes of a manifest know the two lists. A rename of an operation also renames it in the code parts.

A patch: the rule for 0.x gives a PATCH for a new feature. A manifest with no code part gives the same problems as before.
