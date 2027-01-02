// The manifest of ireko 0.4.3, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "ireko",
  "version": "0.4.3",
  "entry": "./render",
  "namespace": [
    "ireko",
    "render"
  ],
  "$defs": {
    "Frame": {
      "type": "object",
      "properties": {
        "nodes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/FrameNode"
          }
        },
        "edges": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/FrameEdge"
          }
        },
        "bounds": {
          "$ref": "#/$defs/Rect"
        }
      },
      "required": [
        "nodes",
        "edges",
        "bounds"
      ]
    },
    "FrameEdge": {
      "type": "object",
      "properties": {
        "opacity": {
          "type": "number"
        },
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
        "opacity",
        "id",
        "source",
        "target",
        "kind",
        "points"
      ]
    },
    "FrameNode": {
      "type": "object",
      "properties": {
        "opacity": {
          "type": "number",
          "description": "The opacity: 1 for a box that stays, from 0 to 1 for a new box, from 1 to 0 for a removed box."
        },
        "lane": {
          "const": true,
          "description": "If true, the box is a lane. It is not in the nodes of the layout, and `pick` does not find it."
        },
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
        "opacity",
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
    "Mode": {
      "enum": [
        "linked",
        "nested"
      ]
    },
    "PaintBox": {
      "type": "object",
      "properties": {
        "lane": {
          "const": true,
          "description": "If true, the box is a lane. It is not in the nodes of the layout, and `pick` does not find it."
        },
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
    "Theme": {
      "type": "object",
      "properties": {
        "background": {
          "type": "string"
        },
        "nodeFill": {
          "type": "string"
        },
        "nodeStroke": {
          "type": "string"
        },
        "containerFill": {
          "type": "string"
        },
        "containerStroke": {
          "type": "string"
        },
        "text": {
          "type": "string"
        },
        "mutedText": {
          "type": "string"
        },
        "edge": {
          "type": "string"
        },
        "extraEdge": {
          "type": "string"
        },
        "accent": {
          "type": "string",
          "description": "The color of the box that a user selects."
        },
        "radius": {
          "type": "number"
        },
        "fontSize": {
          "type": "number"
        },
        "fontFamily": {
          "type": "string"
        }
      },
      "required": [
        "background",
        "nodeFill",
        "nodeStroke",
        "containerFill",
        "containerStroke",
        "text",
        "mutedText",
        "edge",
        "extraEdge",
        "accent",
        "radius",
        "fontSize",
        "fontFamily"
      ]
    }
  },
  "procedures": [
    {
      "name": "boxesOf",
      "path": [
        "ireko",
        "render",
        "boxesOf"
      ],
      "description": "This function gives the nodes and the lanes of a layout, in paint order. The identifier of a lane is `lane:<node>:<name>`.",
      "params": [
        "layout"
      ],
      "input": {
        "type": "object",
        "properties": {
          "layout": {
            "$ref": "#/$defs/Layout"
          }
        },
        "required": [
          "layout"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/PaintBox"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "clipRoots",
      "path": [
        "ireko",
        "render",
        "clipRoots"
      ],
      "description": "This function gives, for each node, the nearest container with the fit `clip` that holds it.",
      "params": [
        "nodes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "nodes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/FrameNode"
            }
          }
        },
        "required": [
          "nodes"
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
              "$ref": "#/$defs/FrameNode"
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
    },
    {
      "name": "easeInOut",
      "path": [
        "ireko",
        "render",
        "easeInOut"
      ],
      "description": "The easing of the animations: slow at the start and at the end.",
      "params": [
        "t"
      ],
      "input": {
        "type": "object",
        "properties": {
          "t": {
            "type": "number"
          }
        },
        "required": [
          "t"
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
      "name": "frameOf",
      "path": [
        "ireko",
        "render",
        "frameOf"
      ],
      "description": "This function gives the frame of a layout without an animation.",
      "params": [
        "layout"
      ],
      "input": {
        "type": "object",
        "properties": {
          "layout": {
            "$ref": "#/$defs/Layout"
          }
        },
        "required": [
          "layout"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Frame"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "haloOf",
      "path": [
        "ireko",
        "render",
        "haloOf"
      ],
      "description": "This function gives the color of the halo of a label: the background of the theme. A theme with a transparent background gives the fill of a node, because a halo needs a solid color.",
      "params": [
        "theme"
      ],
      "input": {
        "type": "object",
        "properties": {
          "theme": {
            "$ref": "#/$defs/Theme"
          }
        },
        "required": [
          "theme"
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
      "name": "interpolate",
      "path": [
        "ireko",
        "render",
        "interpolate"
      ],
      "description": "This function gives the frame at the time `t` (from 0 to 1) of the change from `from` to `to`. At `t = 1`, the frame is the frame of `to`.",
      "params": [
        "from",
        "to",
        "t"
      ],
      "input": {
        "type": "object",
        "properties": {
          "from": {
            "$ref": "#/$defs/Frame"
          },
          "to": {
            "$ref": "#/$defs/Layout"
          },
          "t": {
            "type": "number"
          }
        },
        "required": [
          "from",
          "to",
          "t"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Frame"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "isContainer",
      "path": [
        "ireko",
        "render",
        "isContainer"
      ],
      "description": "This function tells if a node is a container: a node in the nested mode with children.",
      "params": [
        "n"
      ],
      "input": {
        "type": "object",
        "properties": {
          "n": {
            "type": "object",
            "properties": {
              "mode": {
                "type": "string"
              },
              "childCount": {
                "type": "number"
              }
            },
            "required": [
              "mode",
              "childCount"
            ]
          }
        },
        "required": [
          "n"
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
      "name": "labelAt",
      "path": [
        "ireko",
        "render",
        "labelAt"
      ],
      "description": "This function gives the point at the middle of the length of a route. A route with no points gives the origin.",
      "params": [
        "points"
      ],
      "input": {
        "type": "object",
        "properties": {
          "points": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Point"
            }
          }
        },
        "required": [
          "points"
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
      "name": "morph",
      "path": [
        "ireko",
        "render",
        "morph"
      ],
      "description": "This function moves the points of one polyline to the points of another. The two lines get the same number of points first.",
      "params": [
        "a",
        "b",
        "t"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Point"
            }
          },
          "b": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Point"
            }
          },
          "t": {
            "type": "number"
          }
        },
        "required": [
          "a",
          "b",
          "t"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Point"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "paintOrder",
      "path": [
        "ireko",
        "render",
        "paintOrder"
      ],
      "description": "This function splits the nodes into the two layers of the paint order: the containers, then the other nodes.",
      "params": [
        "nodes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "nodes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/FrameNode"
            }
          }
        },
        "required": [
          "nodes"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "containers": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/FrameNode"
            }
          },
          "leaves": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/FrameNode"
            }
          }
        },
        "required": [
          "containers",
          "leaves"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "pickIn",
      "path": [
        "ireko",
        "render",
        "pickIn"
      ],
      "description": "This function gives the identifier of the top box at a point of the layout.",
      "params": [
        "frame",
        "p"
      ],
      "input": {
        "type": "object",
        "properties": {
          "frame": {
            "$ref": "#/$defs/Frame"
          },
          "p": {
            "$ref": "#/$defs/Point"
          }
        },
        "required": [
          "frame",
          "p"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string"
          },
          {
            "type": "null"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "resample",
      "path": [
        "ireko",
        "render",
        "resample"
      ],
      "description": "This function gives `count` points along a polyline, at equal distances along its length.",
      "params": [
        "points",
        "count"
      ],
      "input": {
        "type": "object",
        "properties": {
          "points": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Point"
            }
          },
          "count": {
            "type": "number"
          }
        },
        "required": [
          "points",
          "count"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Point"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "themeOf",
      "path": [
        "ireko",
        "render",
        "themeOf"
      ],
      "description": "This function merges a partial theme with a base theme.",
      "params": [
        "partial",
        "base"
      ],
      "input": {
        "type": "object",
        "properties": {
          "partial": {
            "type": "object",
            "properties": {
              "background": {
                "type": "string"
              },
              "nodeFill": {
                "type": "string"
              },
              "nodeStroke": {
                "type": "string"
              },
              "containerFill": {
                "type": "string"
              },
              "containerStroke": {
                "type": "string"
              },
              "text": {
                "type": "string"
              },
              "mutedText": {
                "type": "string"
              },
              "edge": {
                "type": "string"
              },
              "extraEdge": {
                "type": "string"
              },
              "accent": {
                "type": "string",
                "description": "The color of the box that a user selects."
              },
              "radius": {
                "type": "number"
              },
              "fontSize": {
                "type": "number"
              },
              "fontFamily": {
                "type": "string"
              }
            }
          },
          "base": {
            "$ref": "#/$defs/Theme"
          }
        },
        "required": [
          "partial"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Theme"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "createViewport",
      "reason": "output-not-json",
      "detail": "an object with the method get"
    },
    {
      "name": "mount",
      "reason": "input-not-json",
      "detail": "container.offsetParent.attributes: an object with the method getNamedItem"
    },
    {
      "name": "widthOfCanvas",
      "reason": "overlay",
      "detail": "It reads the canvas of a page, so a host with no browser cannot call it."
    }
  ],
  "others": {
    "classes": [],
    "values": 3,
    "types": 11
  }
};
