---
"@procedures/apps": patch
---

The needs rule for a proposal of an agent: it adds no need beyond the needs of the saved app.

- The new entry `@procedures/apps/needs` has `checkNeeds`, `extraNeeds`, `leastNeeds`, `narrowed`, `extraCount`, `hasExtraNeeds`, `extraNeedsText` and `NO_NEEDS`. The root entry exports them too.
- A need is one name in a line of the powers, one dependency on an app, or one right. Another version range is another dependency.
- The new procedure `apps.checkNeeds` gives the same answer. The right `apps.read` permits it.
- Each call counts its extra needs by kind in `apps.needs.extra`.

A patch: the rule for 0.x gives a PATCH for a new feature.
