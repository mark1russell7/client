// The manifest of @mark1russell7/text 0.0.36, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.36",
  "entry": "./plain-text",
  "namespace": [
    "text",
    "plainText"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "plainText",
      "path": [
        "text",
        "plainText",
        "plainText"
      ],
      "description": "This function gives the plain text of a part of HTML, for a summary or a pattern. It is `scanHtml`, then `decodeReferences`.",
      "params": [
        "html"
      ],
      "input": {
        "type": "object",
        "properties": {
          "html": {
            "type": "string",
            "description": "The HTML, or `undefined` for a field that is not there."
          }
        },
        "required": [
          "html"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string"
          },
          {
            "type": "null"
          }
        ]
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
