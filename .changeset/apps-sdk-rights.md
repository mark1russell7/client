---
"@procedures/apps": patch
---

The procedure families of an app, and the rights of each call.

- `APP_FAMILIES` is the one list of the procedures that an app can call: tables, workflows, pages and apps. Each procedure names the right that it needs, for example `tables.read`.
- A manifest of `app/1` can name its rights in the new optional field `needs.rights`. `checkApp` finds a right that no family has, with the code `unknown-right`. `describeApp` gives the rights.
- `rightsOfCall` gives the rights that the app needs and the caller also has. An app never gets more than its needs, and never more than its caller. `permitsProcedure` refuses each procedure outside the families.
- The family `pages` has two rights. `pages.read` is for the catalog, `pages.read` and `pages.draw`. The new right `pages.write` is for `pages.change`.
- `datastore.capabilities` and the calculations `datastore.catalog.*` need `tables.read`.
- `exposeOfRights` gives the rights of a call as the expose rule of a `ProcedureServer`. The server then refuses each call outside the rights.
- The procedure `apps.families` gives the list with the schemas of the procedures that the host has. The procedure `apps.rightsOfCall` gives the rights of a call and the procedures that they permit.
- `asApp` puts the name of the app on each span and each log record of a call, as `apps.app.name`. The name goes across internal calls, and no metric gets it.

A patch: the rule for 0.x gives a PATCH for a new feature. The new field is optional, so each manifest of today stays valid.
