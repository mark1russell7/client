---
"@procedures/mongo": patch
---

The slow views of a tenant do not hold back the views of the other tenants. `ViewMaterializer` runs at most 32 passes at one time. Before, 32 tenants with slow views took each place, and all other tenants waited until a slow pass ended. Now the passes of a partition with a slow view (its last run took more than 1 s) use at most half of the places. The materializer logs each view that becomes slow. The order of the passes of one partition stays the same.
