// The manifest of @mark1russell7/text 0.0.36, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.36",
  "entry": "./english-search",
  "namespace": [
    "text",
    "englishSearch"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "sStem",
      "path": [
        "text",
        "englishSearch",
        "sStem"
      ],
      "description": "This function cuts the plural ending of an English word, with the three rules of the S stemmer of Harman (1991). Only the first rule that agrees applies:",
      "params": [
        "word"
      ],
      "input": {
        "type": "object",
        "properties": {
          "word": {
            "type": "string",
            "description": "A word as a search key, in lower case."
          }
        },
        "required": [
          "word"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [],
  "others": {
    "classes": [],
    "values": 1,
    "types": 0
  }
};
