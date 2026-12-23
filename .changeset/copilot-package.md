---
"@procedures/copilot": patch
---

The new package `@procedures/copilot`: a copilot for an app.

- `Copilot` holds one AI session for each person, and one for each project. It reads the records of a host with the rights of the person. It streams the answers, and it proposes changes that the person keeps or drops. The host gives its people, its projects, its tools and its instructions.
- `copilotProcedures` gives the procedures `copilot.say`, `copilot.talk`, `copilot.connect`, `copilot.wake`, `copilot.stop`, `copilot.clear`, `copilot.act`, `copilot.handoff`, `copilot.prestart`, `copilot.run` and `copilot.runs`.
- `AiSessionStore` keeps the sessions in one SQLite file that more than one process can use. A message that lost its host gets an answer from the next host.
- The entry `./claude` runs the sessions with the Claude Code command line. The entry `./testing` has a scripted model.
- Each call has spans, metrics and log records in the context of the host.

A patch: the rule for 0.x gives a PATCH for a new feature.
