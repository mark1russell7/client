// The manifest of ireko 0.4.3, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "ireko",
  "version": "0.4.3",
  "entry": ".",
  "namespace": [
    "ireko"
  ],
  "$defs": {
    "BuildOptions_ColumnsOptions": {
      "type": "object",
      "properties": {
        "columns": {
          "type": "number",
          "description": "The number of columns. The value 0 picks the number that gives the shape nearest to `shape`."
        },
        "shape": {
          "type": "number",
          "description": "The target shape of the columns: the width over the height. The value 1 is a square."
        },
        "justify": {
          "enum": [
            "center",
            "end",
            "start"
          ],
          "description": "The horizontal place of a child in its column."
        },
        "side": {
          "enum": [
            "bottom",
            "left",
            "right",
            "top"
          ],
          "description": "In the linked mode, the side of the node where the children go."
        },
        "distance": {
          "type": "number",
          "description": "In the linked mode, the distance between the node and its children. The value 0 means 1.5 times the gap."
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
    "BuildOptions_GridOptions": {
      "type": "object",
      "properties": {
        "columns": {
          "type": "number",
          "description": "The number of columns. With the value 0, the nested mode makes a grid that is approximately square, and the linked mode makes one row (one column on the left and right sides)."
        },
        "justify": {
          "enum": [
            "center",
            "end",
            "start"
          ],
          "description": "The horizontal place of a child in its cell."
        },
        "align": {
          "enum": [
            "auto",
            "center",
            "end",
            "start"
          ],
          "description": "The vertical place of a child in its cell. With `auto`, linked children align at the top and nested children at the center."
        },
        "uniform": {
          "type": "boolean",
          "description": "If true, all cells have the size of the largest cell."
        },
        "side": {
          "enum": [
            "bottom",
            "left",
            "right",
            "top"
          ],
          "description": "In the linked mode, the side of the node where the children go."
        },
        "distance": {
          "type": "number",
          "description": "In the linked mode, the distance between the node and its children. The value 0 means 1.5 times the gap."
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
    "BuildOptions_LayersOptions": {
      "type": "object",
      "properties": {
        "side": {
          "enum": [
            "bottom",
            "left",
            "right",
            "top"
          ],
          "description": "The side where the edges go: the first layer is on the other side."
        },
        "distance": {
          "type": "number",
          "description": "The distance between two layers. The value 0 means 2 times the gap."
        },
        "align": {
          "enum": [
            "center",
            "end",
            "start"
          ],
          "description": "The place of a layer across the direction of the edges: at the start, at the middle or at the end."
        },
        "lanes": {
          "type": "string",
          "description": "The field of the data of a child that gives its lane, for example `repo`. An empty text gives no lanes."
        },
        "laneOrder": {
          "type": "string",
          "description": "The names of the lanes in their order, with a comma between two names. The other lanes come after them, in the order of the children."
        },
        "laneHeader": {
          "type": "number",
          "description": "The height of the header at the top of each lane."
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
    "BuildOptions_RadialOptions": {
      "type": "object",
      "properties": {
        "startAngle": {
          "type": "number",
          "description": "The angle of the first child, in degrees. The value 0 is to the right, and -90 is at the top."
        },
        "sweep": {
          "type": "number",
          "description": "The angle of the arc that holds the children, in degrees. The value 360 is a full ring."
        },
        "clockwise": {
          "type": "boolean",
          "description": "If true, the children follow the clockwise direction on the screen."
        },
        "distance": {
          "type": "number",
          "description": "In the linked mode, the smallest distance between the node and the circle of a child. The value 0 means the gap."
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
    "BuildOptions_TreeOptions": {
      "type": "object",
      "properties": {
        "side": {
          "enum": [
            "bottom",
            "left",
            "right",
            "top"
          ],
          "description": "The side of the node where the children go."
        },
        "distance": {
          "type": "number",
          "description": "The distance between the node and its children. The value 0 means 1.5 times the gap."
        },
        "align": {
          "enum": [
            "center",
            "end",
            "start"
          ],
          "description": "The place of the node along the row of its children: over the middle, the first child or the last child."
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
    "FitTextOptions": {
      "type": "object",
      "properties": {
        "fontSize": {
          "type": "number",
          "description": "The size of the font, in pixels. The default is 13, the size of the themes."
        },
        "padding": {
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
          ],
          "description": "The space between the label and the edge of the box, on each side. The default is 12 by 8."
        },
        "minWidth": {
          "type": "number",
          "description": "The smallest width of a box. The default is 0."
        },
        "minHeight": {
          "type": "number",
          "description": "The smallest height of a box. The default is the height of one line of text and the padding."
        },
        "widthOf": {
          "type": "object",
          "description": "This function gives the width of a text, in pixels. The default is `estimateWidth`.",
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
              "fontSize"
            ],
            "inputs": [
              {
                "type": "string"
              },
              {
                "type": "number"
              }
            ],
            "output": {
              "type": "number"
            }
          }
        }
      }
    },
    "Issue": {
      "type": "object",
      "properties": {
        "code": {
          "$ref": "#/$defs/IssueCode"
        },
        "severity": {
          "$ref": "#/$defs/Severity"
        },
        "message": {
          "type": "string"
        },
        "node": {
          "type": "string"
        },
        "edge": {
          "type": "string"
        },
        "detail": {
          "type": "object",
          "properties": {},
          "additionalProperties": {}
        }
      },
      "required": [
        "code",
        "severity",
        "message"
      ]
    },
    "IssueCode": {
      "anyOf": [
        {
          "const": "DUPLICATE_ID"
        },
        {
          "const": "EDGE_THROUGH_BOX"
        },
        {
          "const": "EMPTY_ID"
        },
        {
          "const": "ESCAPE"
        },
        {
          "const": "INVALID_OPTION"
        },
        {
          "const": "INVALID_SIZE"
        },
        {
          "const": "LIMIT_CHILDREN"
        },
        {
          "const": "LIMIT_DEPTH"
        },
        {
          "const": "LIMIT_NODES"
        },
        {
          "const": "NON_FINITE"
        },
        {
          "const": "OVERLAP"
        },
        {
          "const": "ROUTER_FAILED"
        },
        {
          "const": "SELF_LOOP"
        },
        {
          "const": "STRATEGY_FAILED"
        },
        {
          "const": "UNKNOWN_EDGE_END"
        },
        {
          "const": "UNKNOWN_LAYOUT"
        },
        {
          "const": "UNKNOWN_ROUTER"
        },
        {
          "type": "string"
        }
      ]
    },
    "Layout": {
      "type": "object",
      "properties": {
        "nodes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PlacedNode"
          },
          "description": "The boxes, in paint order. Each container comes before the nodes inside it."
        },
        "edges": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PlacedEdge"
          }
        },
        "lanes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PlacedLane"
          },
          "description": "The lanes, from the strategies that make them. A layout with no lane does not have this field."
        },
        "bounds": {
          "$ref": "#/$defs/Rect",
          "description": "The smallest rectangle that contains each box, each edge and each lane."
        },
        "issues": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Issue"
          }
        }
      },
      "required": [
        "nodes",
        "edges",
        "bounds",
        "issues"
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
    "Mode": {
      "enum": [
        "linked",
        "nested"
      ]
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
    "PlacedEdge": {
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
        "kind": {
          "enum": [
            "extra",
            "tree"
          ],
          "description": "`tree` for a parent-child edge, `extra` for an edge of `LayoutInput.edges`."
        },
        "points": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Point"
          },
          "description": "The points of the route. The first point is on the source box, and the last point is on the target box."
        },
        "label": {
          "type": "string"
        },
        "data": {}
      },
      "required": [
        "id",
        "source",
        "target",
        "kind",
        "points"
      ]
    },
    "PlacedLane": {
      "type": "object",
      "properties": {
        "node": {
          "type": "string",
          "description": "The identifier of the node with the children."
        },
        "name": {
          "type": "string",
          "description": "The value of the field. The lane of the children with no value has an empty name."
        },
        "header": {
          "type": "number",
          "description": "The height of the header at the top of the lane."
        },
        "scale": {
          "type": "number",
          "description": "The scale of the coordinate space of the lane."
        },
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
        "node",
        "name",
        "header",
        "scale",
        "x",
        "y",
        "width",
        "height"
      ]
    },
    "PlacedNode": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "label": {
          "type": "string"
        },
        "parent": {
          "type": "string",
          "description": "The identifier of the parent in the tree. The root has none."
        },
        "container": {
          "type": "string",
          "description": "The nested container that holds this node. A node in the linked mode of its parent has none."
        },
        "depth": {
          "type": "number"
        },
        "mode": {
          "$ref": "#/$defs/Mode",
          "description": "The mode of the children of this node."
        },
        "layout": {
          "type": "string",
          "description": "The strategy that arranged the children of this node."
        },
        "scale": {
          "type": "number",
          "description": "The scale of the coordinate space of this node. It is less than 1 inside a container with the fit `scale`."
        },
        "clip": {
          "type": "boolean",
          "description": "If true, a renderer cuts the children at the edge of this box (the fit `clip`)."
        },
        "childCount": {
          "type": "number",
          "description": "The number of children."
        },
        "data": {},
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
        "id",
        "label",
        "depth",
        "mode",
        "layout",
        "scale",
        "clip",
        "childCount",
        "x",
        "y",
        "width",
        "height"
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
    "Severity": {
      "enum": [
        "error",
        "warning"
      ]
    },
    "Size": {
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
      ]
    }
  },
  "procedures": [
    {
      "name": "borderPoint",
      "path": [
        "ireko",
        "borderPoint"
      ],
      "description": "This function gives the point where the line from the center of `box` to `toward` crosses the edge of `box`. It gives the center when `toward` is the center.",
      "params": [
        "box",
        "toward"
      ],
      "input": {
        "type": "object",
        "properties": {
          "box": {
            "$ref": "#/$defs/Rect"
          },
          "toward": {
            "$ref": "#/$defs/Point"
          }
        },
        "required": [
          "box",
          "toward"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Point"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "centerOf",
      "path": [
        "ireko",
        "centerOf"
      ],
      "description": "This function gives the center of a rectangle.",
      "params": [
        "r"
      ],
      "input": {
        "type": "object",
        "properties": {
          "r": {
            "$ref": "#/$defs/Rect"
          }
        },
        "required": [
          "r"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Point"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "columns",
      "path": [
        "ireko",
        "columns"
      ],
      "description": "The builder of the strategy `columns`.",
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
            "$ref": "#/$defs/BuildOptions_ColumnsOptions"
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
      "name": "contains",
      "path": [
        "ireko",
        "contains"
      ],
      "description": "This function tells if `outer` contains `inner`, with the tolerance `tolerance` on each side.",
      "params": [
        "outer",
        "inner",
        "tolerance"
      ],
      "input": {
        "type": "object",
        "properties": {
          "outer": {
            "$ref": "#/$defs/Rect"
          },
          "inner": {
            "$ref": "#/$defs/Rect"
          },
          "tolerance": {
            "type": "number"
          }
        },
        "required": [
          "outer",
          "inner"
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
      "name": "defaultsOf",
      "path": [
        "ireko",
        "defaultsOf"
      ],
      "description": "This function gives the default value of each option of a schema.",
      "params": [
        "schema"
      ],
      "input": {
        "type": "object",
        "properties": {
          "schema": {
            "type": [
              "boolean",
              "number",
              "string",
              "array",
              "object"
            ]
          }
        },
        "required": [
          "schema"
        ],
        "additionalProperties": false
      },
      "output": {},
      "generics": [
        "O"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "estimateWidth",
      "path": [
        "ireko",
        "estimateWidth"
      ],
      "description": "This function gives an estimate of the width of a text in a common sans-serif font, in pixels. It adds the width of each character, as a part of the size of the font. The estimate is near the real width for Latin text.",
      "params": [
        "text",
        "fontSize"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "fontSize": {
            "type": "number"
          }
        },
        "required": [
          "text",
          "fontSize"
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
      "name": "fitText",
      "path": [
        "ireko",
        "fitText"
      ],
      "description": "This function gives a `measure` function: the size of each box is the size of its label, plus the padding. A label with line breaks (`\\n`) has one line for each part. Then the box is as wide as the widest line. The procedure calls the function that it gives with the inputs node, and gives the result.",
      "params": [
        "options"
      ],
      "secondCall": [
        "node"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/FitTextOptions"
          },
          "node": {
            "$ref": "#/$defs/NodeSpec"
          }
        },
        "required": [
          "node"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Size"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "grid",
      "path": [
        "ireko",
        "grid"
      ],
      "description": "The builder of the strategy `grid`.",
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
            "$ref": "#/$defs/BuildOptions_GridOptions"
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
      "name": "inflate",
      "path": [
        "ireko",
        "inflate"
      ],
      "description": "This function adds `pad` on each side of a rectangle. A negative `pad` makes the rectangle smaller.",
      "params": [
        "r",
        "pad"
      ],
      "input": {
        "type": "object",
        "properties": {
          "r": {
            "$ref": "#/$defs/Rect"
          },
          "pad": {
            "type": "number"
          }
        },
        "required": [
          "r",
          "pad"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Rect"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "layers",
      "path": [
        "ireko",
        "layers"
      ],
      "description": "The builder of the strategy `layers`.",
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
            "$ref": "#/$defs/BuildOptions_LayersOptions"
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
      "name": "layout",
      "path": [
        "ireko",
        "layout"
      ],
      "description": "This function gives the layout of `input` with the default engine.",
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
            "type": "object",
            "properties": {
              "spacing": {
                "type": "number",
                "description": "The base distance in pixels. The default gap and padding come from it. The default is 24."
              },
              "nodeSize": {
                "$ref": "#/$defs/Size",
                "description": "The size of a leaf without a size in its spec. The default is 120 by 48."
              },
              "header": {
                "type": "number",
                "description": "The smallest space above the content of a nested container, for its label. The padding counts as a part of it. The default is 24."
              },
              "router": {
                "type": "string",
                "description": "The router of the edges. The default is `straight`."
              },
              "treeEdges": {
                "enum": [
                  "all",
                  "linked",
                  "none"
                ],
                "description": "The tree edges of the output. The default is `linked`."
              },
              "origin": {
                "$ref": "#/$defs/Point",
                "description": "The position of the top-left corner of the root box. The default is the origin."
              },
              "measure": {
                "type": "object",
                "description": "This function gives the size of a leaf. A host can use it to measure the label.",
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
                    "node"
                  ],
                  "inputs": [
                    {
                      "$ref": "#/$defs/NodeSpec"
                    }
                  ],
                  "output": {
                    "$ref": "#/$defs/Size"
                  },
                  "undefinedForNull": true
                }
              },
              "audit": {
                "type": "boolean",
                "description": "If true, the engine finds overlaps and other defects after the layout. The default is true."
              },
              "strict": {
                "type": "boolean",
                "description": "If true, the engine throws an `IrekoError` when it finds an error. The default is false."
              }
            },
            "additionalProperties": false,
            "description": "The procedure does not take options.graphRouter, options.trace: they are not JSON."
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Layout"
      },
      "omitted": [
        "options.graphRouter",
        "options.trace"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "node",
      "path": [
        "ireko",
        "node"
      ],
      "description": "This function makes a leaf.",
      "params": [
        "id",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          },
          "options": {
            "type": "object",
            "properties": {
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
              "data": {}
            }
          }
        },
        "required": [
          "id"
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
      "name": "overlaps",
      "path": [
        "ireko",
        "overlaps"
      ],
      "description": "This function tells if two rectangles overlap by more than `tolerance` on both axes. Rectangles that only touch do not overlap.",
      "params": [
        "a",
        "b",
        "tolerance"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/Rect"
          },
          "b": {
            "$ref": "#/$defs/Rect"
          },
          "tolerance": {
            "type": "number"
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "radial",
      "path": [
        "ireko",
        "radial"
      ],
      "description": "The builder of the strategy `radial`.",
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
            "$ref": "#/$defs/BuildOptions_RadialOptions"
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
      "name": "rectAt",
      "path": [
        "ireko",
        "rectAt"
      ],
      "description": "This function gives a rectangle at the point `at` with the size `size`.",
      "params": [
        "at",
        "size"
      ],
      "input": {
        "type": "object",
        "properties": {
          "at": {
            "$ref": "#/$defs/Point"
          },
          "size": {
            "$ref": "#/$defs/Size"
          }
        },
        "required": [
          "at",
          "size"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Rect"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "translate",
      "path": [
        "ireko",
        "translate"
      ],
      "description": "This function moves a rectangle by `dx` and `dy`.",
      "params": [
        "r",
        "dx",
        "dy"
      ],
      "input": {
        "type": "object",
        "properties": {
          "r": {
            "$ref": "#/$defs/Rect"
          },
          "dx": {
            "type": "number"
          },
          "dy": {
            "type": "number"
          }
        },
        "required": [
          "r",
          "dx",
          "dy"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Rect"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "tree",
      "path": [
        "ireko",
        "tree"
      ],
      "description": "The builder of the strategy `tree`.",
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
            "$ref": "#/$defs/BuildOptions_TreeOptions"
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
      "name": "union",
      "path": [
        "ireko",
        "union"
      ],
      "description": "This function gives the smallest rectangle that contains `a` and `b`.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/Rect"
          },
          "b": {
            "$ref": "#/$defs/Rect"
          }
        },
        "required": [
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Rect"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "unionAll",
      "path": [
        "ireko",
        "unionAll"
      ],
      "description": "This function gives the smallest rectangle that contains all rectangles. It gives `EMPTY_RECT` for no rectangles.",
      "params": [
        "rects"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rects": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Rect"
            },
            "x-procedures-codec": "iterable"
          }
        },
        "required": [
          "rects"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Rect"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "builder",
      "reason": "output-not-json",
      "detail": "Builder<O>"
    },
    {
      "name": "createEngine",
      "reason": "overlay",
      "detail": "The hand-written procedure ireko.strategies.layout covers it: it makes the engine and gives the layout."
    },
    {
      "name": "defineRouter",
      "reason": "overlay",
      "detail": "It takes a router, and a router holds its functions."
    },
    {
      "name": "defineStrategy",
      "reason": "overlay",
      "detail": "It takes a strategy, and a strategy holds its functions."
    }
  ],
  "others": {
    "classes": [
      "IrekoError"
    ],
    "values": 12,
    "types": 62
  }
};
