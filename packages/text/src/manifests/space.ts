// The manifest of @mark1russell7/text 0.0.36, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.36",
  "entry": "./space",
  "namespace": [
    "text",
    "space"
  ],
  "$defs": {
    "FoldSpaceOptions": {
      "type": "object",
      "properties": {
        "controls": {
          "type": "boolean",
          "description": "When it is true, each control character is white space too: the C0 controls (NUL to U+001F), DEL and the C1 controls (U+0080 to U+009F). Then a text that quotes a damaged file (NUL bytes) or a terminal (escape codes) stays on one line. The default is false."
        }
      }
    }
  },
  "procedures": [
    {
      "name": "foldSpace",
      "path": [
        "text",
        "space",
        "foldSpace"
      ],
      "description": "This function folds the white space of a text, for a title, a tag, a key or a one-line preview.",
      "params": [
        "text",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The text."
          },
          "options": {
            "$ref": "#/$defs/FoldSpaceOptions",
            "description": "The option `controls`."
          }
        },
        "required": [
          "text"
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
    "values": 0,
    "types": 1
  }
};
