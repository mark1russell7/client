---
"@procedures/bundle-assistant": patch
---

The rule of the tools reads the manifest of each entry of `geo`. Before, it read only the manifest of the root entry, so 15 generated procedures of `/admin1`, `/fips`, `/projection` and `/shapefile` were tools with 23 fields that had no description. These procedures are still procedures of `geo`, and each one becomes a tool when the home gives the text of its fields.
