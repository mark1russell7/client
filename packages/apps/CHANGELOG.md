# @procedures/apps

## 0.72.0

### Patch Changes

- ee505b7: A new package: `@procedures/apps` makes an app into data. An app is a manifest of the format `app/1`, and a person, a builder and an agent write the same form.
  
  - The manifest has seven parts: identity, shapes, operations, access, needs, history and lifecycle. A page is not a part. It is one power in the needs.
  - `APP_SCHEMA` is the JSON Schema of the format, draft 2020-12. The check of the schema uses the entry `/schema` of `@mark1russell7/optional`.
  - `checkApp` gives each problem with the path of its field and its JSON Pointer. It finds duplicate names and names that point at nothing. It also finds unknown powers, missing upgrade steps and cycles of dependencies.
  - The search of cycles uses `stronglyConnectedComponents` of `@mark1russell7/collections`.
  - The procedures `apps.check` and `apps.describe` are pure. Each call has a span, a duration histogram and a count of problems. A failure also has a log record.
  
  A patch: the rule for 0.x gives a PATCH for a new feature. The package joins the fixed group of `@procedures/client`.
- 8303774: A folder of a site reads as an app. `appOfArtifact(artifactJson, folder)` reads the settings file `artifact.json` of a folder as a manifest of `app/1`.
  
  - The folder gives the name of the app. Each collection gives a stored table with an operation that reads it and one that writes it. The rules of the database give the roles and the grants.
  - The result has the list of the gaps. A gap names a field that has no place in `app/1`, a missing value or a bad value. `checkApp` accepts each manifest of the reader.
  - A rule that the reader cannot read in full opens no collection.
  - The procedure `apps.ofArtifact` is pure. Each call has a span, a duration and a count of the gaps by code.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- Updated dependencies [52ceba6]
  - @procedures/client@0.72.0
