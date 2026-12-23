// The manifest of @mark1russell7/layout-contract 0.12.1, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/layout-contract",
  "version": "0.12.1",
  "entry": "./text",
  "namespace": [
    "layout",
    "text"
  ],
  "$defs": {
    "MeasurerStats": {
      "type": "object",
      "properties": {
        "requests": {
          "type": "number"
        },
        "hits": {
          "type": "number"
        },
        "calls": {
          "type": "number"
        }
      },
      "required": [
        "requests",
        "hits",
        "calls"
      ]
    },
    "TextLayout": {
      "type": "object",
      "properties": {
        "lines": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "widths": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The width of each line, in pixels. Each width is a whole number of units of 1/`TEXT_UNITS` pixel."
        },
        "lineCount": {
          "type": "number"
        },
        "width": {
          "type": "number",
          "description": "The width of the box: the text and the padding."
        },
        "height": {
          "type": "number"
        },
        "wrapWidth": {
          "type": "number",
          "description": "The width of the lines, or `undefined` for a text on one line."
        },
        "truncated": {
          "type": "boolean",
          "description": "`true` when `maxChars` or `maxLines` cut the text."
        },
        "bounded": {
          "const": true,
          "description": "`true` when the widths and the box come from the bound of a character set. Each width is then at or above the measured width. A measured layout does not have this field."
        },
        "ratios": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The adjustment ratio of each line of a text that wraps with the option `justify`. A renderer adds `ratio × stretch × space` to each space of the line, or `ratio × shrink × space` when the ratio is negative. The last line does not stretch, so its ratio is not more than 0. The ratio is infinite for a line with free space and no space to stretch. A layout without `justify`, or a text that fits on one line at its natural width, does not have this field."
        }
      },
      "required": [
        "lines",
        "widths",
        "lineCount",
        "width",
        "height",
        "truncated"
      ]
    }
  },
  "procedures": [
    {
      "name": "fontKey",
      "path": [
        "layout",
        "text",
        "fontKey"
      ],
      "description": "This function gives the key of a font: the font string with its white space collapsed and trimmed.",
      "params": [
        "font"
      ],
      "input": {
        "type": "object",
        "properties": {
          "font": {
            "type": "string"
          }
        },
        "required": [
          "font"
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
      "name": "graphemesOf",
      "path": [
        "layout",
        "text",
        "graphemesOf"
      ],
      "description": "This function gives the grapheme clusters of a text by UAX #29 (`graphemes` of `@mark1russell7/typeset`), with no locale.",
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
      "name": "textMeasures",
      "path": [
        "layout",
        "text",
        "textMeasures"
      ],
      "description": "This function gives the measures of a layout. `text.raggedness` is the mean of `((wrapWidth - width) / wrapWidth)^2` over the lines before the last line. `text.overflow` is the largest excess of a line over `wrapWidth`, as a share of `wrapWidth`. A text on one line gives 0 for the two values. With `stats`, the measures also hold `text.cacheHit`: the hits divided by the requests.",
      "params": [
        "layout",
        "stats"
      ],
      "input": {
        "type": "object",
        "properties": {
          "layout": {
            "$ref": "#/$defs/TextLayout"
          },
          "stats": {
            "$ref": "#/$defs/MeasurerStats"
          }
        },
        "required": [
          "layout"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "text.lines": {
            "type": "number"
          },
          "text.raggedness": {
            "type": "number"
          },
          "text.overflow": {
            "type": "number"
          },
          "text.cacheHit": {
            "type": "number"
          },
          "text.ms": {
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
  "exempt": [
    {
      "name": "canvasAdvance",
      "reason": "overlay",
      "detail": "It reads the canvas of a page, so a host with no browser cannot call it."
    },
    {
      "name": "createMeasurer",
      "reason": "overlay",
      "detail": "The hand-written procedure layout.text.layout covers it: it makes the measurer from the width of each character."
    },
    {
      "name": "createTextCharset",
      "reason": "overlay",
      "detail": "It gives a character set, an object with methods."
    },
    {
      "name": "createTextLayoutCache",
      "reason": "overlay",
      "detail": "It gives a cache, an object with methods."
    },
    {
      "name": "layoutText",
      "reason": "overlay",
      "detail": "The hand-written procedure layout.text.layout covers it: it makes the measurer from the width of each character."
    }
  ],
  "others": {
    "classes": [],
    "values": 4,
    "types": 15
  }
};
