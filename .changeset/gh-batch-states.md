---
"@procedures/gh": patch
---

The new entry `@procedures/gh/states` reads the states of many pull requests and files with one GraphQL query. It has pure query builders and readers of the answers: `pullStatesQuery`, `pullStatesOf`, `fileStatesQuery` and `fileStatesOf`. It also has the compare path of a commit and the readers of its status: `commitComparePath`, `commitPlaceOf` and `commitPlaceOfRefusal`. `inBatches` splits a list for one query each. A patch, as the rule for 0.x gives for a new feature.
