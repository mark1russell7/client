---
"@procedures/apps": patch
---

The engine of the saved apps is in the new entry `@procedures/apps/engine`. A host gives a store and the model of its workspaces, and gets the procedures.

- `createAppsModule` gives the pure procedures and `apps.list`, `apps.read`, `apps.save`, `apps.history`, `apps.propose`, `apps.decide`, `apps.publish`, `apps.unpublish`, `apps.remove`, `apps.removed` and `apps.restore`. `createAppEngine` gives them as plain functions.
- An agent proposes, and a person decides. A reader sees only the live version. A publish names each new need of the app.
- Each write is one commit of the store over the number of the record that the engine read. After a lost race, the engine reads and decides again.
- A store that fails, or that gives no answer in its time budget, gives `STORE_FAILED` or `STORE_TIMEOUT` with no text of the store.
- The new entry `@procedures/apps/datastore` gives a store of the apps on a datastore of `@procedures/datastore`.
- Each call of the store has a span `apps.store` and a point of the histogram `apps.store.duration`. The counter `apps.call.refusals` counts the refusals.

The root entry and the entry `./module` keep the same procedures. A patch: the rule for 0.x gives a PATCH for a new feature.
