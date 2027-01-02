// The manifest of @mark1russell7/typeset 0.8.5, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/typeset",
  "version": "0.8.5",
  "entry": "./measurer",
  "namespace": [
    "typeset",
    "measurer"
  ],
  "$defs": {
    "EngineRules": {
      "type": "object",
      "properties": {
        "deltas": {
          "enum": [
            "exact",
            "round"
          ],
          "description": "The rounding of the `HVAR` and `gvar` deltas of an instance."
        },
        "metrics": {
          "enum": [
            "component",
            "own"
          ],
          "description": "The advance of a composite glyph: its own advance, or the advance of its component with the flag USE_MY_METRICS."
        },
        "rounding": {
          "enum": [
            "exact",
            "pixel"
          ],
          "description": "The rounding of each advance: `pixel` rounds it to whole px, and `exact` keeps the fraction."
        },
        "sum": {
          "enum": [
            "exact",
            "float32"
          ],
          "description": "The sum of the advances: `exact`, or `float32` as Blink adds the widths of the words of a canvas in single precision. A sum of whole px is exact in single precision, so the rounding `pixel` needs no `float32` sum."
        }
      },
      "required": [
        "deltas",
        "metrics",
        "rounding",
        "sum"
      ]
    },
    "FontAdvanceOptions": {
      "type": "object",
      "properties": {
        "faces": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/FontFace"
          },
          "description": "The font files of the host. The order sets the choice between two faces with the same match."
        },
        "engine": {
          "anyOf": [
            {
              "const": "coretext"
            },
            {
              "const": "directwrite"
            },
            {
              "const": "freetype"
            },
            {
              "$ref": "#/$defs/EngineRules"
            }
          ],
          "description": "The text engine: a row name of `engines`, or the rules of a row. The default is `freetype`, as Chromium on Linux."
        },
        "shaping": {
          "enum": [
            "canvas",
            "dom"
          ],
          "description": "The shaping of `measureWidth`. The default is `canvas`, as `canvasAdvance` of layout-contract measures each segment with `measureText`. Use `dom` for the widths of a text in a page."
        },
        "fallback": {
          "type": "object",
          "description": "The shaper of the host. Under the shaping `canvas`, it measures each word that `shapingRisks` flags. The shaping `dom` does not use it. One call of a pure procedure, as data, for the function AdvanceFn. It reads each parameter as {\"$ref\": \"<name>\"}: text, font.",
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
              "text",
              "font"
            ],
            "inputs": [
              {
                "type": "string"
              },
              {
                "type": "string"
              }
            ],
            "output": {
              "type": "number"
            }
          }
        }
      },
      "required": [
        "faces"
      ]
    },
    "FontFace": {
      "type": "object",
      "properties": {
        "family": {
          "type": "string",
          "description": "The family name, as the CSS font names it. The match ignores the case."
        },
        "data": {
          "type": "array",
          "items": {
            "type": "integer",
            "minimum": 0,
            "maximum": 255
          },
          "x-procedures-codec": "typed-array",
          "x-procedures-typed-array": "Uint8Array",
          "description": "The bytes of a TrueType, OpenType or WOFF2 file."
        },
        "weight": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "type": "array",
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            }
          ],
          "description": "The weight of the face: one value, or the range of a variable font. The default is the range of the `wght` axis of the font, or 400 for a font with no `wght` axis."
        },
        "style": {
          "enum": [
            "italic",
            "normal",
            "oblique"
          ],
          "description": "The style of the face. The default is `normal`."
        },
        "decompress": {
          "type": "object",
          "description": "The Brotli decompressor of a WOFF2 file. One call of a pure procedure, as data, for the function Decompress. It reads each parameter as {\"$ref\": \"<name>\"}: data.",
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
              "data"
            ],
            "inputs": [
              {
                "type": "array",
                "items": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 255
                },
                "x-procedures-codec": "typed-array",
                "x-procedures-typed-array": "Uint8Array"
              }
            ],
            "output": {
              "type": "array",
              "items": {
                "type": "integer",
                "minimum": 0,
                "maximum": 255
              },
              "x-procedures-codec": "typed-array",
              "x-procedures-typed-array": "Uint8Array"
            }
          }
        }
      },
      "required": [
        "family",
        "data"
      ]
    },
    "FontSpec": {
      "type": "object",
      "properties": {
        "style": {
          "enum": [
            "italic",
            "normal",
            "oblique"
          ]
        },
        "angle": {
          "type": "number",
          "description": "The angle of an oblique style in degrees. CSS gives 14 when the font names no angle."
        },
        "weight": {
          "type": "number",
          "description": "The weight from 1 to 1000."
        },
        "stretch": {
          "type": "number",
          "description": "The width of the font as a percent of the normal width, from the keyword of `font-stretch`."
        },
        "size": {
          "type": "number",
          "description": "The size in px."
        },
        "families": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The family names in the order of the font, with no quotes."
        }
      },
      "required": [
        "style",
        "angle",
        "weight",
        "stretch",
        "size",
        "families"
      ]
    }
  },
  "procedures": [
    {
      "name": "fontAdvance",
      "path": [
        "typeset",
        "measurer",
        "fontAdvance"
      ],
      "description": "This function gives the advance function of the faces of the host: the width in px of a text in a CSS font. Each cluster of `fallbackClusters` gets the first family of the font that holds it, as Blink falls back. A family holds a cluster when it has a glyph for each code point, or for each code point of the composed form. When no family holds the cluster, the cluster gets the first family with its first code point, or else the font before it. The width of a run is `measureWidth` with the size of the font, the script of `scriptTag` and the rules of the engine. The instance of a variable face takes the weight and the stretch as `wdth`. It takes the style as `ital` or `slnt`, and the size as `opsz`, as `font-optical-sizing: auto` does. The procedure calls the function that it gives with the inputs text, font, and gives the result.",
      "params": [
        "options"
      ],
      "secondCall": [
        "text",
        "font"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/FontAdvanceOptions"
          },
          "text": {
            "type": "string"
          },
          "font": {
            "type": "string"
          }
        },
        "required": [
          "options",
          "text",
          "font"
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
      "name": "parseFont",
      "path": [
        "typeset",
        "measurer",
        "parseFont"
      ],
      "description": "This function reads a CSS font shorthand, for example `italic 700 16px/1.2 \"Noto Sans\", sans-serif`. The size must be in `px` or `pt`. The function refuses `small-caps`, the system font keywords and the relative sizes with a `RangeError`.",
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
        "$ref": "#/$defs/FontSpec"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "scriptTag",
      "path": [
        "typeset",
        "measurer",
        "scriptTag"
      ],
      "description": "This function gives the OpenType script tag of a text, as HarfBuzz guesses it. The tag is the script of the first character that is not of the scripts Common, Inherited or Unknown. A text of only those characters, for example emoji, gets `DFLT`.",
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
