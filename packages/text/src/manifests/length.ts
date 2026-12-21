// The manifest of @mark1russell7/text 0.0.36, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.36",
  "entry": "./length",
  "namespace": [
    "text",
    "length"
  ],
  "$defs": {
    "PadOptions": {
      "type": "object",
      "properties": {
        "unit": {
          "enum": [
            "code-point",
            "code-unit",
            "grapheme"
          ],
          "description": "The unit of the width. The default is `code-unit`."
        },
        "boundary": {
          "enum": [
            "code-point",
            "grapheme",
            "word"
          ],
          "description": "The part of the fill that the function keeps whole. The default is `grapheme`."
        },
        "fill": {
          "type": "string",
          "description": "The text that the function adds. It can have more than one unit. The default is one space."
        },
        "side": {
          "enum": [
            "both",
            "end",
            "start"
          ],
          "description": "The side of the fill. `both` puts the half of the fill at each side. For an odd count, the end gets one more unit. The default is `end`."
        }
      }
    },
    "TruncateOptions": {
      "type": "object",
      "properties": {
        "unit": {
          "enum": [
            "code-point",
            "code-unit",
            "grapheme"
          ],
          "description": "The unit of the length `max`. The default is `code-unit`."
        },
        "boundary": {
          "enum": [
            "code-point",
            "grapheme",
            "word"
          ],
          "description": "The part of the text that the cut keeps whole. The default is `grapheme`."
        },
        "mark": {
          "type": "string",
          "description": "The text at the end of a text that the function cuts. The default is the ellipsis \"…\" (U+2026)."
        }
      }
    }
  },
  "procedures": [
    {
      "name": "pad",
      "path": [
        "text",
        "length",
        "pad"
      ],
      "description": "This function adds a fill to a text, at the start, at the end or at the two sides, to a width. The result has `width` units or fewer.",
      "params": [
        "text",
        "width",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The text."
          },
          "width": {
            "type": "number",
            "description": "The length of the result with the fill. It is an integer of 0 or more."
          },
          "options": {
            "$ref": "#/$defs/PadOptions",
            "description": "The unit, the boundary, the fill and the side."
          }
        },
        "required": [
          "text",
          "width"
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
    },
    {
      "name": "textLength",
      "path": [
        "text",
        "length",
        "textLength"
      ],
      "description": "This function gives the length of a text in a unit.",
      "params": [
        "text",
        "unit"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The text."
          },
          "unit": {
            "enum": [
              "code-point",
              "code-unit",
              "grapheme"
            ],
            "description": "The unit of the length. The default is `code-unit`."
          }
        },
        "required": [
          "text"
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
      "name": "truncate",
      "path": [
        "text",
        "length",
        "truncate"
      ],
      "description": "This function cuts a text to a length, and puts a mark at the end of the cut text. The result has `max` units or fewer, with the mark.",
      "params": [
        "text",
        "max",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The text to cut."
          },
          "max": {
            "type": "number",
            "description": "The most units in the result. It is an integer of 0 or more."
          },
          "options": {
            "$ref": "#/$defs/TruncateOptions",
            "description": "The unit, the boundary and the mark."
          }
        },
        "required": [
          "text",
          "max"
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
    "types": 4
  }
};
