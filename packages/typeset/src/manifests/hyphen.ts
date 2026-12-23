// The manifest of @mark1russell7/typeset 0.8.2, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/typeset",
  "version": "0.8.2",
  "entry": "./hyphen",
  "namespace": [
    "typeset",
    "hyphen"
  ],
  "$defs": {
    "PatternSet": {
      "type": "object",
      "properties": {
        "patterns": {
          "type": "string",
          "description": "The patterns of Liang, with a space between them. A dot marks the start or the end of a word."
        },
        "exceptions": {
          "type": "string",
          "description": "The words with known hyphen places, with a hyphen at each place and a space between the words."
        },
        "left": {
          "type": "number",
          "description": "The least count of characters before a hyphen."
        },
        "right": {
          "type": "number",
          "description": "The least count of characters after a hyphen."
        }
      },
      "required": [
        "patterns",
        "exceptions",
        "left",
        "right"
      ]
    }
  },
  "procedures": [
    {
      "name": "hyphenator",
      "path": [
        "typeset",
        "hyphen",
        "hyphenator"
      ],
      "description": "This function gives the function for the `hyphenate` hook of `paragraphOf`. The function finds each run of letters of a word, and it gives the hyphen places of each run. The table of the patterns comes at the first use, so an import costs no time. The procedure calls the function that it gives with the inputs word, and gives the result.",
      "params": [
        "set"
      ],
      "secondCall": [
        "word"
      ],
      "input": {
        "type": "object",
        "properties": {
          "set": {
            "$ref": "#/$defs/PatternSet"
          },
          "word": {
            "type": "string"
          }
        },
        "required": [
          "set",
          "word"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "number"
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
    "types": 2
  }
};
