# @procedures/apps

## 0.73.0

### Minor Changes

- 5248b9d: The powers of an `app/1` manifest follow the shapes. `needs.powers` is an object with one optional line for each power, and each line names the shapes that get the power.
  
  - There are ten lines: `pages`, `versions`, `events`, `sync`, `search`, `notifications`, `files`, `comments`, `schedules` and `presence`. The last two are new. Import and export waits for its first app.
  - The line `schedules` names operations. The platform starts them, and the workspace sets the time.
  - The check examines each shape of a line. Versions of a stream or an event give the problem `wrong-shape` with the path of the field, also when a table of the same app can have versions.
  - No line is a must. An app with one workflow and no page passes `apps.check`.
  - `apps.describe` also gives the powers that each shape has, and the operations on a schedule.
  
  A minor: the change breaks the API, and before 1.0.0 a breaking change raises MINOR. The form of `needs.powers` changes, and the problem code `power-without-shape` is now `wrong-shape`.
  
  To move a manifest, write each power as a line with the names of its shapes. For example, `"powers": ["pages", "search"]` becomes `"powers": { "pages": ["note"], "search": ["note"] }`. An app with no power has `"powers": {}`. The manifests of `apps.ofArtifact` have the new form.

### Patch Changes

- @procedures/client@0.73.0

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
