// The manifest of @mark1russell7/text 0.0.36, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.36",
  "entry": "./lines",
  "namespace": [
    "text",
    "lines"
  ],
  "$defs": {},
  "procedures": [],
  "exempt": [
    {
      "name": "textLines",
      "reason": "input-not-json",
      "detail": "chunks: AsyncIterable"
    }
  ],
  "others": {
    "classes": [],
    "values": 1,
    "types": 1
  }
};
