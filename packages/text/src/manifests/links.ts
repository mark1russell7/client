// The manifest of @mark1russell7/text 0.0.36, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.36",
  "entry": "./links",
  "namespace": [
    "text",
    "links"
  ],
  "$defs": {
    "TextLink": {
      "type": "object",
      "properties": {
        "url": {
          "type": "string",
          "description": "The URL: the text from `start` to `end`."
        },
        "start": {
          "type": "number",
          "description": "The index of the first character of the link in the text."
        },
        "end": {
          "type": "number",
          "description": "The index after the last character of the link in the text."
        }
      },
      "required": [
        "url",
        "start",
        "end"
      ]
    }
  },
  "procedures": [
    {
      "name": "textLinks",
      "path": [
        "text",
        "links",
        "textLinks"
      ],
      "description": "This function finds the web links of a plain text: each URL that starts with `http://` or `https://`.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The plain text."
          }
        },
        "required": [
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/TextLink"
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
