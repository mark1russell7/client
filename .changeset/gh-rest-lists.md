---
"@procedures/gh": patch
---

The REST client of GitHub has list reads: `readRestPages` gives the items of all the pages of a list. `readViewerLogin` gives the login of the user of a token. `readAccountRepositories` gives the repositories of an account. A read gives `undefined` for a list that it cannot read to its end, and does not give a part of a list. The pure parts `viewerRequest`, `extractViewerLogin` and `accountRepositoriesList` are for a client of your own. A patch, as the rule for 0.x gives for a new feature.
