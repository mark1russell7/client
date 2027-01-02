// The manifest of ireko 0.4.3, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "ireko",
  "version": "0.4.3",
  "entry": "./text",
  "namespace": [
    "ireko",
    "text"
  ],
  "$defs": {
    "EdgeSpec": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "source": {
          "type": "string"
        },
        "target": {
          "type": "string"
        },
        "label": {
          "type": "string"
        },
        "data": {}
      },
      "required": [
        "source",
        "target"
      ]
    },
    "LayoutInput": {
      "type": "object",
      "properties": {
        "root": {
          "$ref": "#/$defs/NodeSpec"
        },
        "edges": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/EdgeSpec"
          }
        }
      },
      "required": [
        "root"
      ]
    },
    "LayoutWithOptions": {
      "type": "object",
      "properties": {
        "type": {
          "type": "string"
        }
      },
      "required": [
        "type"
      ],
      "additionalProperties": {}
    },
    "NodeSpec": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The identifier of the node. Each node of a tree has a different identifier."
        },
        "label": {
          "type": "string",
          "description": "The text that a renderer shows. The default is the identifier."
        },
        "size": {
          "type": "object",
          "properties": {
            "width": {
              "type": "number"
            },
            "height": {
              "type": "number"
            }
          },
          "description": "The size of a leaf box. For a nested container, the smallest size, or the fixed size with the fit `scale` or `clip`."
        },
        "layout": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "$ref": "#/$defs/LayoutWithOptions"
            }
          ],
          "description": "The strategy that arranges the children. The default is `grid`."
        },
        "mode": {
          "enum": [
            "linked",
            "nested"
          ],
          "description": "The place of the children. The default is `linked`."
        },
        "fit": {
          "enum": [
            "clip",
            "grow",
            "scale"
          ],
          "description": "The sizing policy of a nested container. The default is `grow`."
        },
        "children": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/NodeSpec"
          }
        },
        "data": {
          "description": "Data of the user. The engine copies it to the output. A strategy reads only a field that an option names (`lanes`)."
        }
      },
      "required": [
        "id"
      ]
    },
    "ParseOptions": {
      "type": "object",
      "properties": {
        "strategies": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the strategies. The default is the built-in strategies: `grid`, `radial` and `tree`. Give the names of the strategies that you register."
        }
      }
    },
    "ParseResult": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "error": {
              "$ref": "#/$defs/SyntaxIssue"
            }
          },
          "required": [
            "ok",
            "error"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "input": {
              "$ref": "#/$defs/LayoutInput"
            }
          },
          "required": [
            "ok",
            "input"
          ]
        }
      ]
    },
    "PrintOptions": {
      "type": "object",
      "properties": {
        "strategies": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the strategies. An identifier with one of these names gets quotes. The default is the built-in strategies."
        },
        "width": {
          "type": "number",
          "description": "The largest length of a line of leaves. The default is 80."
        }
      }
    },
    "SyntaxIssue": {
      "type": "object",
      "properties": {
        "message": {
          "type": "string"
        },
        "offset": {
          "type": "number",
          "description": "The place of the first character, from 0."
        },
        "length": {
          "type": "number"
        },
        "line": {
          "type": "number",
          "description": "The line, from 1."
        },
        "column": {
          "type": "number",
          "description": "The column, from 1."
        }
      },
      "required": [
        "message",
        "offset",
        "length",
        "line",
        "column"
      ]
    }
  },
  "procedures": [
    {
      "name": "parse",
      "path": [
        "ireko",
        "text",
        "parse"
      ],
      "description": "This function reads a document of the text language. It gives the input, or the first syntax error.",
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
            "$ref": "#/$defs/ParseOptions"
          }
        },
        "required": [
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ParseResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "print",
      "path": [
        "ireko",
        "text",
        "print"
      ],
      "description": "This function writes an input as text of the language.",
      "params": [
        "input",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/LayoutInput"
          },
          "options": {
            "$ref": "#/$defs/PrintOptions"
          }
        },
        "required": [
          "input"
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
    "values": 1,
    "types": 4
  }
};
