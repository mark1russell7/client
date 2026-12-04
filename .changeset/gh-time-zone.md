---
"@procedures/gh": patch
---

On Windows, each gh procedure gives `TZ=UTC` to gh when the host sets no `TZ`. Then gh starts no `tzutil`. The new functions `ghTimeZoneEnv` and `ghChildEnv` give the same environment to other programs that start gh.
