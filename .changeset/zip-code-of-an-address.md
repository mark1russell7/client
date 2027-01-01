---
"@procedures/geo": patch
---

`geo.addressPoint` accepts a ZIP code. The check of the field `zip` refused each real ZIP code, because its regular expression had lost two backslashes.
