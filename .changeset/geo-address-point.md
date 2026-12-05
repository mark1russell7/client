---
"@procedures/geo": patch
---

The new function `locateAddress` finds the point of a street address in the map data of OpenStreetMap, with no request to a geocoder. An element with the number gives the point. Else the function interpolates the number along the street line, and gives the error of the method on the known numbers. `parseStreetAddress`, `normalizeStreet`, `houseNumbers` and `townBox` are also new. The package uses `@mark1russell7/layout-contract` for the lines and `@mark1russell7/rigor-statistics` for the fit.
