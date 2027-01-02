// The manifest of ireko 0.4.3, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "ireko",
  "version": "0.4.3",
  "entry": "./svg",
  "namespace": [
    "ireko",
    "svg"
  ],
  "$defs": {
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
    "SvgOptions": {
      "type": "object",
      "properties": {
        "theme": {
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
          "description": "The colors and the fonts. The values replace the values of `lightTheme`."
        },
        "padding": {
          "type": "number",
          "description": "The space around the layout, in pixels. The default is 16."
        },
        "title": {
          "type": "string",
          "description": "The title of the document, for assistive technology."
        },
        "labels": {
          "type": "boolean",
          "description": "If false, the export has no labels. The default is true."
        },
        "background": {
          "type": "boolean",
          "description": "If false, the export has no background rectangle. The default is true."
        },
        "arrows": {
          "type": "boolean",
          "description": "If true, each edge has an arrowhead at its target. The default is false."
        },
        "dashes": {
          "type": "boolean",
          "description": "If false, the extra edges have solid lines, as the tree edges. The default is true: the extra edges have dashes."
        }
      }
    }
  },
  "procedures": [
    {
      "name": "toSVG",
      "path": [
        "ireko",
        "svg",
        "toSVG"
      ],
      "description": "This function gives the layout as a standalone SVG document.",
      "params": [
        "layout",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "layout": {
            "$ref": "#/$defs/Layout"
          },
          "options": {
            "$ref": "#/$defs/SvgOptions"
          }
        },
        "required": [
          "layout"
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
  "exempt": [
    {
      "name": "isContainer",
      "reason": "overlay",
      "detail": "The procedure ireko.render.isContainer covers it: the two entries export one function."
    },
    {
      "name": "mountSvg",
      "reason": "input-not-json",
      "detail": "container.offsetParent.attributes: an object with the method getNamedItem"
    },
    {
      "name": "svgSurface",
      "reason": "input-not-json",
      "detail": "host.offsetParent.attributes: an object with the method getNamedItem"
    }
  ],
  "others": {
    "classes": [],
    "values": 0,
    "types": 3
  }
};
