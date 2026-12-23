---
"@procedures/statistics": patch
---

The procedures come from `@mark1russell7/rigor-statistics` 0.2.44, not from 0.1.29. The package has 155 procedures, and it had 82.

- The new procedures include `statistics.ratchet` and `statistics.robustScale`: the best level that a record of readings held, and the verdict on its newest readings.
- Other new procedures are the scores and fits of survival, histograms, rooflines, two-level gamma rates and skills, and the value of an answer.
- The options of the bootstrap procedures have `biasCorrected`, and the options of the rating fits have `start`.

A patch: the rule for 0.x gives a PATCH for a new feature. Each old procedure stays, and its new input fields are optional.
