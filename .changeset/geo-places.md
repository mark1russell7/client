---
"@procedures/geo": patch
---

Add `geo.places`: the places of a kind or a brand within a radius of a point, nearest first, from OpenStreetMap through the Overpass API. Each place has its name, brand, kind, point, distance, address, opening hours text, phone, website and tags. The pure functions `placesBox` and `osmPlaces` build the box of the search and read the answer.
