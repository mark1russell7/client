---
"@procedures/notify": patch
---

Add the procedure `notify.web-push.send`: one encrypted web push to one subscription, with the private key from an environment variable. The entry `/web-push` has `isAuthSecret` and `pushKeysOf`, the checks of a server that keeps subscriptions.
