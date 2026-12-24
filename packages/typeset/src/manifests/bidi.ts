// The manifest of @mark1russell7/typeset 0.8.4, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/typeset",
  "version": "0.8.4",
  "entry": "./bidi",
  "namespace": [
    "typeset",
    "bidi"
  ],
  "$defs": {
    "BidiClass": {
      "enum": [
        "AL",
        "AN",
        "B",
        "BN",
        "CS",
        "EN",
        "ES",
        "ET",
        "FSI",
        "L",
        "LRE",
        "LRI",
        "LRO",
        "NSM",
        "ON",
        "PDF",
        "PDI",
        "R",
        "RLE",
        "RLI",
        "RLO",
        "S",
        "WS"
      ]
    },
    "BidiParagraph": {
      "type": "object",
      "properties": {
        "start": {
          "type": "number",
          "description": "The index of the first character."
        },
        "end": {
          "type": "number",
          "description": "The index after the last character."
        },
        "level": {
          "type": "number",
          "description": "The paragraph embedding level."
        }
      },
      "required": [
        "start",
        "end",
        "level"
      ]
    },
    "ResolvedBidi": {
      "type": "object",
      "properties": {
        "levels": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The level of each character. The value is `removed` for a character that the rule X9 removes."
        },
        "paragraphs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/BidiParagraph"
          }
        }
      },
      "required": [
        "levels",
        "paragraphs"
      ]
    }
  },
  "procedures": [
    {
      "name": "bidiClass",
      "path": [
        "typeset",
        "bidi",
        "bidiClass"
      ],
      "description": "This function gives the bidi class of a code point.",
      "params": [
        "codePoint"
      ],
      "input": {
        "type": "object",
        "properties": {
          "codePoint": {
            "type": "number"
          }
        },
        "required": [
          "codePoint"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/BidiClass"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "bracketOf",
      "path": [
        "typeset",
        "bidi",
        "bracketOf"
      ],
      "description": "This function gives the value of a code point for the `brackets` of `resolveLevels`. The value is above 0 for an opening paired bracket, below 0 for a closing paired bracket, and 0 for each other code point. U+3009 and U+232A have the same value.",
      "params": [
        "codePoint"
      ],
      "input": {
        "type": "object",
        "properties": {
          "codePoint": {
            "type": "number"
          }
        },
        "required": [
          "codePoint"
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
      "name": "resolveLevels",
      "path": [
        "typeset",
        "bidi",
        "resolveLevels"
      ],
      "description": "This function gives the levels of a text from its classes, with the rules P1 to L1 of UAX #9. A class `B` ends a paragraph. A value of `brackets` is 0 for a character that is not a paired bracket. It is above 0 at an opening bracket and below 0 at the closing bracket with the same absolute value. `bracketOf` of `./bidi` gives these values.",
      "params": [
        "classes",
        "brackets",
        "direction"
      ],
      "input": {
        "type": "object",
        "properties": {
          "classes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/BidiClass"
            }
          },
          "brackets": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "direction": {
            "enum": [
              0,
              1,
              "auto"
            ]
          }
        },
        "required": [
          "classes"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ResolvedBidi"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "resolveText",
      "path": [
        "typeset",
        "bidi",
        "resolveText"
      ],
      "description": "This function gives the levels of each code point of a text. It applies `resolveLevels` with the exact classes and brackets.",
      "params": [
        "text",
        "direction"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "direction": {
            "enum": [
              0,
              1,
              "auto"
            ]
          }
        },
        "required": [
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ResolvedBidi"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "visualIndexes",
      "path": [
        "typeset",
        "bidi",
        "visualIndexes"
      ],
      "description": "This function gives the indexes of the characters in the visual order, for each paragraph as one line. It omits each removed character.",
      "params": [
        "arg0"
      ],
      "input": {
        "type": "object",
        "properties": {
          "arg0": {
            "$ref": "#/$defs/ResolvedBidi"
          }
        },
        "required": [
          "arg0"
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
      "name": "visualOrder",
      "path": [
        "typeset",
        "bidi",
        "visualOrder"
      ],
      "description": "This function puts items in the visual order of the rule L2 of UAX #9. Each item has the level `levels[i]`. From the highest level to the level 1, it reverses each sequence of items at that level or higher.",
      "params": [
        "items",
        "levels"
      ],
      "input": {
        "type": "object",
        "properties": {
          "items": {
            "type": "array",
            "items": {}
          },
          "levels": {
            "type": "array",
            "items": {
              "type": "number"
            }
          }
        },
        "required": [
          "items",
          "levels"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {}
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [],
  "others": {
    "classes": [],
    "values": 2,
    "types": 4
  }
};
