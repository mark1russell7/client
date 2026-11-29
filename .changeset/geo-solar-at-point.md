---
"@procedures/geo": patch
"@procedures/bundle-assistant": patch
---

`geo.solarAtPoint` gives the monthly solar irradiation at a point from PVGIS, the Photovoltaic Geographical Information System of the European Commission.

- The pure functions `solarExchange` and `solarRadiation` make the GET of the tool `MRcalc` and read its answer.
- The output has the rows of each month of each year, the 12 monthly means and the yearly total, in kWh/m².
- The defaults are version 5.2 of the API and the database `PVGIS-NSRDB`. The export `PVGIS_ATTRIBUTION` gives the citation (CC BY 4.0).
- `geo.solarAtPoint` is a tool of `@procedures/bundle-assistant`. It reads one public service.
- The version is a PATCH: before 1.0.0, a new feature raises the PATCH number.
