// The manifest of @mark1russell7/text 0.0.49, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.49",
  "entry": "./css",
  "namespace": [
    "text",
    "css"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "cssColor",
      "path": [
        "text",
        "css",
        "cssColor"
      ],
      "description": "This function checks that a text is safe as a color in a rule of CSS, also in the style element of HTML or SVG. It gives the text back with no change. The text can be each form of a color, for example `#1a2b3c`, `oklch(0.7 0.1 200)` or `var(--press)`.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "type": "string",
            "description": "The color from outside."
          }
        },
        "required": [
          "value"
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
    "types": 0
  }
};
