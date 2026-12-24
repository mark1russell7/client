// The manifest of @mark1russell7/text 0.0.49, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.49",
  "entry": "./join",
  "namespace": [
    "text",
    "join"
  ],
  "$defs": {
    "JoinPart": {
      "anyOf": [
        {
          "const": false
        },
        {
          "type": "null"
        },
        {
          "type": "string"
        }
      ]
    }
  },
  "procedures": [
    {
      "name": "joinPresent",
      "path": [
        "text",
        "join",
        "joinPresent"
      ],
      "description": "This function joins the parts that are present, in their order, with the separator between them. Use it for a line of facts where some facts are absent, for example \"3 files · 2 h ago\".",
      "params": [
        "parts",
        "separator"
      ],
      "input": {
        "type": "object",
        "properties": {
          "parts": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/JoinPart"
            },
            "x-procedures-codec": "iterable",
            "description": "The parts, and the values that give no part."
          },
          "separator": {
            "type": "string",
            "description": "The text between two parts. It can be the empty text."
          }
        },
        "required": [
          "parts",
          "separator"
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
