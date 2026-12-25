---
"@procedures/browser": patch
---

Add `watchNetwork`: the wait for a quiet network that does not count the streams of a page. The option `isStream` of `takeShots` uses it, so a page with an open stream does not take its whole time limit.
