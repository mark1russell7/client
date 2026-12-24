// The manifest of @mark1russell7/text 0.0.49, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.49",
  "entry": "./plural",
  "namespace": [
    "text",
    "plural"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "pluralOf",
      "path": [
        "text",
        "plural",
        "pluralOf"
      ],
      "description": "This function gives the plural form of an English noun, for example `matches` for `match`, `queries` for `query` and `people` for `person`. Give the result to `countOf` as the plural noun. In a noun of two words or more, only the last word changes, for example `status checks`.",
      "params": [
        "noun"
      ],
      "input": {
        "type": "object",
        "properties": {
          "noun": {
            "type": "string",
            "description": "The singular noun. The function does not find that a noun is plural already."
          }
        },
        "required": [
          "noun"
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
