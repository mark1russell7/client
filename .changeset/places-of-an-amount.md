---
"@procedures/quantity": minor
---

Each count of decimal places in an input has a limit. Before, `quantity.round` with 3,000,000 places held the process for 0.15 s.

- **Breaking:** the fields `decimals` and `digits` take whole numbers only, and 100 at most. Another count gives `VALIDATION_ERROR` before the function starts. The least `decimals` is -100, and the least `digits` is 0.
- `quantityManifest` has these limits too.

Migration: round a count of places to a whole number, and give 100 for a larger count.
