---
"@procedures/geo": patch
---

`@procedures/geo` has two new exports for the Census Geocoder:

- `censusMatchesInZip(matches, zip)` keeps only the matches whose matched address has the ZIP code of the input. The geocoder can match a similar street name in another town, far from the input address.
- `CENSUS_BENCHMARK_2020` is the benchmark of the address ranges of the 2020 Census. The current ranges do not hold some addresses that it holds.

The version is a PATCH: before 1.0.0, a backward-compatible feature raises PATCH. No export changes.
