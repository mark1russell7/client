---
"@procedures/algebra": patch
"@procedures/geo": patch
"@procedures/market": patch
"@procedures/package-id": patch
---

Four wraps have procedures for more entries of their libraries. No older procedure changes.

- `algebra.clock.*` (7 procedures): civil time in an IANA time zone, daily windows and the next change of a window.
- `packageId.lockfile.*` (7 procedures): read a `pnpm-lock.yaml`, find the packages that an importer reaches, and compare two lockfiles.
- `geo.admin1.*`, `geo.fips.*` and `geo.projection.*` (7 procedures): states and provinces, FIPS 10-4 country codes, and the State Plane zones.
- `market.plan.*` and `market.supplies.*` (21 procedures): a buy plan, an order in a budget, the supplies of a household and the cost of a food plan.

Each package also exports the manifest of each new entry, for example `algebraClockManifest`.
