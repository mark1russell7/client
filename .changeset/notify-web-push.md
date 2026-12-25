---
"@procedures/notify": patch
---

Web push to a browser, in two new entries.

- `@procedures/notify/web-push`: `sendWebPush` encrypts, signs and sends one message through a fetch of the caller. `newPushKeys` makes the VAPID keys.
- `@procedures/notify/web-push-page`: `createPagePush` starts and stops the notifications of a browser, and `pagePushSupport` tells if the browser has web push.
