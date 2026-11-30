---
"@procedures/geo": patch
"@procedures/bundle-assistant": patch
---

The test of the exemptions of `@procedures/geo` no longer pins the list of the names. Each function of `@mark1russell7/geo` with an output that is not JSON has an entry with its reason, and the procedures that give its JSON form. `simplifyRegionsSteps` of `@mark1russell7/geo` 0.5.18 and later gives a Generator, so it stays an exemption. `geo.simplifyRegions` gives the same result as JSON.

The test of the host policy of `@procedures/bundle-assistant` sends `geo.ogcFeatures` and `geo.arcgisFeatures` to different hosts. The pace of `geo` waits approximately 4 seconds between two requests to one host, also after a refusal. With one host, the test was near its time limit of 5 seconds.
