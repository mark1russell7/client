---
"@procedures/gh": patch
---

`lockFilterFaults` leaves out the lines with `#` in the input `paths` of an action, as the action does. Before, an input of only comments gave a fault.

PATCH: a repair, before 1.0.0.
