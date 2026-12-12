---
"@procedures/cue": patch
---

`@procedures/cue` gives the functions of the root entry of `@mark1russell7/cue` as procedures, in the namespace `cue`.

- The generator of `@procedures/compiler` writes each procedure from the types of the entry. No procedure of this part is written by hand.
- `cue.readFeatures` and `cue.presetFeatures` read `features.json` of the installed package. They name no path of the call, so they work under the root of a host.
- Each other generated procedure has no effects: the CUE files, the arguments of `cue eval` and the text of each generated file. The input `has` of `cue.cueFiles` is a sub-program.
- `resolveFeatures` has no procedure: its callback `onUnknown` gives no value. `cue.presetFeatures` resolves the features of a preset.
- The entry `@procedures/cue/module` has the new exports `cueManifest` and `cueHomeProcedures`: the manifest and the generated procedures.
- `cue.init`, `cue.add`, `cue.remove`, `cue.generate` and `cue.validate` do not change.

A patch, as the rule for 0.x gives for a new feature.
