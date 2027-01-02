// The manifest of @mark1russell7/typeset 0.8.5, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/typeset",
  "version": "0.8.5",
  "entry": "./breaking",
  "namespace": [
    "typeset",
    "breaking"
  ],
  "$defs": {
    "Box": {
      "type": "object",
      "properties": {
        "type": {
          "const": "box"
        },
        "text": {
          "type": "string"
        },
        "width": {
          "type": "number"
        }
      },
      "required": [
        "type",
        "text",
        "width"
      ]
    },
    "Glue": {
      "type": "object",
      "properties": {
        "type": {
          "const": "glue"
        },
        "text": {
          "type": "string"
        },
        "width": {
          "type": "number"
        },
        "stretch": {
          "type": "number",
          "description": "The width that the glue can add to a justified line. The default is 0."
        },
        "shrink": {
          "type": "number",
          "description": "The width that the glue can take from a justified line, at most its width. The default is 0."
        }
      },
      "required": [
        "type",
        "text",
        "width"
      ]
    },
    "Item": {
      "anyOf": [
        {
          "$ref": "#/$defs/Box"
        },
        {
          "$ref": "#/$defs/Glue"
        },
        {
          "$ref": "#/$defs/Penalty"
        }
      ]
    },
    "Line": {
      "type": "object",
      "properties": {
        "text": {
          "type": "string"
        },
        "width": {
          "type": "number",
          "description": "The width of the line: its boxes, the glue between them and the text of a penalty at its end."
        },
        "start": {
          "type": "number",
          "description": "The index of the first item of the line."
        },
        "end": {
          "type": "number",
          "description": "The index after the last item of the line. A break at glue or at a penalty has the index of that item."
        }
      },
      "required": [
        "text",
        "width",
        "start",
        "end"
      ]
    },
    "Paragraph": {
      "type": "object",
      "properties": {
        "items": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Item"
          }
        }
      },
      "required": [
        "items"
      ]
    },
    "ParagraphOptions": {
      "type": "object",
      "properties": {
        "widthOf": {
          "type": "object",
          "description": "The width function of the boxes, the spaces and the hyphens. One call of a pure procedure, as data, for the function WidthOf. It reads each parameter as {\"$ref\": \"<name>\"}: text.",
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
              "text"
            ],
            "inputs": [
              {
                "type": "string"
              }
            ],
            "output": {
              "type": "number"
            }
          }
        },
        "hyphenate": {
          "type": "object",
          "description": "The hyphenation hook. It gives the offsets in a word where a break with a hyphen is possible. The default gives no offset. The width of each part of a word comes from `widthOf`, so the kerning across an offset is not in the sum. One call of a pure procedure, as data, for the function (word: string) => readonly number[]. It reads each parameter as {\"$ref\": \"<name>\"}: word.",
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
              "word"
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
        },
        "breaks": {
          "type": "object",
          "description": "The hook of the break places inside a word, for example `lineBreaks` of `./segmentation`. It gives offsets in a word where a line can end with no hyphen and no cost. The default gives no offset. This hook wins at an offset that `hyphenate` also gives. One call of a pure procedure, as data, for the function (word: string) => readonly number[]. It reads each parameter as {\"$ref\": \"<name>\"}: word.",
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
              "word"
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
        },
        "hyphen": {
          "type": "string",
          "description": "The text that a line shows at a hyphen break. The default is \"-\"."
        },
        "hyphenCost": {
          "type": "number",
          "description": "The cost of a hyphen break. The default is 50, as in TeX."
        },
        "stretch": {
          "type": "number",
          "description": "The stretch of each glue, in the unit of `widthOf`. The default is 0. TeX uses a half of a space."
        },
        "shrink": {
          "type": "number",
          "description": "The shrink of each glue, in the unit of `widthOf`. The default is 0. TeX uses a third of a space."
        }
      },
      "required": [
        "widthOf"
      ]
    },
    "Penalty": {
      "type": "object",
      "properties": {
        "type": {
          "const": "penalty"
        },
        "text": {
          "type": "string"
        },
        "width": {
          "type": "number"
        },
        "cost": {
          "type": "number"
        },
        "flagged": {
          "type": "boolean",
          "description": "A flagged penalty is a hyphen. Total fit adds a cost to two flagged breaks in sequence."
        }
      },
      "required": [
        "type",
        "text",
        "width",
        "cost",
        "flagged"
      ]
    }
  },
  "procedures": [
    {
      "name": "adjustmentRatio",
      "path": [
        "typeset",
        "breaking",
        "adjustmentRatio"
      ],
      "description": "This function gives the adjustment ratio of Knuth and Plass for the line from the item `start` to a break at `end`. The ratio is the free width divided by the stretch of the line, or by its shrink when the line is too wide. A ratio below -1 needs more shrink than the line has. The ratio is infinite when the line needs stretch or shrink and has none.",
      "params": [
        "items",
        "start",
        "end",
        "width"
      ],
      "input": {
        "type": "object",
        "properties": {
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Item"
            }
          },
          "start": {
            "type": "number"
          },
          "end": {
            "type": "number"
          },
          "width": {
            "type": "number"
          }
        },
        "required": [
          "items",
          "start",
          "end",
          "width"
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
      "name": "adjustmentRatios",
      "path": [
        "typeset",
        "breaking",
        "adjustmentRatios"
      ],
      "description": "This function gives the adjustment ratio of each line for the width `width`. A renderer sets each glue of a line with a ratio `r` to its width plus `r` times its stretch. When `r` is negative, the glue gets its width plus `r` times its shrink. The last line does not stretch, so its ratio is not more than 0.",
      "params": [
        "paragraph",
        "lines",
        "width"
      ],
      "input": {
        "type": "object",
        "properties": {
          "paragraph": {
            "$ref": "#/$defs/Paragraph"
          },
          "lines": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Line"
            }
          },
          "width": {
            "type": "number"
          }
        },
        "required": [
          "paragraph",
          "lines",
          "width"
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
      "name": "isBreak",
      "path": [
        "typeset",
        "breaking",
        "isBreak"
      ],
      "description": "This function tells if a line can end at the item `index`: glue after a box, or a penalty with a cost below `Infinity`.",
      "params": [
        "items",
        "index"
      ],
      "input": {
        "type": "object",
        "properties": {
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Item"
            }
          },
          "index": {
            "type": "number"
          }
        },
        "required": [
          "items",
          "index"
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
      "name": "lineStart",
      "path": [
        "typeset",
        "breaking",
        "lineStart"
      ],
      "description": "This function gives the index of the first item of a line after a break at `index`. It skips the glue and the penalties.",
      "params": [
        "items",
        "index"
      ],
      "input": {
        "type": "object",
        "properties": {
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Item"
            }
          },
          "index": {
            "type": "number"
          }
        },
        "required": [
          "items",
          "index"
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
      "name": "lineWidth",
      "path": [
        "typeset",
        "breaking",
        "lineWidth"
      ],
      "description": "This function gives the width of the line from the item `start` to a break at `end`, with the text of a penalty at `end`.",
      "params": [
        "items",
        "start",
        "end"
      ],
      "input": {
        "type": "object",
        "properties": {
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Item"
            }
          },
          "start": {
            "type": "number"
          },
          "end": {
            "type": "number"
          }
        },
        "required": [
          "items",
          "start",
          "end"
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
      "name": "linesOf",
      "path": [
        "typeset",
        "breaking",
        "linesOf"
      ],
      "description": "This function gives the lines of a paragraph from the indices of its breaks. Each break is the index of glue or of a penalty. The last line ends at the end of the items.",
      "params": [
        "paragraph",
        "breaks"
      ],
      "input": {
        "type": "object",
        "properties": {
          "paragraph": {
            "$ref": "#/$defs/Paragraph"
          },
          "breaks": {
            "type": "array",
            "items": {
              "type": "number"
            }
          }
        },
        "required": [
          "paragraph",
          "breaks"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Line"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "paragraphOf",
      "path": [
        "typeset",
        "breaking",
        "paragraphOf"
      ],
      "description": "This function makes the paragraph of a text with the break opportunities of CSS `white-space: normal`. Each run of white space becomes one glue of the width of a space. Each word between two runs becomes a box, or boxes and hyphen penalties.",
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
            "$ref": "#/$defs/ParagraphOptions"
          }
        },
        "required": [
          "text",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Paragraph"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "raggedness",
      "path": [
        "typeset",
        "breaking",
        "raggedness"
      ],
      "description": "This function gives the raggedness of the lines for the width `width`: the mean of `((width - line) / width)²` over the lines before the last line. It is 0 for one line. `@mark1russell7/layout-contract/text` uses the same measure.",
      "params": [
        "lines",
        "width"
      ],
      "input": {
        "type": "object",
        "properties": {
          "lines": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Line"
            }
          },
          "width": {
            "type": "number"
          }
        },
        "required": [
          "lines",
          "width"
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
      "name": "spread",
      "path": [
        "typeset",
        "breaking",
        "spread"
      ],
      "description": "This function gives the spread of the lines: the width of the widest line less the width of the narrowest line, the last line included.",
      "params": [
        "lines"
      ],
      "input": {
        "type": "object",
        "properties": {
          "lines": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Line"
            }
          }
        },
        "required": [
          "lines"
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
      "name": "worstRatio",
      "path": [
        "typeset",
        "breaking",
        "worstRatio"
      ],
      "description": "This function gives the measure of the justified edge: the largest absolute adjustment ratio of the lines. A value of 1 or less means that the glue of each line reaches the edge within its stretch and its shrink.",
      "params": [
        "paragraph",
        "lines",
        "width"
      ],
      "input": {
        "type": "object",
        "properties": {
          "paragraph": {
            "$ref": "#/$defs/Paragraph"
          },
          "lines": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Line"
            }
          },
          "width": {
            "type": "number"
          }
        },
        "required": [
          "paragraph",
          "lines",
          "width"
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
    }
  ],
  "exempt": [
    {
      "name": "balancedBreaker",
      "reason": "overlay",
      "detail": "The hand-written procedure typeset.breaking.breaks covers it: it names the breaker and takes its options."
    },
    {
      "name": "totalFit",
      "reason": "overlay",
      "detail": "The hand-written procedure typeset.breaking.breaks covers it: it names the breaker and takes its options."
    }
  ],
  "others": {
    "classes": [],
    "values": 4,
    "types": 11
  }
};
