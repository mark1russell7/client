// The manifest of @mark1russell7/text 0.0.36, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.36",
  "entry": "./order",
  "namespace": [
    "text",
    "order"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "compareCodePoints",
      "path": [
        "text",
        "order",
        "compareCodePoints"
      ],
      "description": "This function compares two texts by their Unicode code points. It gives -1, 0 or 1. A surrogate pair is one code point above U+FFFF, and a lone surrogate is its own code point. The two orders are different only in one case. At the first code point that is different, one text has a code point above U+FFFF. The other text has a lone surrogate or a code unit from U+E000 to U+FFFF at that place.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "string"
          },
          "b": {
            "type": "string"
          }
        },
        "required": [
          "a",
          "b"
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
    },
    {
      "name": "compareCodeUnits",
      "path": [
        "text",
        "order",
        "compareCodeUnits"
      ],
      "description": "This function compares two texts by their UTF-16 code units. It gives -1, 0 or 1. The operator `<` and the default `Array.prototype.sort` use this order. Canonical JSON (RFC 8785) sorts the keys of an object in this order.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "string"
          },
          "b": {
            "type": "string"
          }
        },
        "required": [
          "a",
          "b"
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
    "values": 0,
    "types": 0
  }
};
