---
"@procedures/geo": patch
---

`imageSamplesExchange` has the new option `method`. The default is `GET`, as before. With `POST`, the points go in a form body, and the URL has no points.

- Some image servers refuse a URL of more than approximately 2,048 characters. With a POST, one request to such a server holds more points, so the caller sends fewer requests to the host.
- The POST only reads. Give `readOnlyPost: true` to `geoSend`.

The version is a PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The new option is optional, and no export changes.
