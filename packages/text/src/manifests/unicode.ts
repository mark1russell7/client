// The manifest of @mark1russell7/text 0.0.49, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.49",
  "entry": "./unicode",
  "namespace": [
    "text",
    "unicode"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "utf8Size",
      "path": [
        "text",
        "unicode",
        "utf8Size"
      ],
      "description": "This function gives the count of the bytes of a text in UTF-8, with no encode. The count is equal to the length of the result of `TextEncoder`. A lone surrogate counts as 3 bytes, because an encoder writes U+FFFD in its place.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The text."
          }
        },
        "required": [
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "number"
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
    "values": 2,
    "types": 0
  }
};
