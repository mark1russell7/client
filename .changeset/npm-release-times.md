---
"@procedures/npm": patch
---

`@procedures/npm` reads the publish time of each version of a package. `registryReleasesRequest(name)` asks for the full registry document, and `extractRegistryReleases` gives one row for each published version, oldest first. An unpublished version is not in the rows.
