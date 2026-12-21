// The manifest of @mark1russell7/text 0.0.36, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.36",
  "entry": "./class-names",
  "namespace": [
    "text",
    "classNames"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "classNames",
      "path": [
        "text",
        "classNames",
        "classNames"
      ],
      "description": "This function joins the class names of an element with one space, in their order. Use it for the `class` attribute of HTML or the `className` of React.",
      "params": [],
      "rest": "parts",
      "input": {
        "type": "object",
        "properties": {
          "parts": {
            "type": "array",
            "items": {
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
            },
            "description": "The class names, and the values that give no class."
          }
        },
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
