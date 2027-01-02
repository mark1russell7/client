// The manifest of ireko 0.4.3, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "ireko",
  "version": "0.4.3",
  "entry": "./shapes",
  "namespace": [
    "ireko",
    "shapes"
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
      "name": "layout",
      "path": [
        "ireko",
        "shapes",
        "layout"
      ],
      "description": "This function gives the layout of `input`, as `layout` of `ireko` does.",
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
    }
  ],
  "exempt": [],
  "others": {
    "classes": [],
    "values": 0,
    "types": 0
  }
};
