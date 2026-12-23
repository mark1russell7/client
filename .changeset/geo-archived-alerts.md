---
"@procedures/geo": patch
"@procedures/bundle-assistant": patch
---

`geo.archivedAlerts` gives the archived public alerts of FEMA IPAWS whose area has a point, newest first, from the OpenFEMA dataset `IpawsArchivedAlerts`. The archive gets a message 24 hours after its sent time. The procedure is also a tool of the assistant bundle.

The request and the check of the answer are data: the document `IPAWS_ARCHIVE_OPERATION`.

PATCH: before 1.0.0, a backward-compatible feature raises PATCH.
