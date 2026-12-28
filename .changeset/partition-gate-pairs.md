---
---

The gate row of the partition store of `@procedures/mongo` compares the store of the head with the store of its base commit, in pairs in the same job. A slow disk of the runner gives a warning and not an error, and the nightly run fails when 7 days gave no read. This change has only bench code and documentation. The jobs in CI use the new rule when the workflow patch in `notes/partition-gate.workflow.patch` is applied.
