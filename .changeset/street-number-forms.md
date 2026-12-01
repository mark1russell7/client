---
"@procedures/geo": patch
---

`parseStreetAddress` reads a house number with a hyphen, for example `79-01` (the form of Queens, New York). Before, such a line gave `undefined`. The new option `numberWords` reads a number word from `zero` to `twenty` as the house number: "One Main Plaza" gives `1`. The option is off by default, because a street name can start with a number word.
