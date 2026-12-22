// The manifest of @mark1russell7/typeset 0.8.2, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/typeset",
  "version": "0.8.2",
  "entry": "./fonts/inspect",
  "namespace": [
    "typeset",
    "fonts",
    "inspect"
  ],
  "$defs": {
    "IndicSyllableType": {
      "enum": [
        "broken",
        "consonant",
        "non-indic",
        "standalone",
        "symbol",
        "vowel"
      ]
    }
  },
  "procedures": [
    {
      "name": "canvasSegments",
      "path": [
        "typeset",
        "fonts",
        "inspect",
        "canvasSegments"
      ],
      "description": "This function gives the segments of `canvasRuns` in the visual order. Blink shapes each bidi run alone and adds the widths of the words in this order.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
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
          "type": "string"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "canvasWords",
      "path": [
        "typeset",
        "fonts",
        "inspect",
        "canvasWords"
      ],
      "description": "This function divides the text of a canvas into the words that Blink shapes one at a time. Each space, tab and zero width space is a word alone. Each character that `canvasText` changes into one of them is also a word alone. Each CJK character starts a word, with its marks and the CJK characters of the script Common after it.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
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
          "type": "string"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "indicSyllables",
      "path": [
        "typeset",
        "fonts",
        "inspect",
        "indicSyllables"
      ],
      "description": "This function divides a text into the syllables of the Indic machine of HarfBuzz. It does not normalize the text and does not insert dotted circles.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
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
          "type": "object",
          "properties": {
            "text": {
              "type": "string"
            },
            "type": {
              "$ref": "#/$defs/IndicSyllableType"
            }
          },
          "required": [
            "text",
            "type"
          ]
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "shapingWords",
      "path": [
        "typeset",
        "fonts",
        "inspect",
        "shapingWords"
      ],
      "description": "This function divides a text into the words that the GSUB pass shapes one at a time. Each space and each tab is a word alone. Blink shapes the text of a canvas in the same words, so no GSUB context goes across a space.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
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
          "type": "string"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "glyphAdvances",
      "reason": "input-not-json",
      "detail": "font: an object with the method glyph"
    },
    {
      "name": "readTables",
      "reason": "output-not-json",
      "detail": "an instance of the class Reader"
    }
  ],
  "others": {
    "classes": [],
    "values": 1,
    "types": 1
  }
};
