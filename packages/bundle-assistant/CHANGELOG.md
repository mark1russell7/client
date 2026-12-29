# @procedures/bundle-assistant

## 0.77.0

### Patch Changes

- @procedures/client@0.77.0
  - @procedures/compiler@0.77.0
  - @procedures/exif@0.77.0
  - @procedures/geo@0.77.0
  - @procedures/http@0.77.0
  - @procedures/ics@0.77.0
  - @procedures/mail@0.77.0
  - @procedures/weather@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6
  - @procedures/compiler@0.76.6
  - @procedures/exif@0.76.6
  - @procedures/geo@0.76.6
  - @procedures/http@0.76.6
  - @procedures/ics@0.76.6
  - @procedures/mail@0.76.6
  - @procedures/weather@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
  - @procedures/compiler@0.76.5
  - @procedures/exif@0.76.5
  - @procedures/geo@0.76.5
  - @procedures/http@0.76.5
  - @procedures/ics@0.76.5
  - @procedures/mail@0.76.5
  - @procedures/weather@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- 4bf7336: The rule of the tools reads the manifest of each entry of `geo`. Before, it read only the manifest of the root entry, so 15 generated procedures of `/admin1`, `/fips`, `/projection` and `/shapefile` were tools with 23 fields that had no description. These procedures are still procedures of `geo`, and each one becomes a tool when the home gives the text of its fields.
- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/client@0.76.4
  - @procedures/compiler@0.76.4
  - @procedures/exif@0.76.4
  - @procedures/geo@0.76.4
  - @procedures/http@0.76.4
  - @procedures/ics@0.76.4
  - @procedures/mail@0.76.4
  - @procedures/weather@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
  - @procedures/client@0.76.3
  - @procedures/compiler@0.76.3
  - @procedures/exif@0.76.3
  - @procedures/geo@0.76.3
  - @procedures/http@0.76.3
  - @procedures/ics@0.76.3
  - @procedures/mail@0.76.3
  - @procedures/weather@0.76.3

## 0.76.2

### Patch Changes

- 473c168: The bundle gives 46 more `geo` procedures as tools, 108 in total. The newer geo library describes each field of these functions, and the rule of the bundle makes such a procedure a tool. The exception for `geo.distanceKm` is gone, because its fields have a description now. Each new tool is pure.
- Updated dependencies [473c168]
- Updated dependencies [473c168]
  - @procedures/geo@0.76.2
  - @procedures/client@0.76.2
  - @procedures/compiler@0.76.2
  - @procedures/exif@0.76.2
  - @procedures/http@0.76.2
  - @procedures/ics@0.76.2
  - @procedures/mail@0.76.2
  - @procedures/weather@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1
  - @procedures/compiler@0.76.1
  - @procedures/exif@0.76.1
  - @procedures/geo@0.76.1
  - @procedures/http@0.76.1
  - @procedures/ics@0.76.1
  - @procedures/mail@0.76.1
  - @procedures/weather@0.76.1

## 0.76.0

### Patch Changes

- Updated dependencies [410ed5c]
- Updated dependencies [75d75e7]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
- Updated dependencies [7e29428]
  - @procedures/client@0.76.0
  - @procedures/compiler@0.76.0
  - @procedures/geo@0.76.0
  - @procedures/exif@0.76.0
  - @procedures/http@0.76.0
  - @procedures/ics@0.76.0
  - @procedures/mail@0.76.0
  - @procedures/weather@0.76.0

## 0.75.1

### Patch Changes

- @procedures/exif@0.75.1
  - @procedures/client@0.75.1
  - @procedures/compiler@0.75.1
  - @procedures/geo@0.75.1
  - @procedures/http@0.75.1
  - @procedures/ics@0.75.1
  - @procedures/mail@0.75.1
  - @procedures/weather@0.75.1

## 0.75.0

### Patch Changes

- a631fca: `geo.archivedAlerts` gives the archived public alerts of FEMA IPAWS whose area has a point, newest first, from the OpenFEMA dataset `IpawsArchivedAlerts`. The archive gets a message 24 hours after its sent time. The procedure is also a tool of the assistant bundle.
  
  The request and the check of the answer are data: the document `IPAWS_ARCHIVE_OPERATION`.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH.
- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [401947d]
- Updated dependencies [c7cea42]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0
  - @procedures/compiler@0.75.0
  - @procedures/geo@0.75.0
  - @procedures/exif@0.75.0
  - @procedures/http@0.75.0
  - @procedures/ics@0.75.0
  - @procedures/mail@0.75.0
  - @procedures/weather@0.75.0

## 0.74.1

### Patch Changes

- @procedures/client@0.74.1
  - @procedures/compiler@0.74.1
  - @procedures/exif@0.74.1
  - @procedures/geo@0.74.1
  - @procedures/http@0.74.1
  - @procedures/ics@0.74.1
  - @procedures/mail@0.74.1
  - @procedures/weather@0.74.1

## 0.74.0

### Patch Changes

- 3850c2e: Three wraps of outside APIs.
  
  - `llm.embed` gives one vector for each text, from the embeddings route of an OpenAI-shape API (the OpenAI API or `llama-server`). It sends the texts in batches. A module with another server sends no OpenAI key.
  - `geo.weatherAlerts` gives the active alerts of the US National Weather Service at a point.
  - `geo.earthquakes` gives the earthquakes around a point from the U.S. Geological Survey.
  - The two `geo` procedures are tools of the assistant bundle.
  - The new error code `NO_MODEL` of `LlmError` tells that `llm.embed` has no model.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 333fc00: A generated procedure becomes an MCP tool when each field of its input, and each field of an object output, has a description. The model reads these descriptions to call a tool.
  
  - `@procedures/compiler` has two new functions. `fieldsWithoutText(manifest, procedure)` gives the fields of a procedure of an exports manifest with no description. `proceduresWithoutText(manifest)` gives the keys of the procedures with such a field.
  - `@procedures/bundle-assistant` gives 28 generated procedures of `geo` as new tools: the procedures with a description for each field, for example `geo.areaSquareMeters`, `geo.sunPosition` and `geo.viewshed`. Each one is pure. The other generated procedures of `geo` stay out of the tools until the home gives the text of their fields. `geo.distanceKm` stays a tool.
  - `@procedures/bundle-mcp` keeps the generated procedures of `@mark1russell7/cue` out of the tools by the same rule. The tools do not change, because the home gives no text for the fields yet.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The compiler has two new exports, and the assistant bundle has new tools. No tool goes away, and no schema changes.
- 68ee45f: New procedures with no effect: `geo.parseLatLon`, `geo.parseGeometry`, `geo.parseGeoJson` and `geo.lineReference`. A parse gives the `GeoError` of a refusal as a record. `geo.lineReference` answers many queries of one line. These procedures are not MCP tools of the assistant bundle.
- 9d401f4: The doc comments, the descriptions and the change logs use plain words in place of internal references. No API and no behavior changes.
- Updated dependencies [333fc00]
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [f6887c1]
- Updated dependencies [20898a9]
- Updated dependencies [3850c2e]
- Updated dependencies [333fc00]
- Updated dependencies [333fc00]
- Updated dependencies [4395c07]
- Updated dependencies [3850c2e]
- Updated dependencies [333fc00]
- Updated dependencies [333fc00]
- Updated dependencies [68ee45f]
- Updated dependencies [4395c07]
- Updated dependencies [20898a9]
- Updated dependencies [333fc00]
- Updated dependencies [c8c697b]
- Updated dependencies [47e0f47]
- Updated dependencies [20898a9]
- Updated dependencies [333fc00]
- Updated dependencies [613eae8]
- Updated dependencies [333fc00]
- Updated dependencies [018ab2b]
- Updated dependencies [9d401f4]
- Updated dependencies [333fc00]
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [d420311]
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
  - @procedures/compiler@0.74.0
  - @procedures/client@0.74.0
  - @procedures/geo@0.74.0
  - @procedures/exif@0.74.0
  - @procedures/http@0.74.0
  - @procedures/ics@0.74.0
  - @procedures/mail@0.74.0
  - @procedures/weather@0.74.0

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0
  - @procedures/exif@0.73.0
  - @procedures/geo@0.73.0
  - @procedures/http@0.73.0
  - @procedures/ics@0.73.0
  - @procedures/mail@0.73.0
  - @procedures/weather@0.73.0

## 0.72.0

### Patch Changes

- Updated dependencies [aa09607]
- Updated dependencies [4321bb1]
- Updated dependencies [28cf8f0]
- Updated dependencies [52ceba6]
  - @procedures/geo@0.72.0
  - @procedures/client@0.72.0
  - @procedures/exif@0.72.0
  - @procedures/http@0.72.0
  - @procedures/ics@0.72.0
  - @procedures/mail@0.72.0
  - @procedures/weather@0.72.0

## 0.71.5

### Patch Changes

- @procedures/client@0.71.5
  - @procedures/exif@0.71.5
  - @procedures/geo@0.71.5
  - @procedures/http@0.71.5
  - @procedures/ics@0.71.5
  - @procedures/mail@0.71.5
  - @procedures/weather@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4
  - @procedures/exif@0.71.4
  - @procedures/geo@0.71.4
  - @procedures/http@0.71.4
  - @procedures/ics@0.71.4
  - @procedures/mail@0.71.4
  - @procedures/weather@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3
  - @procedures/exif@0.71.3
  - @procedures/geo@0.71.3
  - @procedures/http@0.71.3
  - @procedures/ics@0.71.3
  - @procedures/mail@0.71.3
  - @procedures/weather@0.71.3

## 0.71.2

### Patch Changes

- @procedures/client@0.71.2
  - @procedures/exif@0.71.2
  - @procedures/geo@0.71.2
  - @procedures/http@0.71.2
  - @procedures/ics@0.71.2
  - @procedures/mail@0.71.2
  - @procedures/weather@0.71.2

## 0.71.1

### Patch Changes

- @procedures/client@0.71.1
  - @procedures/exif@0.71.1
  - @procedures/geo@0.71.1
  - @procedures/http@0.71.1
  - @procedures/ics@0.71.1
  - @procedures/mail@0.71.1
  - @procedures/weather@0.71.1

## 0.71.0

### Patch Changes

- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
  - @procedures/client@0.71.0
  - @procedures/exif@0.71.0
  - @procedures/geo@0.71.0
  - @procedures/http@0.71.0
  - @procedures/ics@0.71.0
  - @procedures/mail@0.71.0
  - @procedures/weather@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11
  - @procedures/exif@0.70.11
  - @procedures/geo@0.70.11
  - @procedures/http@0.70.11
  - @procedures/ics@0.70.11
  - @procedures/mail@0.70.11
  - @procedures/weather@0.70.11

## 0.70.10

### Patch Changes

- @procedures/client@0.70.10
  - @procedures/exif@0.70.10
  - @procedures/geo@0.70.10
  - @procedures/http@0.70.10
  - @procedures/ics@0.70.10
  - @procedures/mail@0.70.10
  - @procedures/weather@0.70.10

## 0.70.9

### Patch Changes

- Updated dependencies [1818948]
  - @procedures/client@0.70.9
  - @procedures/exif@0.70.9
  - @procedures/geo@0.70.9
  - @procedures/http@0.70.9
  - @procedures/ics@0.70.9
  - @procedures/mail@0.70.9
  - @procedures/weather@0.70.9

## 0.70.8

### Patch Changes

- @procedures/client@0.70.8
  - @procedures/exif@0.70.8
  - @procedures/geo@0.70.8
  - @procedures/http@0.70.8
  - @procedures/ics@0.70.8
  - @procedures/mail@0.70.8
  - @procedures/weather@0.70.8

## 0.70.7

### Patch Changes

- @procedures/client@0.70.7
  - @procedures/exif@0.70.7
  - @procedures/geo@0.70.7
  - @procedures/http@0.70.7
  - @procedures/ics@0.70.7
  - @procedures/mail@0.70.7
  - @procedures/weather@0.70.7

## 0.70.6

### Patch Changes

- @procedures/client@0.70.6
  - @procedures/exif@0.70.6
  - @procedures/geo@0.70.6
  - @procedures/http@0.70.6
  - @procedures/ics@0.70.6
  - @procedures/mail@0.70.6
  - @procedures/weather@0.70.6

## 0.70.5

### Patch Changes

- Updated dependencies [a580544]
  - @procedures/client@0.70.5
  - @procedures/exif@0.70.5
  - @procedures/geo@0.70.5
  - @procedures/http@0.70.5
  - @procedures/ics@0.70.5
  - @procedures/mail@0.70.5
  - @procedures/weather@0.70.5

## 0.70.4

### Patch Changes

- @procedures/client@0.70.4
  - @procedures/exif@0.70.4
  - @procedures/geo@0.70.4
  - @procedures/http@0.70.4
  - @procedures/ics@0.70.4
  - @procedures/mail@0.70.4
  - @procedures/weather@0.70.4

## 0.70.3

### Patch Changes

- @procedures/client@0.70.3
  - @procedures/exif@0.70.3
  - @procedures/geo@0.70.3
  - @procedures/http@0.70.3
  - @procedures/ics@0.70.3
  - @procedures/mail@0.70.3
  - @procedures/weather@0.70.3

## 0.70.2

### Patch Changes

- @procedures/client@0.70.2
  - @procedures/exif@0.70.2
  - @procedures/geo@0.70.2
  - @procedures/http@0.70.2
  - @procedures/ics@0.70.2
  - @procedures/mail@0.70.2
  - @procedures/weather@0.70.2

## 0.70.1

### Patch Changes

- @procedures/client@0.70.1
  - @procedures/exif@0.70.1
  - @procedures/geo@0.70.1
  - @procedures/http@0.70.1
  - @procedures/ics@0.70.1
  - @procedures/mail@0.70.1
  - @procedures/weather@0.70.1

## 0.70.0

### Patch Changes

- Updated dependencies [fcb8e9b]
  - @procedures/client@0.70.0
  - @procedures/exif@0.70.0
  - @procedures/geo@0.70.0
  - @procedures/http@0.70.0
  - @procedures/ics@0.70.0
  - @procedures/mail@0.70.0
  - @procedures/weather@0.70.0

## 0.69.10

### Patch Changes

- Updated dependencies [5e657d6]
  - @procedures/geo@0.69.10
  - @procedures/client@0.69.10
  - @procedures/exif@0.69.10
  - @procedures/http@0.69.10
  - @procedures/ics@0.69.10
  - @procedures/mail@0.69.10
  - @procedures/weather@0.69.10

## 0.69.9

### Patch Changes

- @procedures/client@0.69.9
  - @procedures/exif@0.69.9
  - @procedures/geo@0.69.9
  - @procedures/http@0.69.9
  - @procedures/ics@0.69.9
  - @procedures/mail@0.69.9
  - @procedures/weather@0.69.9

## 0.69.8

### Patch Changes

- @procedures/client@0.69.8
  - @procedures/exif@0.69.8
  - @procedures/geo@0.69.8
  - @procedures/http@0.69.8
  - @procedures/ics@0.69.8
  - @procedures/mail@0.69.8
  - @procedures/weather@0.69.8

## 0.69.7

### Patch Changes

- Updated dependencies [7fd7985]
  - @procedures/geo@0.69.7
  - @procedures/client@0.69.7
  - @procedures/exif@0.69.7
  - @procedures/http@0.69.7
  - @procedures/ics@0.69.7
  - @procedures/mail@0.69.7
  - @procedures/weather@0.69.7

## 0.69.6

### Patch Changes

- Updated dependencies [a189288]
  - @procedures/geo@0.69.6
  - @procedures/client@0.69.6
  - @procedures/exif@0.69.6
  - @procedures/http@0.69.6
  - @procedures/ics@0.69.6
  - @procedures/mail@0.69.6
  - @procedures/weather@0.69.6

## 0.69.5

### Patch Changes

- Updated dependencies [7df2c35]
- Updated dependencies [0843c01]
  - @procedures/geo@0.69.5
  - @procedures/client@0.69.5
  - @procedures/exif@0.69.5
  - @procedures/http@0.69.5
  - @procedures/ics@0.69.5
  - @procedures/mail@0.69.5
  - @procedures/weather@0.69.5

## 0.69.4

### Patch Changes

- Updated dependencies [40af235]
  - @procedures/geo@0.69.4
  - @procedures/client@0.69.4
  - @procedures/exif@0.69.4
  - @procedures/http@0.69.4
  - @procedures/ics@0.69.4
  - @procedures/mail@0.69.4
  - @procedures/weather@0.69.4

## 0.69.3

### Patch Changes

- Updated dependencies [2db33f1]
  - @procedures/geo@0.69.3
  - @procedures/http@0.69.3
  - @procedures/weather@0.69.3
  - @procedures/client@0.69.3
  - @procedures/exif@0.69.3
  - @procedures/ics@0.69.3
  - @procedures/mail@0.69.3

## 0.69.2

### Patch Changes

- 75b5834: The test of the exemptions of `@procedures/geo` no longer pins the list of the names. Each function of `@mark1russell7/geo` with an output that is not JSON has an entry with its reason, and the procedures that give its JSON form. `simplifyRegionsSteps` of `@mark1russell7/geo` 0.5.18 and later gives a Generator, so it stays an exemption. `geo.simplifyRegions` gives the same result as JSON.
  
  The test of the host policy of `@procedures/bundle-assistant` sends `geo.ogcFeatures` and `geo.arcgisFeatures` to different hosts. The pace of `geo` waits approximately 4 seconds between two requests to one host, also after a refusal. With one host, the test was near its time limit of 5 seconds.
- Updated dependencies [75b5834]
- Updated dependencies [f1816df]
  - @procedures/geo@0.69.2
  - @procedures/client@0.69.2
  - @procedures/exif@0.69.2
  - @procedures/http@0.69.2
  - @procedures/ics@0.69.2
  - @procedures/mail@0.69.2
  - @procedures/weather@0.69.2

## 0.69.1

### Patch Changes

- 2003049: The new procedure `geo.ogcFeatures` gives the items of an OGC API Features collection in a box as GeoJSON. It asks for the first page, then it follows the `next` link of each page. The query can have a CQL2 filter, other query parameters, a time and the properties. A `next` link to another origin is an error. The pure parts are exported: `ogcItemsUrl`, `ogcExchange`, `ogcPage` and `isOgcItemsUrl`. They work in a browser, and the fetch stays with the caller.
  
  `geo.ogcFeatures` is in `@procedures/bundle-assistant`, but it is not an MCP tool. It reads a collection of any host, so a tool call can carry data out in the URL.
- Updated dependencies [2003049]
  - @procedures/geo@0.69.1
  - @procedures/client@0.69.1
  - @procedures/exif@0.69.1
  - @procedures/http@0.69.1
  - @procedures/ics@0.69.1
  - @procedures/mail@0.69.1
  - @procedures/weather@0.69.1

## 0.69.0

### Patch Changes

- @procedures/client@0.69.0
  - @procedures/exif@0.69.0
  - @procedures/geo@0.69.0
  - @procedures/http@0.69.0
  - @procedures/ics@0.69.0
  - @procedures/mail@0.69.0
  - @procedures/weather@0.69.0

## 0.68.19

### Patch Changes

- Updated dependencies [8306cd2]
- Updated dependencies [1cb0c3d]
  - @procedures/geo@0.68.19
  - @procedures/client@0.68.19
  - @procedures/exif@0.68.19
  - @procedures/http@0.68.19
  - @procedures/ics@0.68.19
  - @procedures/mail@0.68.19
  - @procedures/weather@0.68.19

## 0.68.18

### Patch Changes

- f0952a2: `geo.solarAtPoint` gives the monthly solar irradiation at a point from PVGIS, the Photovoltaic Geographical Information System of the European Commission.
  
  - The pure functions `solarExchange` and `solarRadiation` make the GET of the tool `MRcalc` and read its answer.
  - The output has the rows of each month of each year, the 12 monthly means and the yearly total, in kWh/m².
  - The defaults are version 5.2 of the API and the database `PVGIS-NSRDB`. The export `PVGIS_ATTRIBUTION` gives the citation (CC BY 4.0).
  - `geo.solarAtPoint` is a tool of `@procedures/bundle-assistant`. It reads one public service.
  - The version is a PATCH: before 1.0.0, a new feature raises the PATCH number.
- Updated dependencies [f0952a2]
  - @procedures/geo@0.68.18
  - @procedures/client@0.68.18
  - @procedures/exif@0.68.18
  - @procedures/http@0.68.18
  - @procedures/ics@0.68.18
  - @procedures/mail@0.68.18
  - @procedures/weather@0.68.18

## 0.68.17

### Patch Changes

- @procedures/client@0.68.17
  - @procedures/exif@0.68.17
  - @procedures/geo@0.68.17
  - @procedures/http@0.68.17
  - @procedures/ics@0.68.17
  - @procedures/mail@0.68.17
  - @procedures/weather@0.68.17

## 0.68.16

### Patch Changes

- @procedures/client@0.68.16
  - @procedures/exif@0.68.16
  - @procedures/geo@0.68.16
  - @procedures/http@0.68.16
  - @procedures/ics@0.68.16
  - @procedures/mail@0.68.16
  - @procedures/weather@0.68.16

## 0.68.15

### Patch Changes

- @procedures/client@0.68.15
  - @procedures/exif@0.68.15
  - @procedures/geo@0.68.15
  - @procedures/http@0.68.15
  - @procedures/ics@0.68.15
  - @procedures/mail@0.68.15
  - @procedures/weather@0.68.15

## 0.68.14

### Patch Changes

- Updated dependencies [a842986]
  - @procedures/geo@0.68.14
  - @procedures/client@0.68.14
  - @procedures/exif@0.68.14
  - @procedures/http@0.68.14
  - @procedures/ics@0.68.14
  - @procedures/mail@0.68.14
  - @procedures/weather@0.68.14

## 0.68.13

### Patch Changes

- Updated dependencies [c2b62a5]
- Updated dependencies [3974b4a]
  - @procedures/mail@0.68.13
  - @procedures/geo@0.68.13
  - @procedures/client@0.68.13
  - @procedures/exif@0.68.13
  - @procedures/http@0.68.13
  - @procedures/ics@0.68.13
  - @procedures/weather@0.68.13

## 0.68.12

### Patch Changes

- @procedures/client@0.68.12
  - @procedures/exif@0.68.12
  - @procedures/geo@0.68.12
  - @procedures/http@0.68.12
  - @procedures/ics@0.68.12
  - @procedures/mail@0.68.12
  - @procedures/weather@0.68.12

## 0.68.11

### Patch Changes

- Updated dependencies [40ebe03]
  - @procedures/geo@0.68.11
  - @procedures/client@0.68.11
  - @procedures/exif@0.68.11
  - @procedures/http@0.68.11
  - @procedures/ics@0.68.11
  - @procedures/mail@0.68.11
  - @procedures/weather@0.68.11

## 0.68.10

### Patch Changes

- a47f3df: A POST that only reads, for a service that takes its query only in the body of a POST.
  
  - `createHostFetch()` of `@procedures/http` takes the new option `readOnlyPost`: the hosts that take a POST with a body. The default is no host, so the default fetch sends no POST. An entry is one host name or IP address, with a port or without one. It has no wildcard and no range. A POST follows no redirect.
  - The new procedure `geo.soilAtPoint` of `@procedures/geo` gives the soil at a point, from USDA Soil Data Access (SSURGO). Its POST goes only to the endpoint of that service. The transport of `@procedures/geo` sends a POST only for a request that tells that it only reads.
  - `geo.soilAtPoint` is a tool of `@procedures/bundle-assistant`. The `fetch` of `geo` in `mcpHostModules` takes a POST only for the host `sdmdataaccess.sc.egov.usda.gov`.
- Updated dependencies [a47f3df]
- Updated dependencies [5d86e15]
  - @procedures/http@0.68.10
  - @procedures/geo@0.68.10
  - @procedures/weather@0.68.10
  - @procedures/client@0.68.10
  - @procedures/exif@0.68.10
  - @procedures/ics@0.68.10
  - @procedures/mail@0.68.10

## 0.68.9

### Patch Changes

- @procedures/client@0.68.9
  - @procedures/exif@0.68.9
  - @procedures/geo@0.68.9
  - @procedures/http@0.68.9
  - @procedures/ics@0.68.9
  - @procedures/mail@0.68.9
  - @procedures/weather@0.68.9

## 0.68.8

### Patch Changes

- Updated dependencies [94fb4ce]
  - @procedures/geo@0.68.8
  - @procedures/client@0.68.8
  - @procedures/exif@0.68.8
  - @procedures/http@0.68.8
  - @procedures/ics@0.68.8
  - @procedures/mail@0.68.8
  - @procedures/weather@0.68.8

## 0.68.7

### Patch Changes

- @procedures/client@0.68.7
  - @procedures/exif@0.68.7
  - @procedures/geo@0.68.7
  - @procedures/http@0.68.7
  - @procedures/ics@0.68.7
  - @procedures/mail@0.68.7
  - @procedures/weather@0.68.7

## 0.68.6

### Patch Changes

- @procedures/client@0.68.6
  - @procedures/exif@0.68.6
  - @procedures/geo@0.68.6
  - @procedures/http@0.68.6
  - @procedures/ics@0.68.6
  - @procedures/mail@0.68.6
  - @procedures/weather@0.68.6

## 0.68.5

### Patch Changes

- Updated dependencies [22d7850]
  - @procedures/geo@0.68.5
  - @procedures/client@0.68.5
  - @procedures/exif@0.68.5
  - @procedures/http@0.68.5
  - @procedures/ics@0.68.5
  - @procedures/mail@0.68.5
  - @procedures/weather@0.68.5

## 0.68.4

### Patch Changes

- Updated dependencies [2a91074]
  - @procedures/geo@0.68.4
  - @procedures/client@0.68.4
  - @procedures/exif@0.68.4
  - @procedures/http@0.68.4
  - @procedures/ics@0.68.4
  - @procedures/mail@0.68.4
  - @procedures/weather@0.68.4

## 0.68.3

### Patch Changes

- Updated dependencies [70cb9d4]
- Updated dependencies [e7afb10]
- Updated dependencies [1e4e921]
- Updated dependencies [f2f04e6]
- Updated dependencies [276413d]
  - @procedures/geo@0.68.3
  - @procedures/client@0.68.3
  - @procedures/exif@0.68.3
  - @procedures/http@0.68.3
  - @procedures/ics@0.68.3
  - @procedures/mail@0.68.3
  - @procedures/weather@0.68.3

## 0.68.2

### Patch Changes

- Updated dependencies [ecdebdf]
  - @procedures/geo@0.68.2
  - @procedures/client@0.68.2
  - @procedures/exif@0.68.2
  - @procedures/http@0.68.2
  - @procedures/ics@0.68.2
  - @procedures/mail@0.68.2
  - @procedures/weather@0.68.2

## 0.68.1

### Patch Changes

- a3998f8: Two new procedures give the map data of a box as GeoJSON. `geo.osmFeatures` gives the features of OpenStreetMap that a list of tag selectors selects, through the Overpass API. `geo.arcgisFeatures` gives the features of an ArcGIS layer, page by page. Both send their requests through `polite-crawler/api`: one request in progress for each host, a rest between two requests, and a stop after a refusal. The pure parts are exported: `overpassQuery`, `osmFeatures`, `arcgisExchange`, `arcgisPage` and `isOsmArea`. The option `fetch` of `createGeoModule()` now has the type `GeoFetch`. Each `FetchJson` is a `GeoFetch`, so each host keeps its code. The new option `pace` shares the pace of other API clients. A refusal of the host policy keeps its code `FORBIDDEN` and its reason.
  
  The two procedures are in `@procedures/bundle-assistant`, but they are not MCP tools. `geo.arcgisFeatures` reads a layer of any host, so a tool call can carry data out in the URL. `geo.osmFeatures` can give megabytes of features for one box.
- Updated dependencies [a3998f8]
  - @procedures/geo@0.68.1
  - @procedures/client@0.68.1
  - @procedures/exif@0.68.1
  - @procedures/http@0.68.1
  - @procedures/ics@0.68.1
  - @procedures/mail@0.68.1
  - @procedures/weather@0.68.1

## 0.68.0

### Patch Changes

- Updated dependencies [da6b790]
- Updated dependencies [500a6cf]
  - @procedures/client@0.68.0
  - @procedures/exif@0.68.0
  - @procedures/geo@0.68.0
  - @procedures/http@0.68.0
  - @procedures/ics@0.68.0
  - @procedures/mail@0.68.0
  - @procedures/weather@0.68.0

## 0.67.0

### Patch Changes

- @procedures/client@0.67.0
  - @procedures/exif@0.67.0
  - @procedures/geo@0.67.0
  - @procedures/http@0.67.0
  - @procedures/ics@0.67.0
  - @procedures/mail@0.67.0
  - @procedures/weather@0.67.0

## 0.66.0

### Patch Changes

- @procedures/client@0.66.0
  - @procedures/exif@0.66.0
  - @procedures/geo@0.66.0
  - @procedures/http@0.66.0
  - @procedures/ics@0.66.0
  - @procedures/mail@0.66.0
  - @procedures/weather@0.66.0

## 0.65.0

### Patch Changes

- Updated dependencies [e7ec32b]
- Updated dependencies [4e20391]
- Updated dependencies [abf52af]
- Updated dependencies [a2a09b7]
- Updated dependencies [ffb85af]
- Updated dependencies [f1c599f]
  - @procedures/client@0.65.0
  - @procedures/geo@0.65.0
  - @procedures/exif@0.65.0
  - @procedures/http@0.65.0
  - @procedures/ics@0.65.0
  - @procedures/mail@0.65.0
  - @procedures/weather@0.65.0

## 0.64.0

### Patch Changes

- 68366eb: `@procedures/geo` has the wrap of kind 1 of its home: 42 of 48 functions of `@mark1russell7/geo` are procedures, made from the types of the home.
  
  - The generated procedures are in the namespace `geo`, next to the hand-written `geo.geocode`, `geo.route`, `geo.distance` and `geo.geohash`. `geoModule` and `createGeoModule()` have both parts.
  - The new exports `geoManifest` and `geoHomeProcedures` give the manifest and the generated procedures.
  - The overlay exempts the function `geohash`, because the hand-written procedure `geo.geohash` has this name. The other 5 functions give a `GeoError` instance or a function.
  - `geo.distance` is deprecated. `geo.distanceKm` with `radiusKm: 6371` gives the same value. A later MINOR of the client group removes `geo.distance`.
  - The range of `@mark1russell7/geo` goes from `^0.3.1` to `^0.5.3`. The MINOR steps of 0.4.0 and 0.5.0 only add values to `GeoErrorCode`, and this package does not read that type.
  - `@procedures/bundle-assistant` gives `geo.distanceKm` as a new tool, the replacement of `geo.distance`. Its `mcpExclude` keeps the other generated procedures out of the tools, from `geoManifest`. Each tool costs approximately 386 tokens in the tool list of a session.
  - The wrap is pure. The new program `point-at-the-median-distance` of `wraps.programs.json` uses geo and statistics.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The new procedures and exports add to the API, and each old procedure keeps its behavior.
- Updated dependencies [6f8219e]
- Updated dependencies [bdca30d]
- Updated dependencies [68366eb]
- Updated dependencies [dfd04b7]
- Updated dependencies [7d303f3]
- Updated dependencies [ce0d511]
- Updated dependencies [49b516e]
  - @procedures/client@0.64.0
  - @procedures/geo@0.64.0
  - @procedures/exif@0.64.0
  - @procedures/http@0.64.0
  - @procedures/ics@0.64.0
  - @procedures/mail@0.64.0
  - @procedures/weather@0.64.0

## 0.63.0

### Patch Changes

- Updated dependencies [3dede6e]
  - @procedures/client@0.63.0
  - @procedures/exif@0.63.0
  - @procedures/geo@0.63.0
  - @procedures/http@0.63.0
  - @procedures/ics@0.63.0
  - @procedures/mail@0.63.0
  - @procedures/weather@0.63.0

## 0.62.1

### Patch Changes

- Updated dependencies [02582c5]
- Updated dependencies [365aad4]
  - @procedures/client@0.62.1
  - @procedures/exif@0.62.1
  - @procedures/geo@0.62.1
  - @procedures/http@0.62.1
  - @procedures/ics@0.62.1
  - @procedures/mail@0.62.1
  - @procedures/weather@0.62.1

## 0.62.0

### Patch Changes

- Updated dependencies [14f61a7]
  - @procedures/client@0.62.0
  - @procedures/exif@0.62.0
  - @procedures/geo@0.62.0
  - @procedures/http@0.62.0
  - @procedures/ics@0.62.0
  - @procedures/mail@0.62.0
  - @procedures/weather@0.62.0

## 0.61.0

### Patch Changes

- Updated dependencies [8506442]
- Updated dependencies [f9a78f9]
- Updated dependencies [3eb4b59]
  - @procedures/client@0.61.0
  - @procedures/exif@0.61.0
  - @procedures/geo@0.61.0
  - @procedures/http@0.61.0
  - @procedures/ics@0.61.0
  - @procedures/mail@0.61.0
  - @procedures/weather@0.61.0

## 0.60.1

### Patch Changes

- Updated dependencies [beca782]
- Updated dependencies [6dbc47e]
- Updated dependencies [663465c]
- Updated dependencies [66585f5]
- Updated dependencies [511d820]
- Updated dependencies [02a7074]
- Updated dependencies [265f41c]
- Updated dependencies [a87cdda]
- Updated dependencies [94b5f88]
- Updated dependencies [ca23351]
- Updated dependencies [84e1b25]
- Updated dependencies [fe6cd23]
- Updated dependencies [e9b7551]
  - @procedures/client@0.60.1
  - @procedures/exif@0.60.1
  - @procedures/geo@0.60.1
  - @procedures/http@0.60.1
  - @procedures/ics@0.60.1
  - @procedures/mail@0.60.1
  - @procedures/weather@0.60.1

## 0.60.0

### Patch Changes

- Updated dependencies [89f52d5]
- Updated dependencies [3075d86]
  - @procedures/geo@0.60.0
  - @procedures/client@0.60.0
  - @procedures/exif@0.60.0
  - @procedures/http@0.60.0
  - @procedures/ics@0.60.0
  - @procedures/mail@0.60.0
  - @procedures/weather@0.60.0

## 0.59.1

### Patch Changes

- Updated dependencies [425ea64]
- Updated dependencies [ea801cd]
- Updated dependencies [74ddeff]
- Updated dependencies [6513a83]
- Updated dependencies [8c69a74]
- Updated dependencies [74ddeff]
- Updated dependencies [6cc8f0e]
  - @procedures/client@0.59.1
  - @procedures/exif@0.59.1
  - @procedures/geo@0.59.1
  - @procedures/http@0.59.1
  - @procedures/ics@0.59.1
  - @procedures/mail@0.59.1
  - @procedures/weather@0.59.1

## 0.59.0

### Patch Changes

- Updated dependencies [8f8e5b2]
  - @procedures/client@0.59.0
  - @procedures/exif@0.59.0
  - @procedures/geo@0.59.0
  - @procedures/http@0.59.0
  - @procedures/ics@0.59.0
  - @procedures/mail@0.59.0
  - @procedures/weather@0.59.0

## 0.58.2

### Patch Changes

- Updated dependencies [217871c]
  - @procedures/client@0.58.2
  - @procedures/exif@0.58.2
  - @procedures/geo@0.58.2
  - @procedures/http@0.58.2
  - @procedures/ics@0.58.2
  - @procedures/mail@0.58.2
  - @procedures/weather@0.58.2

## 0.58.1

### Patch Changes

- Updated dependencies [1d47080]
  - @procedures/client@0.58.1
  - @procedures/exif@0.58.1
  - @procedures/geo@0.58.1
  - @procedures/http@0.58.1
  - @procedures/ics@0.58.1
  - @procedures/mail@0.58.1
  - @procedures/weather@0.58.1

## 0.58.0

### Patch Changes

- Updated dependencies [11f5035]
  - @procedures/client@0.58.0
  - @procedures/exif@0.58.0
  - @procedures/geo@0.58.0
  - @procedures/http@0.58.0
  - @procedures/ics@0.58.0
  - @procedures/mail@0.58.0
  - @procedures/weather@0.58.0

## 0.57.0

### Patch Changes

- @procedures/client@0.57.0
  - @procedures/exif@0.57.0
  - @procedures/geo@0.57.0
  - @procedures/http@0.57.0
  - @procedures/ics@0.57.0
  - @procedures/mail@0.57.0
  - @procedures/weather@0.57.0

## 0.56.0

### Patch Changes

- 13996cf: An automated dependency update changes the shipped files, so this PATCH ships them.
- Updated dependencies [7498bc1]
- Updated dependencies [13996cf]
- Updated dependencies [13996cf]
  - @procedures/http@0.56.0
  - @procedures/exif@0.56.0
  - @procedures/geo@0.56.0
  - @procedures/ics@0.56.0
  - @procedures/mail@0.56.0
  - @procedures/weather@0.56.0
  - @procedures/client@0.56.0

## 0.55.2

### Patch Changes

- Updated dependencies [a86b44f]
  - @procedures/http@0.55.2
  - @procedures/weather@0.55.2
  - @procedures/client@0.55.2
  - @procedures/exif@0.55.2
  - @procedures/geo@0.55.2
  - @procedures/ics@0.55.2
  - @procedures/mail@0.55.2

## 0.55.1

### Patch Changes

- @procedures/client@0.55.1
  - @procedures/exif@0.55.1
  - @procedures/geo@0.55.1
  - @procedures/http@0.55.1
  - @procedures/ics@0.55.1
  - @procedures/mail@0.55.1
  - @procedures/weather@0.55.1

## 0.55.0

### Patch Changes

- Updated dependencies [fd9c6d4]
  - @procedures/client@0.55.0
  - @procedures/exif@0.55.0
  - @procedures/geo@0.55.0
  - @procedures/http@0.55.0
  - @procedures/ics@0.55.0
  - @procedures/mail@0.55.0
  - @procedures/weather@0.55.0

## 0.54.1

### Patch Changes

- Updated dependencies [13c3a8b]
  - @procedures/client@0.54.1
  - @procedures/exif@0.54.1
  - @procedures/geo@0.54.1
  - @procedures/http@0.54.1
  - @procedures/ics@0.54.1
  - @procedures/mail@0.54.1
  - @procedures/weather@0.54.1

## 0.54.0

### Patch Changes

- 1401489: The tarball of each package leaves out `dist/.tsbuildinfo`. The `files` list of each package has the entry `!dist/.tsbuildinfo` after `dist`.
  
  The build writes this file for incremental builds. An app does not use it, and it added its size to each tarball (61 KB in `@procedures/json` 0.52.3). The conventions rule `pack-no-buildinfo` finds it.
  
  PATCH: the exports and the behavior do not change.
- Updated dependencies [ef8e080]
- Updated dependencies [1401489]
  - @procedures/client@0.54.0
  - @procedures/exif@0.54.0
  - @procedures/geo@0.54.0
  - @procedures/http@0.54.0
  - @procedures/ics@0.54.0
  - @procedures/mail@0.54.0
  - @procedures/weather@0.54.0

## 0.53.1

### Patch Changes

- Updated dependencies [84f0c78]
- Updated dependencies [abf290c]
  - @procedures/client@0.53.1
  - @procedures/exif@0.53.1
  - @procedures/geo@0.53.1
  - @procedures/http@0.53.1
  - @procedures/ics@0.53.1
  - @procedures/mail@0.53.1
  - @procedures/weather@0.53.1

## 0.53.0

### Patch Changes

- Updated dependencies [bc98f77]
- Updated dependencies [11d9084]
- Updated dependencies [5072370]
- Updated dependencies [d84a98c]
- Updated dependencies [d28ccb5]
- Updated dependencies [735cfcf]
- Updated dependencies
- Updated dependencies [556d0a8]
  - @procedures/client@0.53.0
  - @procedures/http@0.53.0
  - @procedures/exif@0.53.0
  - @procedures/geo@0.53.0
  - @procedures/ics@0.53.0
  - @procedures/mail@0.53.0
  - @procedures/weather@0.53.0

## 0.52.5

### Patch Changes

- Updated dependencies [25a5f44]
  - @procedures/client@0.52.5
  - @procedures/exif@0.52.5
  - @procedures/geo@0.52.5
  - @procedures/http@0.52.5
  - @procedures/ics@0.52.5
  - @procedures/mail@0.52.5
  - @procedures/weather@0.52.5

## 0.52.4

### Patch Changes

- @procedures/client@0.52.4
  - @procedures/exif@0.52.4
  - @procedures/geo@0.52.4
  - @procedures/http@0.52.4
  - @procedures/ics@0.52.4
  - @procedures/mail@0.52.4
  - @procedures/weather@0.52.4

## 0.52.3

### Patch Changes

- Updated dependencies [db1bcaa]
  - @procedures/client@0.52.3
  - @procedures/exif@0.52.3
  - @procedures/geo@0.52.3
  - @procedures/http@0.52.3
  - @procedures/ics@0.52.3
  - @procedures/mail@0.52.3
  - @procedures/weather@0.52.3

## 0.52.2

### Patch Changes

- @procedures/client@0.52.2
  - @procedures/exif@0.52.2
  - @procedures/geo@0.52.2
  - @procedures/http@0.52.2
  - @procedures/ics@0.52.2
  - @procedures/mail@0.52.2
  - @procedures/weather@0.52.2

## 0.52.1

### Patch Changes

- @procedures/client@0.52.1
  - @procedures/exif@0.52.1
  - @procedures/geo@0.52.1
  - @procedures/http@0.52.1
  - @procedures/ics@0.52.1
  - @procedures/mail@0.52.1
  - @procedures/weather@0.52.1

## 0.52.0

### Patch Changes

- @procedures/client@0.52.0
  - @procedures/exif@0.52.0
  - @procedures/geo@0.52.0
  - @procedures/http@0.52.0
  - @procedures/ics@0.52.0
  - @procedures/mail@0.52.0
  - @procedures/weather@0.52.0

## 0.51.0

### Patch Changes

- Updated dependencies [0c3bfa3]
  - @procedures/client@0.51.0
  - @procedures/exif@0.51.0
  - @procedures/geo@0.51.0
  - @procedures/http@0.51.0
  - @procedures/ics@0.51.0
  - @procedures/mail@0.51.0
  - @procedures/weather@0.51.0

## 0.50.0

### Patch Changes

- Updated dependencies [54cdb34]
  - @procedures/client@0.50.0
  - @procedures/exif@0.50.0
  - @procedures/geo@0.50.0
  - @procedures/http@0.50.0
  - @procedures/ics@0.50.0
  - @procedures/mail@0.50.0
  - @procedures/weather@0.50.0

## 0.49.1

### Patch Changes

- Updated dependencies [a11008a]
  - @procedures/client@0.49.1
  - @procedures/exif@0.49.1
  - @procedures/geo@0.49.1
  - @procedures/http@0.49.1
  - @procedures/ics@0.49.1
  - @procedures/mail@0.49.1
  - @procedures/weather@0.49.1

## 0.49.0

### Patch Changes

- Updated dependencies [bf0aa79]
- Updated dependencies [a1aedc5]
  - @procedures/client@0.49.0
  - @procedures/exif@0.49.0
  - @procedures/geo@0.49.0
  - @procedures/http@0.49.0
  - @procedures/ics@0.49.0
  - @procedures/mail@0.49.0
  - @procedures/weather@0.49.0

## 0.48.2

### Patch Changes

- Updated dependencies [08beec5]
- Updated dependencies [48b7127]
  - @procedures/client@0.48.2
  - @procedures/exif@0.48.2
  - @procedures/geo@0.48.2
  - @procedures/http@0.48.2
  - @procedures/ics@0.48.2
  - @procedures/mail@0.48.2
  - @procedures/weather@0.48.2

## 0.48.1

### Patch Changes

- Updated dependencies [2d7edae]
  - @procedures/client@0.48.1
  - @procedures/exif@0.48.1
  - @procedures/geo@0.48.1
  - @procedures/http@0.48.1
  - @procedures/ics@0.48.1
  - @procedures/mail@0.48.1
  - @procedures/weather@0.48.1

## 0.48.0

### Patch Changes

- Updated dependencies [17a18ec]
- Updated dependencies [06088f9]
- Updated dependencies [71f9c6e]
- Updated dependencies [c839add]
  - @procedures/client@0.48.0
  - @procedures/http@0.48.0
  - @procedures/exif@0.48.0
  - @procedures/geo@0.48.0
  - @procedures/ics@0.48.0
  - @procedures/mail@0.48.0
  - @procedures/weather@0.48.0

## 0.47.2

### Patch Changes

- Updated dependencies [0650616]
- Updated dependencies [ae1e3fd]
- Updated dependencies [f1ece74]
  - @procedures/client@0.47.2
  - @procedures/exif@0.47.2
  - @procedures/geo@0.47.2
  - @procedures/http@0.47.2
  - @procedures/ics@0.47.2
  - @procedures/mail@0.47.2
  - @procedures/weather@0.47.2

## 0.47.1

### Patch Changes

- Updated dependencies [f845c6d]
  - @procedures/client@0.47.1
  - @procedures/exif@0.47.1
  - @procedures/geo@0.47.1
  - @procedures/http@0.47.1
  - @procedures/ics@0.47.1
  - @procedures/mail@0.47.1
  - @procedures/weather@0.47.1

## 0.47.0

### Patch Changes

- Updated dependencies [c9125a8]
- Updated dependencies [335728b]
- Updated dependencies [d987202]
- Updated dependencies [45a737f]
- Updated dependencies [d77e9e8]
- Updated dependencies [e913014]
- Updated dependencies [2f0c7b0]
- Updated dependencies [ad70c38]
- Updated dependencies [47819c6]
  - @procedures/client@0.47.0
  - @procedures/exif@0.47.0
  - @procedures/geo@0.47.0
  - @procedures/http@0.47.0
  - @procedures/ics@0.47.0
  - @procedures/mail@0.47.0
  - @procedures/weather@0.47.0

## 0.46.0

### Patch Changes

- Updated dependencies [10dcc3c]
  - @procedures/client@0.46.0
  - @procedures/exif@0.46.0
  - @procedures/geo@0.46.0
  - @procedures/http@0.46.0
  - @procedures/ics@0.46.0
  - @procedures/mail@0.46.0
  - @procedures/weather@0.46.0

## 0.45.0

### Patch Changes

- Updated dependencies [fbb50fa]
- Updated dependencies [845902b]
- Updated dependencies [70b2245]
  - @procedures/client@0.45.0
  - @procedures/exif@0.45.0
  - @procedures/geo@0.45.0
  - @procedures/http@0.45.0
  - @procedures/ics@0.45.0
  - @procedures/mail@0.45.0
  - @procedures/weather@0.45.0

## 0.44.0

### Patch Changes

- Updated dependencies [4dada47]
- Updated dependencies [19b7a25]
  - @procedures/client@0.44.0
  - @procedures/exif@0.44.0
  - @procedures/geo@0.44.0
  - @procedures/http@0.44.0
  - @procedures/ics@0.44.0
  - @procedures/mail@0.44.0
  - @procedures/weather@0.44.0

## 0.43.0

### Patch Changes

- @procedures/client@0.43.0
  - @procedures/exif@0.43.0
  - @procedures/geo@0.43.0
  - @procedures/http@0.43.0
  - @procedures/ics@0.43.0
  - @procedures/mail@0.43.0
  - @procedures/weather@0.43.0

## 0.42.0

### Patch Changes

- Updated dependencies [7ca9953]
- Updated dependencies [226ae02]
- Updated dependencies [e4cb0cf]
  - @procedures/client@0.42.0
  - @procedures/exif@0.42.0
  - @procedures/geo@0.42.0
  - @procedures/http@0.42.0
  - @procedures/ics@0.42.0
  - @procedures/mail@0.42.0
  - @procedures/weather@0.42.0

## 0.41.1

### Patch Changes

- Updated dependencies [69cee92]
  - @procedures/client@0.41.1
  - @procedures/exif@0.41.1
  - @procedures/geo@0.41.1
  - @procedures/http@0.41.1
  - @procedures/ics@0.41.1
  - @procedures/mail@0.41.1
  - @procedures/weather@0.41.1

## 0.41.0

### Patch Changes

- Updated dependencies [37deb07]
- Updated dependencies [37deb07]
- Updated dependencies [fc52431]
  - @procedures/client@0.41.0
  - @procedures/weather@0.41.0
  - @procedures/exif@0.41.0
  - @procedures/geo@0.41.0
  - @procedures/http@0.41.0
  - @procedures/ics@0.41.0
  - @procedures/mail@0.41.0

## 0.40.0

### Patch Changes

- @procedures/client@0.40.0
  - @procedures/exif@0.40.0
  - @procedures/geo@0.40.0
  - @procedures/http@0.40.0
  - @procedures/ics@0.40.0
  - @procedures/mail@0.40.0
  - @procedures/weather@0.40.0

## 0.39.0

### Patch Changes

- Updated dependencies [55d1e4d]
  - @procedures/client@0.39.0
  - @procedures/exif@0.39.0
  - @procedures/geo@0.39.0
  - @procedures/http@0.39.0
  - @procedures/ics@0.39.0
  - @procedures/mail@0.39.0
  - @procedures/weather@0.39.0

## 0.38.0

### Patch Changes

- Updated dependencies [c6fba49]
  - @procedures/client@0.38.0
  - @procedures/exif@0.38.0
  - @procedures/geo@0.38.0
  - @procedures/http@0.38.0
  - @procedures/ics@0.38.0
  - @procedures/mail@0.38.0
  - @procedures/weather@0.38.0

## 0.37.0

### Patch Changes

- @procedures/client@0.37.0
  - @procedures/exif@0.37.0
  - @procedures/geo@0.37.0
  - @procedures/http@0.37.0
  - @procedures/ics@0.37.0
  - @procedures/mail@0.37.0
  - @procedures/weather@0.37.0

## 0.36.0

### Patch Changes

- Updated dependencies [f1fae86]
  - @procedures/client@0.36.0
  - @procedures/exif@0.36.0
  - @procedures/geo@0.36.0
  - @procedures/http@0.36.0
  - @procedures/ics@0.36.0
  - @procedures/mail@0.36.0
  - @procedures/weather@0.36.0

## 0.35.1

### Patch Changes

- cc80f74: PATCH: internal, no change to the public API. The procedure boilerplate of tracker item O65, after O58.
  
  - The `src/module.ts` of 37 packages gives its module and its register function with `definePackage()`. Each export keeps its name, its type and its behavior. The root and `./module` register nothing. `./register` registers in the global registry, as before.
  - The output schemas of `ics.parse`, `ics.fetch`, `json.query`, `json.patch`, `json.merge` and `yaml.parse` have the type of the declared output (`z.ZodType<T>`). The validation and the JSON Schema stay the same.
  - The `described()` helper of `@procedures/mongo` uses `typed<T>()` instead of the deprecated `zodAdapter()`. Its schemas validate and describe the input as before.
- Updated dependencies [9f0405d]
- Updated dependencies [f5c2407]
- Updated dependencies [cc80f74]
  - @procedures/client@0.35.1
  - @procedures/exif@0.35.1
  - @procedures/geo@0.35.1
  - @procedures/ics@0.35.1
  - @procedures/mail@0.35.1
  - @procedures/weather@0.35.1
  - @procedures/http@0.35.1

## 0.35.0

### Patch Changes

- @procedures/client@0.35.0
  - @procedures/exif@0.35.0
  - @procedures/geo@0.35.0
  - @procedures/http@0.35.0
  - @procedures/ics@0.35.0
  - @procedures/mail@0.35.0
  - @procedures/weather@0.35.0

## 0.34.0

### Patch Changes

- Updated dependencies [d4376c2]
- Updated dependencies [fa1a61a]
  - @procedures/client@0.34.0
  - @procedures/exif@0.34.0
  - @procedures/geo@0.34.0
  - @procedures/http@0.34.0
  - @procedures/ics@0.34.0
  - @procedures/mail@0.34.0
  - @procedures/weather@0.34.0

## 0.33.0

### Patch Changes

- @procedures/client@0.33.0
  - @procedures/exif@0.33.0
  - @procedures/geo@0.33.0
  - @procedures/http@0.33.0
  - @procedures/ics@0.33.0
  - @procedures/mail@0.33.0
  - @procedures/weather@0.33.0

## 0.32.0

### Patch Changes

- Updated dependencies [61c667a]
  - @procedures/mail@0.32.0
  - @procedures/client@0.32.0
  - @procedures/exif@0.32.0
  - @procedures/geo@0.32.0
  - @procedures/http@0.32.0
  - @procedures/ics@0.32.0
  - @procedures/weather@0.32.0

## 0.31.0

### Patch Changes

- @procedures/client@0.31.0
  - @procedures/exif@0.31.0
  - @procedures/geo@0.31.0
  - @procedures/http@0.31.0
  - @procedures/ics@0.31.0
  - @procedures/mail@0.31.0
  - @procedures/weather@0.31.0

## 0.30.0

### Patch Changes

- @procedures/client@0.30.0
  - @procedures/exif@0.30.0
  - @procedures/geo@0.30.0
  - @procedures/http@0.30.0
  - @procedures/ics@0.30.0
  - @procedures/mail@0.30.0
  - @procedures/weather@0.30.0

## 0.29.0

### Minor Changes

- fa26063: The default modules refuse a loopback, private or link-local host through the host policy (audit pass 2, roadmap O55, findings 12 and 32).
  
  MINOR: a break. Before, `weather.forecast` and the `mcpHostModules` of `geo` and `ics` sent a request to such a host with the global `fetch`. Version 0.28 gave a `DeprecationWarning` for it. Now the request gets `FORBIDDEN` with the reason `host-not-allowed`, and the host gets no request.
  
  - `weather.forecast` of the default `weatherModule` refuses a `baseUrl` on a loopback, private or link-local address. The warning `PROCEDURES_WEATHER_PRIVATE_HOST` goes away.
  - The `mcpHostModules` of `@procedures/bundle-assistant` refuse such a `baseUrl` of `geo.geocode` and `geo.route`, and such a feed of `ics.fetch`. The warnings `PROCEDURES_GEO_PRIVATE_HOST` and `PROCEDURES_ICS_PRIVATE_HOST` go away. The dev-tools server uses these modules.
  - `createHostFetch()` of `@procedures/http` loses the deprecated option `warnOnRefusal`. A refused host always throws.
  - The default modules of `geo` and `ics` do not change. They keep the global `fetch`, because their roots run in a browser.
  
  Migration:
  
  - A host that sends `weather.forecast` to its own Open-Meteo server on such an address gives a `fetch` that allows it: `createRegistry(createWeatherModule({ fetch: createHostFetch({ allow: ["10.0.0.5:8080"] }) }))`.
  - A host with a private Nominatim, OSRM or calendar server gives `createGeoModule({ fetch: createHostFetch({ allow: [...] }) })` or `createIcsModule({ fetch: createHostFetch({ allow: [...] }) })` to `createRegistry()` before the bundle.
  - A host that gave `warnOnRefusal` to `createHostFetch()` removes it, and puts the host in `allow`.
  - The site: no change. It does not call `weather.forecast`, `geo.*` or `ics.fetch` through a registry of Node.
  - Two apps: no change. They do not use these procedures.
  - An app: no change. It calls the function `geocode()` of `@procedures/geo`, not the procedure, so the host policy does not apply.

### Patch Changes

- Updated dependencies [fa26063]
  - @procedures/http@0.29.0
  - @procedures/weather@0.29.0
  - @procedures/client@0.29.0
  - @procedures/exif@0.29.0
  - @procedures/geo@0.29.0
  - @procedures/ics@0.29.0
  - @procedures/mail@0.29.0

## 0.28.1

### Patch Changes

- 21dc858: Fixes for the security findings of the second code audit (roadmap O55).
  
  PATCH: bug fixes and additive options. Each fix refuses only an input that the documentation does not give. A caller that uses the documented behavior sees no change. A request to a loopback, private or link-local host still works, with a deprecation notice. Version 0.29.0 refuses it.
  
  - `procedure.delete` and `procedure.define` of `@procedures/client` obey the expose rule of the host, as `procedure.get` does (R17). `procedure.delete` does not find a hidden procedure, and `procedure.define` refuses to replace one with `NOT_EXPOSED`. A new procedure at a free path stays possible, as before. Before, a caller could remove or replace a hidden procedure that the host defined.
  - The task store of `@procedures/mcp-server` keeps a task without a session (stdio, an SDK transport) apart from the HTTP sessions, both ways. Before, each HTTP session could list, read and cancel such a task.
  - `restic.run` of `@procedures/restic` refuses each input that lets the caller choose a program for restic to start: `--from-password-command`, `--password-command2`, an extended option that sets `sftp.command`, `sftp.args`, `rclone.program` or `rclone.args` (each spelling), an sftp or rclone repository whose host or remote starts with `-`, and a positional argument that starts with `-` after a last flag without a value. Before, only `--password-command` was refused.
  - `@procedures/http` exports `createHostFetch(options)`: a `fetch` for GET requests through the host policy, with the options of `createHttpModule()`. It also exports `httpSettings(options)`. The deprecated option `warnOnRefusal` keeps a refused host working: the process gets one `DeprecationWarning`, and the request goes through the global `fetch`.
  - `weather.forecast` of `@procedures/weather` sends its request through `createHostFetch()` with `warnOnRefusal`. A `baseUrl` on a loopback, private or link-local address still works, with the warning `PROCEDURES_WEATHER_PRIVATE_HOST`. `createWeatherModule({ fetch })` gives another `fetch`, for a server of the host on such an address.
  - `@procedures/geo` and `@procedures/ics` add `createGeoModule({ fetch })` and `createIcsModule({ fetch })`. Their default stays the global `fetch`, because their roots run in a browser. A refusal of the host policy keeps its code and its reason. The refusal of `ics.fetch` does not name the feed address.
  - `@procedures/bundle-assistant` exports `mcpHostModules`: the modules of `geo` and `ics` with `createHostFetch()` and `warnOnRefusal`. A refused host gets the warning `PROCEDURES_GEO_PRIVATE_HOST` or `PROCEDURES_ICS_PRIVATE_HOST`. The bundle keeps the default modules, so `mark` and the site load it next to `geo` and `ics` as before.
  - The dev-tools server of `@procedures/mcp-dev-tools` gives the `mcpHostModules` of each bundle to `createRegistry()` before the bundles. In one call, the first module of a name counts. Thus `geo.geocode`, `geo.route`, `weather.forecast` and `ics.fetch` of the dev-tools server go through the default host policy.
  
  A host that sends `weather.forecast`, or the bundle's `geo` tools, to a server on a private address can remove the warning now. It gives a `fetch` that allows the server: `createWeatherModule({ fetch: createHostFetch({ allow: ["10.0.0.5:8080"] }) })`. This `fetch` refuses each other private host now, as 0.29.0 does by default.
- Updated dependencies [345c740]
- Updated dependencies [345c740]
- Updated dependencies [345c740]
- Updated dependencies [497e32f]
- Updated dependencies [984c13b]
- Updated dependencies [21dc858]
  - @procedures/client@0.28.1
  - @procedures/ics@0.28.1
  - @procedures/mail@0.28.1
  - @procedures/http@0.28.1
  - @procedures/weather@0.28.1
  - @procedures/geo@0.28.1
  - @procedures/exif@0.28.1

## 0.28.0

### Patch Changes

- Updated dependencies [06694d7]
  - @procedures/client@0.28.0
  - @procedures/exif@0.28.0
  - @procedures/geo@0.28.0
  - @procedures/ics@0.28.0
  - @procedures/mail@0.28.0
  - @procedures/weather@0.28.0

## 0.27.8

### Patch Changes

- Updated dependencies [1834a5e]
  - @procedures/ics@0.27.8
  - @procedures/client@0.27.8
  - @procedures/exif@0.27.8
  - @procedures/geo@0.27.8
  - @procedures/mail@0.27.8
  - @procedures/weather@0.27.8

## 0.27.7

### Patch Changes

- @procedures/client@0.27.7
  - @procedures/exif@0.27.7
  - @procedures/geo@0.27.7
  - @procedures/ics@0.27.7
  - @procedures/mail@0.27.7
  - @procedures/weather@0.27.7

## 0.27.6

### Patch Changes

- Updated dependencies [d322bef]
  - @procedures/client@0.27.6
  - @procedures/exif@0.27.6
  - @procedures/geo@0.27.6
  - @procedures/ics@0.27.6
  - @procedures/mail@0.27.6
  - @procedures/weather@0.27.6

## 0.27.5

### Patch Changes

- @procedures/exif@0.27.5
  - @procedures/client@0.27.5
  - @procedures/geo@0.27.5
  - @procedures/ics@0.27.5
  - @procedures/mail@0.27.5
  - @procedures/weather@0.27.5

## 0.27.4

### Patch Changes

- Updated dependencies [8970a1e]
  - @procedures/client@0.27.4
  - @procedures/exif@0.27.4
  - @procedures/geo@0.27.4
  - @procedures/ics@0.27.4
  - @procedures/mail@0.27.4
  - @procedures/weather@0.27.4

## 0.27.3

### Patch Changes

- @procedures/exif@0.27.3
  - @procedures/client@0.27.3
  - @procedures/geo@0.27.3
  - @procedures/ics@0.27.3
  - @procedures/mail@0.27.3
  - @procedures/weather@0.27.3

## 0.27.2

### Patch Changes

- Updated dependencies [7bc4c6d]
  - @procedures/client@0.27.2
  - @procedures/exif@0.27.2
  - @procedures/geo@0.27.2
  - @procedures/ics@0.27.2
  - @procedures/mail@0.27.2
  - @procedures/weather@0.27.2

## 0.27.1

### Patch Changes

- Updated dependencies [146d38e]
  - @procedures/client@0.27.1
  - @procedures/exif@0.27.1
  - @procedures/geo@0.27.1
  - @procedures/ics@0.27.1
  - @procedures/mail@0.27.1
  - @procedures/weather@0.27.1

## 0.27.0

### Patch Changes

- Updated dependencies [7eac8b5]
  - @procedures/client@0.27.0
  - @procedures/exif@0.27.0
  - @procedures/geo@0.27.0
  - @procedures/ics@0.27.0
  - @procedures/mail@0.27.0
  - @procedures/weather@0.27.0

## 0.26.2

### Patch Changes

- @procedures/client@0.26.2
  - @procedures/exif@0.26.2
  - @procedures/geo@0.26.2
  - @procedures/ics@0.26.2
  - @procedures/mail@0.26.2
  - @procedures/weather@0.26.2

## 0.26.1

### Patch Changes

- @procedures/client@0.26.1
  - @procedures/exif@0.26.1
  - @procedures/geo@0.26.1
  - @procedures/ics@0.26.1
  - @procedures/mail@0.26.1
  - @procedures/weather@0.26.1

## 0.26.0

### Patch Changes

- Updated dependencies [a16af64]
  - @procedures/client@0.26.0
  - @procedures/exif@0.26.0
  - @procedures/geo@0.26.0
  - @procedures/ics@0.26.0
  - @procedures/mail@0.26.0
  - @procedures/weather@0.26.0

## 0.25.0

### Patch Changes

- Updated dependencies [75bff3b]
- Updated dependencies [16562ee]
  - @procedures/client@0.25.0
  - @procedures/exif@0.25.0
  - @procedures/geo@0.25.0
  - @procedures/ics@0.25.0
  - @procedures/mail@0.25.0
  - @procedures/weather@0.25.0

## 0.24.1

### Patch Changes

- Updated dependencies [2735505]
  - @procedures/client@0.24.1
  - @procedures/exif@0.24.1
  - @procedures/geo@0.24.1
  - @procedures/ics@0.24.1
  - @procedures/mail@0.24.1
  - @procedures/weather@0.24.1

## 0.24.0

### Patch Changes

- @procedures/client@0.24.0
  - @procedures/exif@0.24.0
  - @procedures/geo@0.24.0
  - @procedures/ics@0.24.0
  - @procedures/mail@0.24.0
  - @procedures/weather@0.24.0

## 0.23.0

### Patch Changes

- Updated dependencies [f20beb1]
- Updated dependencies [71091a5]
  - @procedures/client@0.23.0
  - @procedures/exif@0.23.0
  - @procedures/geo@0.23.0
  - @procedures/ics@0.23.0
  - @procedures/mail@0.23.0
  - @procedures/weather@0.23.0

## 0.22.1

### Patch Changes

- Updated dependencies [c931188]
  - @procedures/client@0.22.1
  - @procedures/exif@0.22.1
  - @procedures/geo@0.22.1
  - @procedures/ics@0.22.1
  - @procedures/mail@0.22.1
  - @procedures/weather@0.22.1

## 0.22.0

### Patch Changes

- @procedures/client@0.22.0
  - @procedures/exif@0.22.0
  - @procedures/geo@0.22.0
  - @procedures/ics@0.22.0
  - @procedures/mail@0.22.0
  - @procedures/weather@0.22.0

## 0.21.0

### Patch Changes

- @procedures/client@0.21.0
  - @procedures/exif@0.21.0
  - @procedures/geo@0.21.0
  - @procedures/ics@0.21.0
  - @procedures/mail@0.21.0
  - @procedures/weather@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [5f49860]
  - @procedures/client@0.20.0
  - @procedures/exif@0.20.0
  - @procedures/geo@0.20.0
  - @procedures/ics@0.20.0
  - @procedures/mail@0.20.0
  - @procedures/weather@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [5cb934d]
  - @procedures/client@0.19.0
  - @procedures/exif@0.19.0
  - @procedures/geo@0.19.0
  - @procedures/ics@0.19.0
  - @procedures/mail@0.19.0
  - @procedures/weather@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies [d69c8cb]
- Updated dependencies [0379278]
  - @procedures/client@0.18.1
  - @procedures/exif@0.18.1
  - @procedures/geo@0.18.1
  - @procedures/ics@0.18.1
  - @procedures/mail@0.18.1
  - @procedures/weather@0.18.1

## 0.18.0

### Patch Changes

- Updated dependencies [5e68b6a]
  - @procedures/client@0.18.0
  - @procedures/exif@0.18.0
  - @procedures/geo@0.18.0
  - @procedures/ics@0.18.0
  - @procedures/mail@0.18.0
  - @procedures/weather@0.18.0

## 0.17.4

### Patch Changes

- @procedures/client@0.17.4
  - @procedures/exif@0.17.4
  - @procedures/geo@0.17.4
  - @procedures/ics@0.17.4
  - @procedures/mail@0.17.4
  - @procedures/weather@0.17.4

## 0.17.3

### Patch Changes

- @procedures/client@0.17.3
  - @procedures/exif@0.17.3
  - @procedures/geo@0.17.3
  - @procedures/ics@0.17.3
  - @procedures/mail@0.17.3
  - @procedures/weather@0.17.3

## 0.17.2

### Patch Changes

- Updated dependencies [8b7e20c]
  - @procedures/client@0.17.2
  - @procedures/exif@0.17.2
  - @procedures/geo@0.17.2
  - @procedures/ics@0.17.2
  - @procedures/mail@0.17.2
  - @procedures/weather@0.17.2

## 0.17.1

### Patch Changes

- Updated dependencies [1ceb990]
  - @procedures/client@0.17.1
  - @procedures/exif@0.17.1
  - @procedures/geo@0.17.1
  - @procedures/ics@0.17.1
  - @procedures/mail@0.17.1
  - @procedures/weather@0.17.1

## 0.17.0

### Patch Changes

- @procedures/client@0.17.0
  - @procedures/exif@0.17.0
  - @procedures/geo@0.17.0
  - @procedures/ics@0.17.0
  - @procedures/mail@0.17.0
  - @procedures/weather@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies [deada4b]
  - @procedures/client@0.16.0
  - @procedures/exif@0.16.0
  - @procedures/geo@0.16.0
  - @procedures/ics@0.16.0
  - @procedures/mail@0.16.0
  - @procedures/weather@0.16.0

## 0.15.1

### Patch Changes

- Updated dependencies [c78da2d]
- Updated dependencies [d99b2d5]
- Updated dependencies [534e4ea]
- Updated dependencies [44fdd60]
  - @procedures/client@0.15.1
  - @procedures/exif@0.15.1
  - @procedures/geo@0.15.1
  - @procedures/ics@0.15.1
  - @procedures/mail@0.15.1
  - @procedures/weather@0.15.1

## 0.15.0

### Patch Changes

- Updated dependencies [c7198ca]
  - @procedures/client@0.15.0
  - @procedures/exif@0.15.0
  - @procedures/geo@0.15.0
  - @procedures/ics@0.15.0
  - @procedures/mail@0.15.0
  - @procedures/weather@0.15.0

## 0.14.1

### Patch Changes

- Updated dependencies [85999c1]
- Updated dependencies [fc968f6]
- Updated dependencies [dc7a462]
- Updated dependencies [e091108]
- Updated dependencies [073e4c3]
- Updated dependencies [6969637]
  - @procedures/client@0.14.1
  - @procedures/geo@0.14.1
  - @procedures/ics@0.14.1
  - @procedures/exif@0.14.1
  - @procedures/mail@0.14.1
  - @procedures/weather@0.14.1

## 0.14.0

### Patch Changes

- Updated dependencies [217a90f]
  - @procedures/client@0.14.0
  - @procedures/exif@0.14.0
  - @procedures/geo@0.14.0
  - @procedures/ics@0.14.0
  - @procedures/mail@0.14.0
  - @procedures/weather@0.14.0

## 0.13.2

### Patch Changes

- Updated dependencies [3a235b9]
  - @procedures/client@0.13.2
  - @procedures/exif@0.13.2
  - @procedures/geo@0.13.2
  - @procedures/ics@0.13.2
  - @procedures/mail@0.13.2
  - @procedures/weather@0.13.2

## 0.13.1

### Patch Changes

- @procedures/client@0.13.1
  - @procedures/exif@0.13.1
  - @procedures/geo@0.13.1
  - @procedures/ics@0.13.1
  - @procedures/mail@0.13.1
  - @procedures/weather@0.13.1

## 0.13.0

### Patch Changes

- Updated dependencies [e2fe006]
  - @procedures/client@0.13.0
  - @procedures/exif@0.13.0
  - @procedures/geo@0.13.0
  - @procedures/ics@0.13.0
  - @procedures/mail@0.13.0
  - @procedures/weather@0.13.0

## 0.12.2

### Patch Changes

- @procedures/client@0.12.2
  - @procedures/exif@0.12.2
  - @procedures/geo@0.12.2
  - @procedures/ics@0.12.2
  - @procedures/mail@0.12.2
  - @procedures/weather@0.12.2

## 0.12.1

### Patch Changes

- Updated dependencies [b89e3fe]
  - @procedures/client@0.12.1
  - @procedures/exif@0.12.1
  - @procedures/geo@0.12.1
  - @procedures/ics@0.12.1
  - @procedures/mail@0.12.1
  - @procedures/weather@0.12.1

## 0.12.0

### Patch Changes

- @procedures/client@0.12.0
  - @procedures/exif@0.12.0
  - @procedures/geo@0.12.0
  - @procedures/ics@0.12.0
  - @procedures/mail@0.12.0
  - @procedures/weather@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [37c96a3]
  - @procedures/client@0.11.0
  - @procedures/exif@0.11.0
  - @procedures/geo@0.11.0
  - @procedures/ics@0.11.0
  - @procedures/mail@0.11.0
  - @procedures/weather@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [254ee7b]
  - @procedures/client@0.10.0
  - @procedures/exif@0.10.0
  - @procedures/geo@0.10.0
  - @procedures/ics@0.10.0
  - @procedures/mail@0.10.0
  - @procedures/weather@0.10.0

## 0.9.2

### Patch Changes

- @procedures/client@0.9.2
  - @procedures/exif@0.9.2
  - @procedures/geo@0.9.2
  - @procedures/ics@0.9.2
  - @procedures/mail@0.9.2
  - @procedures/weather@0.9.2

## 0.9.1

### Patch Changes

- Updated dependencies [61d60c6]
- Updated dependencies [79f750a]
- Updated dependencies [d0c9856]
- Updated dependencies [b5db4d8]
- Updated dependencies [b5db4d8]
  - @procedures/client@0.9.1
  - @procedures/exif@0.9.1
  - @procedures/geo@0.9.1
  - @procedures/ics@0.9.1
  - @procedures/mail@0.9.1
  - @procedures/weather@0.9.1

## 0.9.0

### Patch Changes

- Updated dependencies [8bb469c]
- Updated dependencies [dc03903]
- Updated dependencies [dca28c1]
  - @procedures/client@0.9.0
  - @procedures/exif@0.9.0
  - @procedures/geo@0.9.0
  - @procedures/ics@0.9.0
  - @procedures/mail@0.9.0
  - @procedures/weather@0.9.0

## 0.8.1

### Patch Changes

- Updated dependencies [2d3f235]
- Updated dependencies [1aa9ef7]
- Updated dependencies [f0bef70]
- Updated dependencies [2523b1b]
- Updated dependencies [c559b00]
  - @procedures/client@0.8.1
  - @procedures/ics@0.8.1
  - @procedures/exif@0.8.1
  - @procedures/geo@0.8.1
  - @procedures/mail@0.8.1
  - @procedures/weather@0.8.1

## 0.8.0

### Patch Changes

- Updated dependencies [4b09a03]
- Updated dependencies [4b09a03]
- Updated dependencies [aa6e3aa]
- Updated dependencies [698e24d]
- Updated dependencies [6cbc15a]
- Updated dependencies [4b09a03]
- Updated dependencies [600c497]
- Updated dependencies [7c2e7f7]
- Updated dependencies [90ea741]
- Updated dependencies [c4cfa34]
- Updated dependencies [d25805a]
- Updated dependencies [715ce03]
  - @procedures/client@0.8.0
  - @procedures/ics@0.8.0
  - @procedures/weather@0.8.0
  - @procedures/geo@0.8.0
  - @procedures/exif@0.8.0
  - @procedures/mail@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [01dce14]
- Updated dependencies [841d083]
- Updated dependencies [01dce14]
- Updated dependencies [389b054]
  - @procedures/geo@0.7.0
  - @procedures/client@0.7.0
  - @procedures/ics@0.7.0
  - @procedures/exif@0.7.0
  - @procedures/mail@0.7.0
  - @procedures/weather@0.7.0

## 0.6.0

### Patch Changes

- Updated dependencies [901c238]
  - @procedures/ics@0.6.0
  - @procedures/client@0.6.0
  - @procedures/exif@0.6.0
  - @procedures/geo@0.6.0
  - @procedures/mail@0.6.0
  - @procedures/weather@0.6.0

## 0.5.0

### Patch Changes

- Updated dependencies [0f75644]
- Updated dependencies [09e5566]
- Updated dependencies [ab77f75]
- Updated dependencies [a47bee6]
- Updated dependencies [bc74091]
  - @procedures/client@0.5.0
  - @procedures/exif@0.5.0
  - @procedures/geo@0.5.0
  - @procedures/ics@0.5.0
  - @procedures/mail@0.5.0
  - @procedures/weather@0.5.0

## 0.4.0

### Minor Changes

- 0f1d06e: Three new tools: `ics.write`, `geo.distance` and `geo.geohash`. They are pure, so they change nothing and read no network. The test of the bundle pins the new list of tools.

### Patch Changes

- Updated dependencies [d919678]
- Updated dependencies [057d69a]
- Updated dependencies [b2a1a1e]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [afd6a19]
- Updated dependencies [057d69a]
- Updated dependencies [0f1d06e]
- Updated dependencies [0f1d06e]
- Updated dependencies [4e751da]
  - @procedures/client@0.4.0
  - @procedures/geo@0.4.0
  - @procedures/ics@0.4.0
  - @procedures/exif@0.4.0
  - @procedures/mail@0.4.0
  - @procedures/weather@0.4.0

## 0.3.0

### Minor Changes

- 4055a3d: The opt-in tools of the personal assistant (roadmap R48). `@procedures/bundle-assistant` gives an MCP host the procedures of `ics`, `mail`, `geo`, `weather` and `exif`. The tools are `ics.parse`, `ics.occurrences`, `mail.parse`, `geo.geocode`, `geo.route`, `weather.forecast` and `exif.read`. `ics.fetch` and `mail.headers` are not tools: the first one can carry data out in a URL, and the second one reads a private mailbox. A host opts in with `MCP_BUNDLES=@procedures/bundle-mcp,@procedures/bundle-assistant`.

### Patch Changes

- Updated dependencies [ddea529]
- Updated dependencies [b2a3e3a]
- Updated dependencies [a8c47f1]
- Updated dependencies [381ce3a]
- Updated dependencies [0c627f8]
- Updated dependencies [ae7f05f]
- Updated dependencies [7873940]
- Updated dependencies [a70d445]
- Updated dependencies [2a754ee]
- Updated dependencies [bc70357]
- Updated dependencies [07cc998]
- Updated dependencies [a6b01a9]
- Updated dependencies [c799cdd]
- Updated dependencies [e2a3f96]
- Updated dependencies [540f8d9]
- Updated dependencies [5e2ba76]
- Updated dependencies [5e2ba76]
- Updated dependencies [5e2ba76]
- Updated dependencies [5e2ba76]
- Updated dependencies [5e2ba76]
- Updated dependencies [b6daaec]
- Updated dependencies [5b9264e]
- Updated dependencies [956e88b]
- Updated dependencies [ff62281]
- Updated dependencies [d81d0ed]
- Updated dependencies [aa67cc7]
- Updated dependencies [061fa22]
- Updated dependencies [cfb9d69]
- Updated dependencies [43f7de5]
- Updated dependencies [b07bb50]
- Updated dependencies [4a3bfa1]
- Updated dependencies [bd0b626]
- Updated dependencies [a6be873]
- Updated dependencies [fb30718]
- Updated dependencies [c5528e4]
- Updated dependencies [fee5d9c]
- Updated dependencies [21f7743]
- Updated dependencies [31a0b46]
  - @procedures/client@0.3.0
  - @procedures/geo@0.3.0
  - @procedures/mail@0.3.0
  - @procedures/exif@0.3.0
  - @procedures/ics@0.3.0
  - @procedures/weather@0.3.0
