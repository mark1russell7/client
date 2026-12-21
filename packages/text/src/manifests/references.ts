// The manifest of @mark1russell7/text 0.0.36, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.36",
  "entry": "./references",
  "namespace": [
    "text",
    "references"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "decodeReferences",
      "path": [
        "text",
        "references",
        "decodeReferences"
      ],
      "description": "This function decodes the character references of a text, as the tokenizer of the HTML Living Standard does in the content of an element. Use it on the `text` of a scan of `scanHtml`.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The text of HTML content, with its character references."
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
    "types": 0
  }
};
