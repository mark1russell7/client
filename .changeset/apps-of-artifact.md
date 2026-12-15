---
"@procedures/apps": patch
---

A folder of a site reads as an app. `appOfArtifact(artifactJson, folder)` reads the settings file `artifact.json` of a folder as a manifest of `app/1`.

- The folder gives the name of the app. Each collection gives a stored table with an operation that reads it and one that writes it. The rules of the database give the roles and the grants.
- The result has the list of the gaps. A gap names a field that has no place in `app/1`, a missing value or a bad value. `checkApp` accepts each manifest of the reader.
- A rule that the reader cannot read in full opens no collection.
- The procedure `apps.ofArtifact` is pure. Each call has a span, a duration and a count of the gaps by code.

A patch: the rule for 0.x gives a PATCH for a new feature.
