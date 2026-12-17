---
"@procedures/apps": minor
---

The powers of an `app/1` manifest follow the shapes. `needs.powers` is an object with one optional line for each power, and each line names the shapes that get the power.

- There are ten lines: `pages`, `versions`, `events`, `sync`, `search`, `notifications`, `files`, `comments`, `schedules` and `presence`. The last two are new. Import and export waits for its first app.
- The line `schedules` names operations. The platform starts them, and the workspace sets the time.
- The check examines each shape of a line. Versions of a stream or an event give the problem `wrong-shape` with the path of the field, also when a table of the same app can have versions.
- No line is a must. An app with one workflow and no page passes `apps.check`.
- `apps.describe` also gives the powers that each shape has, and the operations on a schedule.

A minor: the change breaks the API, and before 1.0.0 a breaking change raises MINOR. The form of `needs.powers` changes, and the problem code `power-without-shape` is now `wrong-shape`.

To move a manifest, write each power as a line with the names of its shapes. For example, `"powers": ["pages", "search"]` becomes `"powers": { "pages": ["note"], "search": ["note"] }`. An app with no power has `"powers": {}`. The manifests of `apps.ofArtifact` have the new form.
