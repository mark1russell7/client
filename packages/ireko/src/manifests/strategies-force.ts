// The manifest of ireko 0.4.3, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "ireko",
  "version": "0.4.3",
  "entry": "./strategies/force",
  "namespace": [
    "ireko",
    "strategies"
  ],
  "$defs": {
    "BuildOptions_ForceOptions": {
      "type": "object",
      "properties": {
        "iterations": {
          "type": "number",
          "description": "The number of force steps."
        },
        "springLength": {
          "type": "number",
          "description": "The length at which a spring has no force. The value 0 means 2 times the mean of the larger side of each extent."
        },
        "repulsion": {
          "type": "number",
          "description": "The strength of the repulsion between two children. The value 0 means the square of the spring length."
        },
        "strength": {
          "type": "number",
          "description": "The stiffness of the spring of each edge, 0.5 at most. With more, one spring step moves the two ends past the spring length."
        },
        "margin": {
          "type": "number",
          "description": "The smallest distance between two extents. The value 0 means the gap."
        },
        "distance": {
          "type": "number",
          "description": "In the linked mode, the distance between the node and its children. The value 0 means 1.5 times the gap."
        },
        "theta": {
          "type": "number",
          "description": "The accuracy of the repulsion of far children, from 0 to 1. With 0, each pair repels exactly. With more, many children are faster."
        },
        "start": {
          "enum": [
            "id",
            "order"
          ],
          "description": "The order of the children in the start grid: `id` for the order of the identifiers, `order` for the order of the children."
        },
        "aspect": {
          "type": "number",
          "description": "The target for the width of the content divided by its height. The value 0 means no target: the forces give the shape."
        },
        "rounds": {
          "type": "number",
          "description": "The largest number of layouts of the search for `aspect`. The time grows with it. With 1, the first layout is the result."
        },
        "label": {
          "type": "string"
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
          }
        },
        "fit": {
          "enum": [
            "clip",
            "grow",
            "scale"
          ]
        },
        "data": {},
        "gap": {
          "type": "number",
          "description": "The distance between two siblings."
        },
        "padding": {
          "type": "number",
          "description": "The space inside the edge of a nested container."
        },
        "header": {
          "type": "number",
          "description": "The smallest space above the content of a nested container."
        }
      }
    },
    "Child": {
      "anyOf": [
        {
          "type": "string"
        },
        {
          "$ref": "#/$defs/NodeSpec"
        }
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
    "Point": {
      "type": "object",
      "properties": {
        "x": {
          "type": "number"
        },
        "y": {
          "type": "number"
        }
      },
      "required": [
        "x",
        "y"
      ]
    },
    "Rect": {
      "type": "object",
      "properties": {
        "x": {
          "type": "number"
        },
        "y": {
          "type": "number"
        },
        "width": {
          "type": "number"
        },
        "height": {
          "type": "number"
        }
      },
      "required": [
        "x",
        "y",
        "width",
        "height"
      ]
    },
    "RelaxEdge": {
      "type": "object",
      "properties": {
        "from": {
          "type": "string"
        },
        "to": {
          "type": "string"
        },
        "strength": {
          "type": "number",
          "description": "The stiffness of the spring."
        }
      },
      "required": [
        "from",
        "to",
        "strength"
      ]
    },
    "RelaxNode": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The identifier. It sets the order of the steps, so it is the tie rule. Each node must have a different identifier."
        },
        "rect": {
          "$ref": "#/$defs/Rect",
          "description": "The box at the start: its top-left corner and its size."
        },
        "fixed": {
          "type": "boolean",
          "description": "If true, the box stays at its place. Other boxes go around it."
        }
      },
      "required": [
        "id",
        "rect"
      ]
    }
  },
  "procedures": [
    {
      "name": "force",
      "path": [
        "ireko",
        "strategies",
        "force"
      ],
      "description": "The builder of the strategy `force`. The engine of the layout must have the strategy `forceStrategy`.",
      "params": [
        "id",
        "options"
      ],
      "rest": "children",
      "input": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          },
          "options": {
            "$ref": "#/$defs/BuildOptions_ForceOptions"
          },
          "children": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Child"
            }
          }
        },
        "required": [
          "id",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/NodeSpec"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "relaxForces",
      "path": [
        "ireko",
        "strategies",
        "relaxForces"
      ],
      "description": "This function relaxes the boxes, and gives the top-left corner of each box, by its identifier. It throws a `RangeError` in these conditions:",
      "params": [
        "nodes",
        "edges",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "nodes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/RelaxNode"
            }
          },
          "edges": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/RelaxEdge"
            }
          },
          "options": {
            "type": "object",
            "properties": {
              "iterations": {
                "type": "number",
                "description": "The number of force steps."
              },
              "springLength": {
                "type": "number",
                "description": "The length at which a spring has no force."
              },
              "repulsion": {
                "type": "number",
                "description": "The strength of the repulsion between two boxes."
              },
              "margin": {
                "type": "number",
                "description": "The smallest distance between two boxes after the separation."
              },
              "inset": {
                "type": "number",
                "description": "The distance between a box and a side or the top of the bound."
              },
              "minDistance": {
                "type": "number",
                "description": "The smallest distance between two centers in the repulsion, more than 0. It prevents a very large force between two near boxes."
              },
              "centering": {
                "type": "number",
                "description": "The pull of each box to the center of the bound, as a fraction of its distance to the center."
              },
              "maxStep": {
                "type": "number",
                "description": "The limit of the force step of a box on each axis, before the cooling."
              },
              "separationPasses": {
                "type": "number",
                "description": "The largest number of separation passes (step 3)."
              },
              "theta": {
                "type": "number",
                "description": "The accuracy of the repulsion of the far boxes, from 0 to 1. With 0, each pair of boxes repels exactly. With more, a group of far boxes repels as one box, and the relaxation of many boxes is faster."
              },
              "bound": {
                "type": "object",
                "properties": {
                  "width": {
                    "type": "number"
                  },
                  "height": {
                    "type": "number"
                  }
                },
                "required": [
                  "width",
                  "height"
                ],
                "description": "The width and the height of the area. The boxes go to its center."
              }
            },
            "required": [
              "bound"
            ]
          }
        },
        "required": [
          "nodes",
          "edges",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "prefixItems": [
            {
              "type": "string"
            },
            {
              "$ref": "#/$defs/Point"
            }
          ],
          "minItems": 2,
          "maxItems": 2
        },
        "x-procedures-codec": "map"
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
    "values": 4,
    "types": 4
  }
};
