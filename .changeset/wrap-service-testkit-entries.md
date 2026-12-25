---
"@procedures/service": patch
"@procedures/testkit": patch
---

`@procedures/service` and `@procedures/testkit` wrap the other entries of their libraries, not only the root entry.

`@procedures/service` has 164 procedures in place of 56. The new ones cover 23 entries, for example `service.host.serviceStatus` and `service.schedule.cronProblems`. `serviceEntryManifests` gives the manifest of each entry.

`@procedures/testkit` has 73 procedures in place of 2. The new ones cover 11 entries, for example `testkit.testPlan.planTests`. `testkitEntryManifests` gives the manifest of each entry.

Each entry with no procedure has a decision with its cause, and the README lists it. Each earlier procedure keeps its name, its input and its output.
