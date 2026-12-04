---
"@procedures/archive": patch
"@procedures/snapshot": patch
---

The packages use `tar` 8 (8.0.4), which fixes CVE-2026-140252 (GHSA-25mm-r35j-6hgm). The list of a tar archive uses the new reader `entries` of `tar` 8. The procedures do not change.
