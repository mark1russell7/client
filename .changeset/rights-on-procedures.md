---
"@procedures/access": minor
"@procedures/apps": minor
"@procedures/datastore": patch
"@procedures/pages": patch
"@procedures/workflow": patch
---

Each procedure carries the right that an app needs for it, so a new procedure needs no change in `@procedures/access`.

- **Breaking:** the entry `app-rights` of `@procedures/access` names no procedure. `APP_FAMILIES`, `APP_RIGHTS`, `WAITING_FAMILIES`, `rightOfProcedure`, `readRights`, `rightsOfProcedures`, `refusalOfCall`, `permitsProcedure`, `proceduresOfRights` and `exposeOfRights` are not exports of it. Import them from `@procedures/apps`, or use `createAppRights` with your own families.
- The field `appRight` of the metadata has the right. `appFamiliesOf` makes the families of the procedures of a registry, and `createAppRights` makes the rules of a call from them.
- `apps.check`, `apps.families` and `apps.rightsOfCall` also know each procedure of the registry that carries a right. `appRights` gives the rules of a host to the engine of `@procedures/apps`.

MINOR of `@procedures/access`: a breaking change before 1.0.0. MINOR of `@procedures/apps`: the lists of the families are its own, and no longer the exports of `@procedures/access`. PATCH of the other packages: compatible additions before 1.0.0.
