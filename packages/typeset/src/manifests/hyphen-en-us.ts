// The manifest of @mark1russell7/typeset 0.8.4, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/typeset",
  "version": "0.8.4",
  "entry": "./hyphen/en-us",
  "namespace": [
    "typeset",
    "hyphen",
    "enUs"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "hyphenate",
      "path": [
        "typeset",
        "hyphen",
        "enUs",
        "hyphenate"
      ],
      "description": "This function gives the hyphen places of a word. Give it to the hook `hyphenate` of `paragraphOf`.",
      "params": [
        "word"
      ],
      "input": {
        "type": "object",
        "properties": {
          "word": {
            "type": "string"
          }
        },
        "required": [
          "word"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "number"
        }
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
