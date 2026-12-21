// The manifest of @mark1russell7/text 0.0.36, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.36",
  "entry": "./typo",
  "namespace": [
    "text",
    "typo"
  ],
  "$defs": {
    "TypoOptions": {
      "type": "object",
      "properties": {
        "one": {
          "type": "number",
          "description": "The least count of code points of a word that agrees with one edit. It is an integer of 1 or more. The default is 4."
        },
        "two": {
          "type": "number",
          "description": "The least count of code points of a word that agrees with two edits. It is an integer of 1 or more. The default is 8."
        }
      }
    }
  },
  "procedures": [
    {
      "name": "editDistance",
      "path": [
        "text",
        "typo",
        "editDistance"
      ],
      "description": "This function gives the edit distance of two texts: the least count of edits that change `a` into `b`.",
      "params": [
        "a",
        "b",
        "limit"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "string",
            "description": "The first text."
          },
          "b": {
            "type": "string",
            "description": "The second text."
          },
          "limit": {
            "type": "number",
            "description": "The highest distance of interest: an integer of 0 or more. The default has no limit."
          }
        },
        "required": [
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "number"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "typoEdits",
      "path": [
        "text",
        "typo",
        "typoEdits"
      ],
      "description": "This function gives the count of edits that a word of a search can have and still agree: 0, 1 or 2. A short word agrees with no edit, because one edit of a short word gives many other words.",
      "params": [
        "word",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "word": {
            "type": "string",
            "description": "The word of the search."
          },
          "options": {
            "$ref": "#/$defs/TypoOptions",
            "description": "The least lengths for one edit and for two edits."
          }
        },
        "required": [
          "word"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "number"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "typoSearch",
      "path": [
        "text",
        "typo",
        "typoSearch"
      ],
      "description": "This function gives the test of a search that forgives a typo. The function splits the search into words, as `wordSearch` does. The procedure calls the function that it gives with the inputs text, words, and gives the result.",
      "params": [
        "query",
        "options"
      ],
      "secondCall": [
        "text",
        "words"
      ],
      "input": {
        "type": "object",
        "properties": {
          "query": {
            "type": "string",
            "description": "The search, as a person types it."
          },
          "options": {
            "$ref": "#/$defs/TypoOptions",
            "description": "The least lengths of a word for one edit and for two edits."
          },
          "text": {
            "type": "string"
          },
          "words": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "query",
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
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
