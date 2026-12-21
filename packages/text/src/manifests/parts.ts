// The manifest of @mark1russell7/text 0.0.36, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.36",
  "entry": "./parts",
  "namespace": [
    "text",
    "parts"
  ],
  "$defs": {
    "TextPart": {
      "type": "object",
      "properties": {
        "text": {
          "type": "string"
        },
        "hit": {
          "type": "boolean"
        }
      },
      "required": [
        "text",
        "hit"
      ]
    }
  },
  "procedures": [
    {
      "name": "partsAt",
      "path": [
        "text",
        "parts",
        "partsAt"
      ],
      "description": "This function divides a text into parts at ranges of UTF-16 code units, `[start, end)`. Each range gives a part with `hit`, and the text between the ranges gives parts with no `hit`. The function sorts the ranges, joins the ranges that overlap, and clamps each range to the text. Two ranges that touch stay two parts. An empty range gives no part.",
      "params": [
        "text",
        "ranges"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The text."
          },
          "ranges": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "description": "The ranges, as `[start, end)` in code units, in any order."
          }
        },
        "required": [
          "text",
          "ranges"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/TextPart"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "partsOf",
      "path": [
        "text",
        "parts",
        "partsOf"
      ],
      "description": "This function divides a text into parts at each copy of `find`, from the start, with no overlap. Each copy gives a part with `hit`. An empty `find` gives one part with no `hit`. The comparison is exact: the case and the normalization of the letters are significant.",
      "params": [
        "text",
        "find"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The text."
          },
          "find": {
            "type": "string",
            "description": "The text to find."
          }
        },
        "required": [
          "text",
          "find"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/TextPart"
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
    "values": 0,
    "types": 1
  }
};
