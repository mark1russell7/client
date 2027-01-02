---
"@procedures/geo": patch
---

A street address finds its own street and its own house.

- `locateAddress` reads a house number of Queens, for example `79-40`, as a block and a house. Before, all numbers of a block had one value, so the point was the middle of the block. On a street with such numbers, a plain number gives the reason `no-number`. Ranges such as `5-7` and `121-23` stay ranges.
- `STREET_WORDS` has the street types and the directions of Publication 28 of the United States Postal Service, and the ordinal numbers to 20. Thus "NE 5th Ave" finds "Northeast 5th Avenue".
- `normalizeStreet` keeps a letter that is the name of a street. Thus "E Street" and "East Street" have two forms, and an address on one of them gives no match on the other one.

PATCH: repairs, with no change of a type or an export. The forms that `normalizeStreet` gives are new for some names: make a stored form again.
