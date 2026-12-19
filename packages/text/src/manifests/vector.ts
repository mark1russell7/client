// The manifest of @mark1russell7/text 0.0.36, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.36",
  "entry": "./vector",
  "namespace": [
    "text",
    "vector"
  ],
  "$defs": {},
  "procedures": [],
  "exempt": [
    {
      "name": "fuseRanks",
      "reason": "overlay",
      "detail": "The entry ./vector moves to a home of its own for vectors, and the wrap of that home covers the function."
    },
    {
      "name": "unitVector",
      "reason": "overlay",
      "detail": "The entry ./vector moves to a home of its own for vectors, and the wrap of that home covers the function."
    },
    {
      "name": "vectorIndex",
      "reason": "overlay",
      "detail": "The entry ./vector moves to a home of its own for vectors, and the wrap of that home covers the function."
    },
    {
      "name": "vectorIndexBytes",
      "reason": "overlay",
      "detail": "The entry ./vector moves to a home of its own for vectors, and the wrap of that home covers the function."
    },
    {
      "name": "vectorIndexOf",
      "reason": "overlay",
      "detail": "The entry ./vector moves to a home of its own for vectors, and the wrap of that home covers the function."
    },
    {
      "name": "vectorRank",
      "reason": "overlay",
      "detail": "The entry ./vector moves to a home of its own for vectors, and the wrap of that home covers the function."
    }
  ],
  "others": {
    "classes": [],
    "values": 1,
    "types": 3
  }
};
