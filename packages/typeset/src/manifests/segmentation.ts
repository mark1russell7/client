// The manifest of @mark1russell7/typeset 0.8.5, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/typeset",
  "version": "0.8.5",
  "entry": "./segmentation",
  "namespace": [
    "typeset",
    "segmentation"
  ],
  "$defs": {
    "LineBreak": {
      "type": "object",
      "properties": {
        "offset": {
          "type": "number",
          "description": "The offset in UTF-16 units of the first character after the break."
        },
        "required": {
          "type": "boolean",
          "description": "This value is `true` when a line must end here, as at a line feed or at the end of the text."
        }
      },
      "required": [
        "offset",
        "required"
      ]
    },
    "LineBreakOptions": {
      "type": "object",
      "properties": {
        "complex": {
          "type": "object",
          "description": "The hook gives the break places inside a run of class SA (Thai, Lao, Khmer, Myanmar and others). It gets the text of the run and gives offsets in the run. `complexBreaks` is a hook. With no hook, the rule LB1 reads the run as AL, so no break is inside it, as in `LineBreakTest`. One call of a pure procedure, as data, for the function (run: string) => readonly number[]. It reads each parameter as {\"$ref\": \"<name>\"}: run.",
          "required": [
            "$proc"
          ],
          "properties": {
            "$proc": {
              "type": "array",
              "items": {
                "type": "string"
              },
              "minItems": 1
            },
            "input": {},
            "$when": {
              "const": "$never"
            }
          },
          "x-procedures-program": {
            "params": [
              "run"
            ],
            "inputs": [
              {
                "type": "string"
              }
            ],
            "output": {
              "type": "array",
              "items": {
                "type": "number"
              }
            }
          }
        }
      }
    }
  },
  "procedures": [
    {
      "name": "complexBreaks",
      "path": [
        "typeset",
        "segmentation",
        "complexBreaks"
      ],
      "description": "This function is a hook `complex` for `lineBreaks`. It gives the word boundaries inside a run of class SA, from `Intl.Segmenter` of the runtime. The runtime has the dictionary, so the entry ships no dictionary. In a browser, the places follow the dictionary of that browser.",
      "params": [
        "run"
      ],
      "input": {
        "type": "object",
        "properties": {
          "run": {
            "type": "string"
          }
        },
        "required": [
          "run"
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
    },
    {
      "name": "graphemes",
      "path": [
        "typeset",
        "segmentation",
        "graphemes"
      ],
      "description": "This function gives the grapheme clusters of a text, in their order.",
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
      "name": "lineBreaks",
      "path": [
        "typeset",
        "segmentation",
        "lineBreaks"
      ],
      "description": "This function gives the places where a line of a text can end, by the rules of UAX #14. With no option, it applies no tailoring. The last place is the end of the text, and an empty text has no place.",
      "params": [
        "text",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "options": {
            "$ref": "#/$defs/LineBreakOptions"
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
          "$ref": "#/$defs/LineBreak"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "wordBreaks",
      "path": [
        "typeset",
        "segmentation",
        "wordBreaks"
      ],
      "description": "This function gives the offset in UTF-16 units of each word boundary of a text, with the end of the text and without its start.",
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
          "type": "number"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "wordBreaksOf",
      "path": [
        "typeset",
        "segmentation",
        "wordBreaksOf"
      ],
      "description": "This function gives the word boundaries of each word of a list. Each entry equals `wordBreaks` of its word. The function segments the words in one pass, joined by line feeds, because UAX #29 breaks before and after each line feed (WB3a, WB3b). A word that ends in a carriage return gets its own pass, because a carriage return and a line feed stay together (WB3).",
      "params": [
        "words"
      ],
      "input": {
        "type": "object",
        "properties": {
          "words": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "words"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "items": {
            "type": "number"
          }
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
    "values": 1,
    "types": 2
  }
};
