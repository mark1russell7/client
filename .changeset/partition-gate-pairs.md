---
---

The gate row of the partition store of `@procedures/mongo` compares the arm with its control. The rule holds for 2 to 16 writes in flight, and the jobs in CI read the default of 8 until the workflow patch is applied. This change has only bench code and documentation.
