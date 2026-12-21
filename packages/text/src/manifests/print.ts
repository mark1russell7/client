// The manifest of @mark1russell7/text 0.0.36, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.36",
  "entry": "./print",
  "namespace": [
    "text",
    "print"
  ],
  "$defs": {},
  "procedures": [],
  "exempt": [
    {
      "name": "createPrinter",
      "reason": "input-not-json",
      "detail": "options.out: an object with the method write"
    }
  ],
  "others": {
    "classes": [],
    "values": 0,
    "types": 6
  }
};
