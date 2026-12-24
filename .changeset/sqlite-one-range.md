---
"@procedures/datastore": patch
"@procedures/eventlog": patch
"@procedures/copilot": patch
"@procedures/ios-backup": patch
---

The four packages take `@mark1russell7/sqlite` 0.10.8 or later in 0.10. `@procedures/datastore` and `@mark1russell7/service` asked for two ranges with no common version, so npm refused an install of both.
