---
"@procedures/geo": patch
---

`parseIslandAreaCounts` and `islandAreaCountsUrl` read table 1 of the 2020 Census of each island area: American Samoa, Guam, the Northern Mariana Islands and the Virgin Islands. Each county of the zone-county file gets its people of April 1, 2020. The reader checks that the sum of the county rows equals the total of the area. The new source is `census.island-areas-2020`.
