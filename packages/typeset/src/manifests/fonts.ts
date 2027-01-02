// The manifest of @mark1russell7/typeset 0.8.5, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/typeset",
  "version": "0.8.5",
  "entry": "./fonts",
  "namespace": [
    "typeset",
    "fonts"
  ],
  "$defs": {
    "MeasureOptions": {
      "type": "object",
      "properties": {
        "script": {
          "type": "string",
          "description": "The OpenType script tag of the text, for example `latn` or `cyrl`. The default is `DFLT`."
        },
        "rounding": {
          "enum": [
            "exact",
            "pixel"
          ],
          "description": "The rounding of the width. `exact` (the default) adds the advances with no rounding. `pixel` rounds each advance to 1/64 px and then to a whole px, and each kerning value to a whole px. Chromium on Linux does this at the device scale 1."
        },
        "kerning": {
          "type": "boolean",
          "description": "The pair kerning. When it is `false`, the width is the sum of the advances only. The default is `true`."
        },
        "features": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The GSUB features to apply before the kerning. The default is `defaultFeatures`: the features that a browser applies when the page does not change them. An empty list applies no feature of the list. The joining forms are not in the list. The option `joining` controls them."
        },
        "joining": {
          "type": "boolean",
          "description": "The joining of the Arabic shaper of HarfBuzz. When it is `true` (the default), the scripts of `joiningScripts` get the joining forms, for example `init` and `fina`. Their features then go in the stages of `joiningStages`. The other scripts do not change. When it is `false`, all the scripts use the one stage of the other scripts."
        },
        "indic": {
          "type": "boolean",
          "description": "The Indic shaper of HarfBuzz. When it is `true` (the default), the scripts of `indicScripts` get the syllables, the reordering and the stages of `indicShaper`. When it is `false`, they use the one stage of the other scripts."
        },
        "shaping": {
          "enum": [
            "canvas",
            "dom"
          ],
          "description": "The shaping of the browser to model. `dom` (the default) shapes the words of `shapingWords` and then kerns all the text. `canvas` shapes and kerns each segment of `canvasRuns` alone, as Blink does for the text of a canvas."
        },
        "sum": {
          "enum": [
            "exact",
            "float32"
          ],
          "description": "The sum of the advances. `exact` (the default) adds them with no rounding. `float32` models the canvas of Blink with CoreText and DirectWrite. Then the option `shaping` has no effect. The rounding `pixel` ignores this option."
        }
      }
    },
    "ReadOptions": {
      "type": "object",
      "properties": {
        "decompress": {
          "type": "object",
          "description": "The Brotli decompress function. A WOFF2 file needs it. One call of a pure procedure, as data, for the function Decompress. It reads each parameter as {\"$ref\": \"<name>\"}: data.",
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
        },
        "instance": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "The instance of a variable font, in the user units of its axes, for example `{ wght: 400 }`. An absent axis has its default value. A browser uses the CSS weight, so a page with the weight `normal` needs `{ wght: 400 }`."
        },
        "deltas": {
          "enum": [
            "exact",
            "round"
          ],
          "description": "The rounding of the `HVAR` deltas. `round` (the default) rounds each delta to whole font units, as FreeType does. `exact` keeps the fraction. The epoch tells the two modes apart."
        },
        "advances": {
          "enum": [
            "auto",
            "gvar"
          ],
          "description": "The source of the advances of an instance. `auto` (the default) uses `HVAR` when the font has it, else the phantom points of `gvar`. `gvar` uses the phantom points also when the font has `HVAR`. The epoch tells the two modes apart."
        },
        "metrics": {
          "enum": [
            "component",
            "own"
          ],
          "description": "The advance of a composite glyph. `own` (the default) uses the advance of the glyph, as FreeType and CoreText do. `component` uses the advance of its component with the flag USE_MY_METRICS, as DirectWrite does."
        }
      }
    },
    "ShapingRisk": {
      "type": "object",
      "properties": {
        "code": {
          "$ref": "#/$defs/ShapingRiskCode"
        },
        "index": {
          "type": "number"
        },
        "length": {
          "type": "number"
        }
      },
      "required": [
        "code",
        "index",
        "length"
      ]
    },
    "ShapingRiskCode": {
      "enum": [
        "emoji-zwj",
        "flag",
        "keycap",
        "missing-glyph",
        "positioning",
        "tag",
        "unshaped-script",
        "variation-selector"
      ]
    }
  },
  "procedures": [
    {
      "name": "isEngineName",
      "path": [
        "typeset",
        "fonts",
        "isEngineName"
      ],
      "description": "This function tells if a text is the name of an engine of the table `engines`.",
      "params": [
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          }
        },
        "required": [
          "name"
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
    },
    {
      "name": "measureWidth",
      "path": [
        "typeset",
        "fonts",
        "measureWidth"
      ],
      "description": "This function gives the width of a text in px at the size `size` in px. The width is the sum of the advances after the GSUB substitutions and the pair kerning.",
      "params": [
        "font",
        "text",
        "size",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "font": {
            "type": "object",
            "properties": {
              "bytes": {
                "type": "array",
                "items": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 255
                },
                "x-procedures-codec": "typed-array",
                "x-procedures-typed-array": "Uint8Array"
              },
              "options": {
                "$ref": "#/$defs/ReadOptions"
              }
            },
            "required": [
              "bytes"
            ],
            "additionalProperties": false,
            "description": "The input of readFont: the procedure makes the Font with readFont(bytes, options) before the call.",
            "x-procedures-construct": {
              "function": "readFont",
              "params": [
                "bytes",
                "options"
              ]
            }
          },
          "text": {
            "type": "string"
          },
          "size": {
            "type": "number"
          },
          "options": {
            "$ref": "#/$defs/MeasureOptions"
          }
        },
        "required": [
          "font",
          "text",
          "size"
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
      "name": "shapingRisks",
      "path": [
        "typeset",
        "fonts",
        "shapingRisks"
      ],
      "description": "This function gives the risks of a text in text order. An empty list is not a proof of a correct width.",
      "params": [
        "font",
        "text",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "font": {
            "type": "object",
            "properties": {
              "bytes": {
                "type": "array",
                "items": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 255
                },
                "x-procedures-codec": "typed-array",
                "x-procedures-typed-array": "Uint8Array"
              },
              "options": {
                "$ref": "#/$defs/ReadOptions"
              }
            },
            "required": [
              "bytes"
            ],
            "additionalProperties": false,
            "description": "The input of readFont: the procedure makes the Font with readFont(bytes, options) before the call.",
            "x-procedures-construct": {
              "function": "readFont",
              "params": [
                "bytes",
                "options"
              ]
            }
          },
          "text": {
            "type": "string"
          },
          "options": {
            "$ref": "#/$defs/MeasureOptions"
          }
        },
        "required": [
          "font",
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ShapingRisk"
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
      "name": "readFont",
      "reason": "output-not-json",
      "detail": "an object with the method glyph"
    },
    {
      "name": "widthBound",
      "reason": "output-not-json",
      "detail": "an object with the method width"
    }
  ],
  "others": {
    "classes": [],
    "values": 1,
    "types": 11
  }
};
