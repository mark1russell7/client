---
"@procedures/coeval": minor
---

This release has breaking changes. The range of `@mark1russell7/coeval` goes from `^0.39.9` to `^0.43.1`, and the schemas of the procedures follow its types.

New procedures:

- `coeval.domainModule` gives the source of the module of a domain from its definition as data. `coeval.domainContentId` gives the content id of a definition.
- Each other new function of the library with JSON inputs and a JSON output is a procedure too. Examples are `coeval.query.explainSqlite`, `coeval.query.readsOfQuery`, `coeval.versions.rebaseOf` and `coeval.versions.nearestCheckpoint`.

To move:

- `coeval.versions.decide` takes `head`, an object with `version` and `doc`, in place of `now`. The proposal needs the field `base`: the version that it starts from. Change `{ algebra, now: doc, proposal, keep }` to `{ algebra, head: { version, doc }, proposal: { ...proposal, base }, keep }`.
- An effect in a result, for example of `coeval.effectsOfVerb` and `coeval.formulaFacts`, is a capability: a text, or a list of keys. Before, it was a text.
- A problem of `coeval.versions.decide` can have the kind `base`, and a problem of `coeval.versions.replayAt` can have the kind `checkpoint`. A problem of `coeval.checkSteps` can have the value `duplicate-id`.

MINOR: a changed input of a procedure, before 1.0.0.
