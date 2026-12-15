---
"@procedures/apps": patch
---

A new package: `@procedures/apps` makes an app into data. An app is a manifest of the format `app/1`, and a person, a builder and an agent write the same form.

- The manifest has seven parts: identity, shapes, operations, access, needs, history and lifecycle. A page is not a part. It is one power in the needs.
- `APP_SCHEMA` is the JSON Schema of the format, draft 2020-12. The check of the schema uses the entry `/schema` of `@mark1russell7/optional`.
- `checkApp` gives each problem with the path of its field and its JSON Pointer. It finds duplicate names and names that point at nothing. It also finds unknown powers, missing upgrade steps and cycles of dependencies.
- The search of cycles uses `stronglyConnectedComponents` of `@mark1russell7/collections`.
- The procedures `apps.check` and `apps.describe` are pure. Each call has a span, a duration histogram and a count of problems. A failure also has a log record.

A patch: the rule for 0.x gives a PATCH for a new feature. The package joins the fixed group of `@procedures/client`.
