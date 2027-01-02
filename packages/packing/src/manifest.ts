// The manifest of @mark1russell7/packing 0.20.0, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/packing",
  "version": "0.20.0",
  "entry": ".",
  "namespace": [
    "packing"
  ],
  "$defs": {
    "AnchorMeasures": {
      "type": "object",
      "properties": {
        "pack.anchor.mean": {
          "type": "number"
        },
        "pack.anchor.max": {
          "type": "number"
        },
        "pack.anchor.moved": {
          "type": "number"
        },
        "pack.anchor.gain": {
          "type": "number"
        },
        "pack.anchor.settled": {
          "type": "number"
        }
      },
      "required": [
        "pack.anchor.mean",
        "pack.anchor.max",
        "pack.anchor.moved",
        "pack.anchor.gain",
        "pack.anchor.settled"
      ]
    },
    "AnchorSide": {
      "enum": [
        "bottom",
        "left",
        "right",
        "top"
      ]
    },
    "AnchorStability": {
      "type": "object",
      "properties": {
        "measures": {
          "$ref": "#/$defs/AnchorMeasures"
        },
        "gains": {
          "type": "array",
          "items": {
            "type": "number"
          }
        }
      },
      "required": [
        "measures",
        "gains"
      ]
    },
    "AnchorStabilityOptions": {
      "type": "object",
      "properties": {
        "seed": {
          "type": "number",
          "description": "The seed of each pack. The default is 0."
        },
        "steps": {
          "type": "number",
          "description": "The count of the steps of the loop, `k`. The default is `ANCHOR_STEPS`."
        },
        "gainLimit": {
          "type": "number",
          "description": "The largest gain of a step of a loop that settles. The default is `ANCHOR_GAIN_LIMIT`."
        }
      }
    },
    "AnchorStep": {
      "type": "object",
      "properties": {
        "dx": {
          "type": "number"
        },
        "dy": {
          "type": "number"
        }
      },
      "required": [
        "dx",
        "dy"
      ]
    },
    "AnchorStrategy": {
      "type": "object",
      "properties": {
        "strategy": {
          "type": "string"
        },
        "options": {}
      },
      "required": [
        "strategy"
      ]
    },
    "BeamOptions": {
      "type": "object",
      "properties": {
        "width": {
          "type": "number",
          "description": "The count of the states that each level keeps, and the count of the children of a state. It is a whole number of 1 or more. The default is `BEAM_WIDTH`."
        }
      }
    },
    "BeamResult": {
      "type": "object",
      "properties": {
        "output": {
          "$ref": "#/$defs/PackOutput",
          "description": "The best layout of the search. Each item has a place, and each item keeps its turn."
        },
        "height": {
          "type": "number",
          "description": "The height of `output`."
        },
        "completions": {
          "type": "number",
          "description": "The count of the greedy completions. The same input and width give the same count on each machine."
        }
      },
      "required": [
        "output",
        "height",
        "completions"
      ]
    },
    "BinaryHeightOptions": {
      "type": "object",
      "properties": {
        "trials": {
          "type": "number",
          "description": "The count of the decoded orders at one height. It is a whole number of 1 or more. The default is 256."
        },
        "seed": {
          "type": "number",
          "description": "The seed of the random stream. The default is 0."
        },
        "precision": {
          "type": "number",
          "description": "The search stops when the height minus the bottom of the range is at most this value. It is above 0. The default is 0.5."
        }
      }
    },
    "BinaryHeightResult": {
      "type": "object",
      "properties": {
        "output": {
          "$ref": "#/$defs/PackOutput",
          "description": "The layout of the height `height`, with each item placed."
        },
        "height": {
          "type": "number",
          "description": "The height of `output`. No proof comes with it: a failed search at a height does not show that no layout exists."
        },
        "firstHeight": {
          "type": "number",
          "description": "The height of the best first layout, before the search."
        },
        "steps": {
          "type": "number",
          "description": "The count of the heights that the search tried."
        },
        "decoded": {
          "type": "number",
          "description": "The count of the decoded orders, over all heights."
        }
      },
      "required": [
        "output",
        "height",
        "firstHeight",
        "steps",
        "decoded"
      ]
    },
    "BoundKind": {
      "enum": [
        "hull.area",
        "hull.extent",
        "hull.margin",
        "placed.free",
        "strip.area",
        "strip.margin",
        "strip.mmv",
        "strip.tallest"
      ]
    },
    "BoundMeasures": {
      "type": "object",
      "properties": {
        "pack.bound": {
          "type": "number",
          "description": "The bound of the objective of the cell."
        },
        "pack.bound.kind": {
          "type": "number",
          "description": "The code of the kind of the bound: its index in `BOUND_KINDS`."
        },
        "pack.gap": {
          "type": "number",
          "description": "The share of the bound that the result misses, from 0 to 1 (`boundShare`). The value 0 tells that the result is the best possible."
        }
      }
    },
    "BoundObjective": {
      "enum": [
        "area",
        "height",
        "placed",
        "width"
      ]
    },
    "BoundOptions": {
      "type": "object",
      "properties": {
        "tolerance": {
          "type": "number",
          "description": "The overlap tolerance of the hard rules. Two boxes can overlap by this value on one axis. Each bound subtracts the room that this overlap gives. The default is `DEFAULT_TOLERANCE.overlap`."
        }
      }
    },
    "Cell": {
      "type": "object",
      "properties": {
        "containerSize": {
          "enum": [
            "fixed",
            "freeArea",
            "freeAspect",
            "freeHeight",
            "freeWidth"
          ]
        },
        "containerShape": {
          "enum": [
            "circle",
            "convex",
            "ellipse",
            "holes",
            "polygon",
            "rect"
          ]
        },
        "obstacleMove": {
          "enum": [
            "costly",
            "fixed",
            "free"
          ]
        },
        "itemShape": {
          "enum": [
            "circle",
            "free",
            "mixed",
            "polygon",
            "rect"
          ]
        },
        "rotation": {
          "enum": [
            "any",
            "none",
            "quarter"
          ]
        },
        "order": {
          "enum": [
            "free",
            "hard",
            "soft"
          ]
        },
        "groups": {
          "enum": [
            "flat",
            "nested",
            "none"
          ]
        }
      },
      "required": [
        "containerSize",
        "containerShape",
        "itemShape",
        "rotation",
        "order",
        "groups"
      ]
    },
    "ChangeMeasures": {
      "type": "object",
      "properties": {
        "pack.stability.moved": {
          "type": "number"
        },
        "pack.stability.mean": {
          "type": "number"
        },
        "pack.stability.q95": {
          "type": "number"
        },
        "pack.stability.procrustes": {
          "type": "number",
          "description": "The move of `procrustesOf` of the contract in `W`, divided by the change share with `perChange` (roadmap item k123)."
        }
      },
      "required": [
        "pack.stability.moved",
        "pack.stability.mean",
        "pack.stability.q95",
        "pack.stability.procrustes"
      ]
    },
    "ColumnBalance": {
      "type": "object",
      "properties": {
        "heights": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The height of each column from the left. A column with no box has the height 0."
        },
        "balance": {
          "type": "number",
          "description": "The tallest height minus the shortest height, divided by the tallest height. This is `pack.columnBalance` of the catalog. 0 is level."
        }
      },
      "required": [
        "heights",
        "balance"
      ]
    },
    "ColumnReading": {
      "type": "object",
      "properties": {
        "inversions": {
          "type": "number",
          "description": "The count of the pairs of boxes that the visual order reverses."
        },
        "inversionShare": {
          "type": "number",
          "description": "`inversions` divided by the count of the pairs. 0 is the input order, and 1 is the reverse order."
        },
        "footrule": {
          "type": "number",
          "description": "The sum, over the boxes, of the distance between the input position and the visual position."
        },
        "footruleShare": {
          "type": "number",
          "description": "`footrule` divided by its largest value. 0 is the input order, and 1 is the reverse order."
        },
        "largestMove": {
          "type": "number",
          "description": "The largest distance of one box between its input position and its visual position."
        }
      },
      "required": [
        "inversions",
        "inversionShare",
        "footrule",
        "footruleShare",
        "largestMove"
      ]
    },
    "ContainerTest": {
      "type": "object",
      "properties": {
        "exactContainer": {
          "type": "boolean",
          "description": "With `true`, a box of a shaped container with the size `fixed` must stay inside the shape, not only inside its bounding box. A circle in a circle container is tested by distance. The default is `true` since 0.4.0. With `false`, only the bounding box counts."
        }
      }
    },
    "Corpus": {
      "type": "object",
      "properties": {
        "manifest": {
          "$ref": "#/$defs/CorpusManifest"
        },
        "inputs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/GeneratedInput"
          }
        }
      },
      "required": [
        "manifest",
        "inputs"
      ]
    },
    "CorpusCell": {
      "type": "object",
      "properties": {
        "obstacles": {
          "$ref": "#/$defs/ObstacleLayout"
        },
        "sizes": {
          "$ref": "#/$defs/SizeDistribution"
        },
        "count": {
          "$ref": "#/$defs/CountScale"
        },
        "mode": {
          "enum": [
            "incremental",
            "offline",
            "online"
          ]
        },
        "containerSize": {
          "enum": [
            "fixed",
            "freeArea",
            "freeAspect",
            "freeHeight",
            "freeWidth"
          ]
        },
        "containerShape": {
          "enum": [
            "circle",
            "convex",
            "ellipse",
            "holes",
            "polygon",
            "rect"
          ]
        },
        "obstacleMove": {
          "enum": [
            "costly",
            "fixed",
            "free"
          ]
        },
        "itemShape": {
          "enum": [
            "circle",
            "free",
            "mixed",
            "polygon",
            "rect"
          ]
        },
        "rotation": {
          "enum": [
            "any",
            "none",
            "quarter"
          ]
        },
        "order": {
          "enum": [
            "free",
            "hard",
            "soft"
          ]
        },
        "groups": {
          "enum": [
            "flat",
            "nested",
            "none"
          ]
        }
      },
      "required": [
        "obstacles",
        "sizes",
        "count",
        "mode",
        "containerSize",
        "containerShape",
        "itemShape",
        "rotation",
        "order",
        "groups"
      ]
    },
    "CorpusEntry": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "hash": {
          "type": "string"
        },
        "cell": {
          "$ref": "#/$defs/CorpusCell"
        }
      },
      "required": [
        "id",
        "hash",
        "cell"
      ]
    },
    "CorpusManifest": {
      "type": "object",
      "properties": {
        "schema": {
          "const": "layout-corpus/1"
        },
        "corpus": {
          "type": "string",
          "description": "The name of the corpus. Each input has it in `set`."
        },
        "specs": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "generator": {
                "type": "string"
              },
              "version": {
                "type": "number"
              },
              "params": {
                "$ref": "#/$defs/GeneratorParams"
              },
              "seeds": {
                "type": "array",
                "items": {
                  "type": "number"
                }
              }
            },
            "required": [
              "generator",
              "version",
              "params",
              "seeds"
            ]
          },
          "description": "The specs, each with its version and its full parameters."
        },
        "inputs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/CorpusEntry"
          }
        }
      },
      "required": [
        "schema",
        "corpus",
        "specs",
        "inputs"
      ]
    },
    "CorpusSpec": {
      "type": "object",
      "properties": {
        "generator": {
          "type": "string",
          "description": "The name of the generator."
        },
        "version": {
          "type": "number",
          "description": "The version of the generator. Without it, the spec uses the first version of the name. A version that the package does not have is an error."
        },
        "params": {
          "$ref": "#/$defs/GeneratorParams",
          "description": "The parameters over the defaults of the generator."
        },
        "seeds": {
          "type": "array",
          "items": {
            "type": "number"
          }
        }
      },
      "required": [
        "generator",
        "seeds"
      ]
    },
    "CountScale": {
      "enum": [
        "1",
        "10",
        "100",
        "10k",
        "1k"
      ]
    },
    "CutPiece": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "x": {
          "type": "number"
        },
        "y": {
          "type": "number"
        },
        "w": {
          "type": "number"
        },
        "h": {
          "type": "number"
        }
      },
      "required": [
        "id",
        "x",
        "y",
        "w",
        "h"
      ]
    },
    "Direction": {
      "enum": [
        "higher",
        "lower"
      ]
    },
    "ExactStripOptions": {
      "type": "object",
      "properties": {
        "nodeLimit": {
          "type": "number",
          "description": "The largest count of search nodes, over all heights. It is a whole number of 1 or more. The default is `EXACT_STRIP_NODE_LIMIT`."
        }
      }
    },
    "ExactStripResult": {
      "type": "object",
      "properties": {
        "status": {
          "enum": [
            "limit",
            "optimal"
          ],
          "description": "The value `optimal` tells that no layout is lower than `height`. The value `limit` tells that the node limit stopped the search."
        },
        "proof": {
          "enum": [
            null,
            "bound",
            "exhausted"
          ],
          "description": "The reason for `optimal`: `height` meets the k51 bound, or the search exhausted each lower height. The value is `null` for `limit`."
        },
        "height": {
          "type": "number",
          "description": "The height of `output`: the best height that the search has. Only `optimal` makes it the optimum."
        },
        "lowerBound": {
          "type": "number",
          "description": "A proved lower bound of the optimum. It equals `height` for `optimal`, and it is below `height` for `limit`."
        },
        "output": {
          "$ref": "#/$defs/PackOutput",
          "description": "The layout of the height `height`, with each item placed."
        },
        "nodes": {
          "type": "number",
          "description": "The count of the search nodes. The same input and limit give the same count on each machine."
        }
      },
      "required": [
        "status",
        "proof",
        "height",
        "lowerBound",
        "output",
        "nodes"
      ]
    },
    "FrameBox": {
      "type": "object",
      "properties": {
        "turn": {
          "enum": [
            0,
            90
          ]
        },
        "presence": {
          "type": "number",
          "description": "The visible share of the box, from 0 (not visible) to 1 (fully visible)."
        },
        "state": {
          "enum": [
            "enter",
            "leave",
            "stay"
          ]
        },
        "id": {
          "type": "string"
        },
        "x": {
          "type": "number"
        },
        "y": {
          "type": "number"
        },
        "w": {
          "type": "number"
        },
        "h": {
          "type": "number"
        }
      },
      "required": [
        "presence",
        "state",
        "id",
        "x",
        "y",
        "w",
        "h"
      ]
    },
    "GeneratedInput": {
      "type": "object",
      "properties": {
        "set": {
          "type": "string"
        },
        "family": {
          "type": "string"
        },
        "seed": {
          "type": "number"
        },
        "source": {
          "type": "string",
          "description": "The origin: `made-up`, `published:<set>` or `known-best:<construction>`."
        },
        "generator": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/GeneratorStamp"
            }
          ],
          "description": "The generator of a generated input. A hand-made or published input has `null`."
        },
        "container": {
          "$ref": "#/$defs/LayoutContainer",
          "description": "A router input can have no container."
        },
        "edges": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LayoutEdge"
          }
        },
        "hash": {
          "type": "string",
          "description": "The first 16 hex characters of the SHA-256 of the canonical form of the other fields."
        },
        "known": {
          "$ref": "#/$defs/KnownBest",
          "description": "The known best value of an input of `known-best:<construction>`. The other inputs do not have this field."
        },
        "schema": {
          "const": "layout-input/1"
        },
        "id": {
          "type": "string"
        },
        "steps": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LayoutGenerator"
          },
          "description": "The steps that changed the input after its generator, in their order. `edgeStep` adds one."
        },
        "cell": {
          "$ref": "#/$defs/LayoutCell"
        },
        "step": {
          "type": "number",
          "description": "The place of the input in a sequence of changes."
        },
        "gap": {
          "type": "number",
          "description": "The free space between two boxes with their margins. Routes use it."
        },
        "pairGaps": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PairGap"
          },
          "description": "The distances of some pairs of boxes. An entry replaces the margins and the `gap` for its pair. `canonicalInput` sorts the list."
        },
        "boxes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LayoutBox"
          }
        },
        "obstacles": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Obstacle"
          }
        },
        "base": {
          "type": "string",
          "description": "A variant names its base input and its change. With `packed`, the variant is the packed output of its base input: the router routes the positions of that pack."
        },
        "change": {
          "enum": [
            "add",
            "packed",
            "remove",
            "reorder",
            "resize"
          ]
        },
        "invalidated": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The fields that a corpus registry removed, because a dimension value made them wrong (`CorpusDimension.invalidates`). The names are sorted. An input with no removed field has no `invalidated`."
        }
      },
      "required": [
        "set",
        "family",
        "seed",
        "source",
        "generator",
        "container",
        "edges",
        "hash",
        "schema",
        "id",
        "boxes"
      ]
    },
    "GeneratorParams": {
      "type": "object",
      "properties": {},
      "additionalProperties": {
        "anyOf": [
          {
            "type": "string"
          },
          {
            "type": "number"
          }
        ]
      }
    },
    "GeneratorStamp": {
      "type": "object",
      "properties": {
        "params": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "number"
              }
            ]
          }
        },
        "name": {
          "type": "string"
        },
        "version": {
          "type": "number"
        },
        "seed": {
          "type": "number"
        }
      },
      "required": [
        "params",
        "name",
        "version",
        "seed"
      ]
    },
    "GridFlowOptions": {
      "type": "object",
      "properties": {
        "rowHeight": {
          "type": "number",
          "description": "The height of each row, as `grid-auto-rows` gives it. The default is the tallest box with its margins."
        },
        "columns": {
          "type": "number",
          "description": "The count of the columns: a whole number of 1 or more."
        },
        "columnWidth": {
          "type": "number",
          "description": "The width of each column. The default is the widest box with its margins. A box that is wider is a `RangeError`."
        }
      },
      "required": [
        "columns"
      ]
    },
    "GridLanesOptions": {
      "type": "object",
      "properties": {
        "fitTolerance": {
          "type": "number",
          "description": "The tie threshold, as `fit-tolerance` gives it, in the units of the input. Two lines tie when a top is at most this distance below the lowest top. The default is 0. With `Infinity`, the boxes go to the columns in strict order."
        },
        "columns": {
          "type": "number",
          "description": "The count of the columns: a whole number of 1 or more."
        },
        "columnWidth": {
          "type": "number",
          "description": "The width of each column. The default is the widest box with its margins. A box that is wider is a `RangeError`."
        }
      },
      "required": [
        "columns"
      ]
    },
    "ItemOrder": {
      "enum": [
        "area-desc",
        "diagonal-desc",
        "graph-bfs",
        "height-asc",
        "height-desc",
        "input",
        "long-side-desc",
        "perimeter-desc",
        "ratio-desc",
        "short-side-desc",
        "side-diff-desc",
        "width-desc"
      ]
    },
    "KnownBest": {
      "type": "object",
      "properties": {
        "kind": {
          "enum": [
            "bound",
            "optimum"
          ]
        },
        "area": {
          "type": "number"
        },
        "height": {
          "type": "number"
        },
        "source": {
          "type": "string",
          "description": "The source of the value: the construction of the generator, or a source of `docs/research/CATALOG.md`."
        }
      },
      "required": [
        "kind",
        "area",
        "source"
      ]
    },
    "LadderAxis": {
      "enum": [
        "count",
        "ratio"
      ]
    },
    "LayoutBox": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "w": {
          "type": "number"
        },
        "h": {
          "type": "number"
        },
        "x": {
          "type": "number",
          "description": "The packer writes the position. The router reads it."
        },
        "y": {
          "type": "number"
        },
        "locked": {
          "type": "boolean",
          "description": "A locked box keeps `x` and `y`. The packer reads it as an obstacle."
        },
        "rank": {
          "type": "number",
          "description": "The reading order. Without it, the order of the array is the rank."
        },
        "parent": {
          "type": "string"
        },
        "group": {
          "type": "string"
        },
        "shape": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "circle"
                },
                "cx": {
                  "type": "number"
                },
                "cy": {
                  "type": "number"
                },
                "r": {
                  "type": "number"
                }
              },
              "required": [
                "kind",
                "cx",
                "cy",
                "r"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "ellipse"
                },
                "cx": {
                  "type": "number"
                },
                "cy": {
                  "type": "number"
                },
                "rx": {
                  "type": "number"
                },
                "ry": {
                  "type": "number"
                }
              },
              "required": [
                "kind",
                "cx",
                "cy",
                "rx",
                "ry"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "polygon"
                },
                "points": {
                  "type": "array",
                  "items": {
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
                },
                "holes": {
                  "type": "array",
                  "items": {
                    "type": "array",
                    "items": {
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
                  }
                }
              },
              "required": [
                "kind",
                "points"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "rect"
                },
                "x": {
                  "type": "number"
                },
                "y": {
                  "type": "number"
                },
                "w": {
                  "type": "number"
                },
                "h": {
                  "type": "number"
                }
              },
              "required": [
                "kind",
                "x",
                "y",
                "w",
                "h"
              ]
            }
          ],
          "description": "A region relative to the origin of the box. Without it, the box is the rectangle `w` by `h`."
        },
        "shapeKind": {
          "enum": [
            "circle",
            "free",
            "polygon",
            "rect"
          ],
          "description": "The shape kind of the box (`docs/SHAPES.md`). Without it, `shapeKindOf` gives the kind of `shape`, or `rect` without a shape. The kind `free` tells that the contract knows only the bounding box `w` by `h`."
        },
        "ports": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Port"
          }
        },
        "margin": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "$ref": "#/$defs/Sides"
            }
          ],
          "description": "A ring around the box. No other box enters it. Only a route from a port of the box enters it, at a right angle."
        },
        "turnable": {
          "type": "boolean",
          "description": "The packer can turn the box by 90 degrees. The output has the turned box and ports."
        },
        "resize": {
          "$ref": "#/$defs/Resize",
          "description": "The packer can give the box another size in these bounds. The placement has the new size. Only a `rect` box without a shape can have it."
        },
        "data": {
          "type": "object",
          "properties": {},
          "additionalProperties": {},
          "description": "The free data of the node. The grouping rule `keys` of `highways` reads `data.group`."
        }
      },
      "required": [
        "id",
        "w",
        "h"
      ]
    },
    "LayoutCell": {
      "type": "object",
      "properties": {
        "containerSize": {
          "enum": [
            "fixed",
            "freeArea",
            "freeAspect",
            "freeHeight",
            "freeWidth"
          ]
        },
        "containerShape": {
          "enum": [
            "circle",
            "convex",
            "ellipse",
            "holes",
            "polygon",
            "rect"
          ]
        },
        "obstacles": {
          "enum": [
            "center",
            "corridors",
            "edge",
            "none",
            "scattered",
            "touching",
            "wall"
          ]
        },
        "sizes": {
          "enum": [
            "bimodal",
            "extremeAspect",
            "heavyTail",
            "identical",
            "nearIdentical",
            "uniform"
          ]
        },
        "count": {
          "enum": [
            "1",
            "10",
            "100",
            "10k",
            "1k"
          ]
        },
        "mode": {
          "enum": [
            "incremental",
            "offline",
            "online"
          ]
        },
        "edgeDensity": {
          "enum": [
            "dense",
            "medium",
            "sparse"
          ]
        },
        "edgeShape": {
          "enum": [
            "bundled",
            "clustered",
            "hubChain",
            "longRange",
            "random",
            "tree"
          ]
        },
        "groups": {
          "enum": [
            "flat",
            "nested",
            "none"
          ]
        },
        "ports": {
          "enum": [
            "fixed",
            "free",
            "sides"
          ]
        },
        "itemShape": {
          "enum": [
            "circle",
            "free",
            "mixed",
            "polygon",
            "rect"
          ],
          "description": "The shape kinds of the boxes: one kind, or `mixed` for more kinds. Without it, each box is a `rect`. `itemShapeOf` gives the value."
        }
      }
    },
    "LayoutContainer": {
      "type": "object",
      "properties": {
        "w": {
          "type": "number"
        },
        "h": {
          "type": "number"
        },
        "fixed": {
          "enum": [
            "height",
            "none",
            "size",
            "width"
          ]
        },
        "aspect": {
          "type": "number",
          "description": "The target aspect: the width divided by the height. The default is 1."
        },
        "aspectWeight": {
          "type": "number",
          "description": "The weight of the aspect error in the objective. 0 gives the least area. The default is 1."
        },
        "shape": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "circle"
                },
                "cx": {
                  "type": "number"
                },
                "cy": {
                  "type": "number"
                },
                "r": {
                  "type": "number"
                }
              },
              "required": [
                "kind",
                "cx",
                "cy",
                "r"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "ellipse"
                },
                "cx": {
                  "type": "number"
                },
                "cy": {
                  "type": "number"
                },
                "rx": {
                  "type": "number"
                },
                "ry": {
                  "type": "number"
                }
              },
              "required": [
                "kind",
                "cx",
                "cy",
                "rx",
                "ry"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "polygon"
                },
                "points": {
                  "type": "array",
                  "items": {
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
                },
                "holes": {
                  "type": "array",
                  "items": {
                    "type": "array",
                    "items": {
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
                  }
                }
              },
              "required": [
                "kind",
                "points"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "rect"
                },
                "x": {
                  "type": "number"
                },
                "y": {
                  "type": "number"
                },
                "w": {
                  "type": "number"
                },
                "h": {
                  "type": "number"
                }
              },
              "required": [
                "kind",
                "x",
                "y",
                "w",
                "h"
              ]
            }
          ],
          "description": "The shape. Without it, the container is the rectangle from 0, 0 to `w`, `h`."
        },
        "inset": {
          "type": "number",
          "description": "The space between the border and the boxes with their margins."
        }
      },
      "required": [
        "fixed"
      ]
    },
    "LayoutEdge": {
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
        "sourcePort": {
          "type": "string"
        },
        "targetPort": {
          "type": "string"
        },
        "data": {
          "type": "object",
          "properties": {},
          "additionalProperties": {}
        }
      },
      "required": [
        "id",
        "source",
        "target"
      ]
    },
    "LayoutFrame": {
      "type": "object",
      "properties": {
        "schema": {
          "const": "layout-frame/1"
        },
        "boxes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/FrameBox"
          }
        }
      },
      "required": [
        "schema",
        "boxes"
      ]
    },
    "LayoutGenerator": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "version": {
          "type": "number"
        },
        "params": {
          "type": "object",
          "properties": {},
          "additionalProperties": {}
        },
        "seed": {
          "type": "number"
        }
      },
      "required": [
        "name",
        "version",
        "params",
        "seed"
      ]
    },
    "LayoutInput": {
      "type": "object",
      "properties": {
        "schema": {
          "const": "layout-input/1"
        },
        "id": {
          "type": "string"
        },
        "set": {
          "type": "string"
        },
        "family": {
          "type": "string"
        },
        "seed": {
          "type": "number"
        },
        "source": {
          "type": "string",
          "description": "The origin: `made-up`, `published:<set>` or `known-best:<construction>`."
        },
        "hash": {
          "type": "string",
          "description": "The first 16 hex characters of the SHA-256 of the canonical file without this field."
        },
        "generator": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/LayoutGenerator"
            }
          ],
          "description": "The generator of the input. `null` or no value tells that a person made the input."
        },
        "steps": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LayoutGenerator"
          },
          "description": "The steps that changed the input after its generator, in their order. `edgeStep` adds one."
        },
        "cell": {
          "$ref": "#/$defs/LayoutCell"
        },
        "step": {
          "type": "number",
          "description": "The place of the input in a sequence of changes."
        },
        "container": {
          "$ref": "#/$defs/LayoutContainer",
          "description": "A router input can have no container."
        },
        "gap": {
          "type": "number",
          "description": "The free space between two boxes with their margins. Routes use it."
        },
        "pairGaps": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PairGap"
          },
          "description": "The distances of some pairs of boxes. An entry replaces the margins and the `gap` for its pair. `canonicalInput` sorts the list."
        },
        "boxes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LayoutBox"
          }
        },
        "edges": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LayoutEdge"
          }
        },
        "obstacles": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Obstacle"
          }
        },
        "base": {
          "type": "string",
          "description": "A variant names its base input and its change. With `packed`, the variant is the packed output of its base input: the router routes the positions of that pack."
        },
        "change": {
          "enum": [
            "add",
            "packed",
            "remove",
            "reorder",
            "resize"
          ]
        },
        "invalidated": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The fields that a corpus registry removed, because a dimension value made them wrong (`CorpusDimension.invalidates`). The names are sorted. An input with no removed field has no `invalidated`."
        }
      },
      "required": [
        "schema",
        "id",
        "boxes"
      ]
    },
    "LayoutMeasures": {
      "type": "object",
      "properties": {
        "pack.area": {
          "type": "number"
        },
        "pack.fill": {
          "type": "number"
        },
        "pack.shapeFill": {
          "type": "number",
          "description": "The area of the shapes of the boxes divided by the area of the hull. A box of the kind `free` counts with its bounding box. Thus with a `free` box, the value is an upper bound of the true share. For a list of only `rect` boxes, it is equal to `pack.fill`."
        },
        "pack.whitespace": {
          "type": "number"
        },
        "pack.aspect": {
          "type": "number"
        },
        "pack.aspectError": {
          "type": "number"
        },
        "pack.order.inversions": {
          "type": "number"
        },
        "pack.order.breaks": {
          "type": "number"
        },
        "pack.raggedness": {
          "type": "number"
        },
        "pack.overflow": {
          "type": "number"
        },
        "pack.overflow.rate": {
          "type": "number"
        },
        "pack.overflow.area": {
          "type": "number"
        },
        "pack.overflow.forced": {
          "type": "number"
        },
        "pack.overflow.forcedArea": {
          "type": "number",
          "description": "The tight lower bound of `pack.overflow.area`. `docs/MEASURES.md` defines it."
        },
        "pack.overflow.excess": {
          "type": "number"
        },
        "pack.overflow.forcedAreaMin": {
          "type": "number",
          "description": "This measure is an alias of `pack.overflow.forcedArea`, with the same value."
        },
        "pack.overflow.excessArea": {
          "type": "number",
          "description": "The overflow area above its bound: `pack.overflow.area` less `pack.overflow.forcedArea`."
        },
        "pack.search.widths": {
          "type": "number"
        },
        "pack.search.ms": {
          "type": "number"
        },
        "pack.balance.gapCv": {
          "type": "number",
          "description": "The balance of the layout (roadmap item k123): `balanceOf` of the contract on the placed boxes and the container."
        },
        "pack.balance.gapMean": {
          "type": "number",
          "description": "The mean of the gaps to the nearest box, in layout units. It has no better side, so its role is `diagnostic`."
        },
        "pack.balance.centroidOffset": {
          "type": "number"
        },
        "pack.balance.side.top": {
          "type": "number"
        },
        "pack.balance.side.right": {
          "type": "number"
        },
        "pack.balance.side.bottom": {
          "type": "number"
        },
        "pack.balance.side.left": {
          "type": "number"
        },
        "pack.balance.sideRange": {
          "type": "number"
        }
      },
      "required": [
        "pack.area",
        "pack.fill",
        "pack.shapeFill",
        "pack.whitespace",
        "pack.aspect",
        "pack.aspectError",
        "pack.order.inversions",
        "pack.order.breaks",
        "pack.raggedness",
        "pack.overflow",
        "pack.overflow.rate",
        "pack.overflow.area",
        "pack.overflow.forced",
        "pack.overflow.forcedArea",
        "pack.overflow.excess",
        "pack.overflow.forcedAreaMin",
        "pack.overflow.excessArea",
        "pack.search.widths",
        "pack.search.ms",
        "pack.balance.gapCv",
        "pack.balance.gapMean",
        "pack.balance.centroidOffset",
        "pack.balance.side.top",
        "pack.balance.side.right",
        "pack.balance.side.bottom",
        "pack.balance.side.left",
        "pack.balance.sideRange"
      ]
    },
    "LegalizeOptions": {
      "type": "object",
      "properties": {
        "placeRow": {
          "type": "boolean",
          "description": "With `false`, a placed box does not move in its row: the arm Tetris of Hill 2002. The default is `true`."
        }
      }
    },
    "MasonryOptions": {
      "type": "object",
      "properties": {
        "columns": {
          "type": "number",
          "description": "The count of the columns: a whole number of 1 or more."
        },
        "columnWidth": {
          "type": "number",
          "description": "The width of each column. The default is the widest box with its margins. A box that is wider is a `RangeError`."
        }
      },
      "required": [
        "columns"
      ]
    },
    "MeasureOptions": {
      "type": "object",
      "properties": {
        "rowTolerance": {
          "type": "number",
          "description": "A box joins a row when its top is this close to the top of the first box of the row. The rows give `pack.raggedness`. The default is half the median height of the boxes."
        }
      }
    },
    "NearRectsOptions": {
      "type": "object",
      "properties": {
        "cell": {
          "type": "number",
          "description": "The side of a grid cell. The function rounds it down with `rasterCell`. The default is the default of `packRasterNofit`."
        },
        "rounds": {
          "type": "number",
          "description": "The count of the join rounds. Each round halves the groups at most, so a group has at most `2 ** rounds` shapes. The default is 2."
        },
        "seed": {
          "type": "number",
          "description": "The seed of the member. The default is 0."
        }
      }
    },
    "ObjectiveBound": {
      "type": "object",
      "properties": {
        "objective": {
          "$ref": "#/$defs/BoundObjective",
          "description": "The objective of the cell of the input."
        },
        "sense": {
          "enum": [
            "lower",
            "upper"
          ],
          "description": "The value `lower` tells that no result is below `value`, and lower results are better. The value `upper` tells that no result is above `value`, and higher results are better."
        },
        "value": {
          "type": "number",
          "description": "The bound: the strongest of `parts`."
        },
        "kind": {
          "$ref": "#/$defs/BoundKind",
          "description": "The kind of the strongest bound. A tie goes to the first kind of `BOUND_KINDS`."
        },
        "parts": {
          "type": "object",
          "properties": {
            "strip.area": {
              "type": "number"
            },
            "strip.tallest": {
              "type": "number"
            },
            "strip.mmv": {
              "type": "number"
            },
            "strip.margin": {
              "type": "number"
            },
            "hull.area": {
              "type": "number"
            },
            "hull.extent": {
              "type": "number"
            },
            "hull.margin": {
              "type": "number"
            },
            "placed.free": {
              "type": "number"
            }
          },
          "description": "The value of each bound that the cell has, by kind."
        },
        "items": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the items that the bound counts. A result compares with the bound only when it places each of them."
        },
        "overflow": {
          "type": "number",
          "description": "The least count of the items that no packer can place. It is a lower bound of `pack.overflow`."
        }
      },
      "required": [
        "objective",
        "sense",
        "value",
        "kind",
        "parts",
        "items",
        "overflow"
      ]
    },
    "Obstacle": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "region": {
          "$ref": "#/$defs/Region"
        },
        "move": {
          "type": "object",
          "properties": {
            "cost": {
              "type": "number"
            }
          },
          "required": [
            "cost"
          ]
        }
      },
      "required": [
        "id",
        "region"
      ]
    },
    "ObstacleLayout": {
      "enum": [
        "center",
        "corridors",
        "edge",
        "none",
        "scattered",
        "touching",
        "wall"
      ]
    },
    "PackHard": {
      "type": "object",
      "properties": {
        "no-overlap": {
          "type": "number"
        },
        "in-container": {
          "type": "number"
        },
        "locked-kept": {
          "type": "number"
        },
        "complete": {
          "type": "number"
        },
        "size-kept": {
          "type": "number",
          "description": "The count of the placements whose size or shape does not fit their box (`countResizeBreaks`). `packHard` gives it only when a box of the input has `resize` or a placement has `w`, `h` or `shape`. Thus the counts of the other inputs do not change."
        }
      },
      "required": [
        "no-overlap",
        "in-container",
        "locked-kept",
        "complete"
      ]
    },
    "PackInput": {
      "type": "object",
      "properties": {
        "container": {
          "$ref": "#/$defs/LayoutContainer"
        },
        "items": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LayoutBox"
          }
        },
        "obstacles": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Obstacle"
          }
        },
        "gap": {
          "type": "number"
        },
        "pairGaps": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PairGap"
          }
        },
        "links": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PackLink"
          },
          "description": "The links between the items. An input without `links` has no graph, and the links have no effect on an order that does not read them."
        }
      },
      "required": [
        "container",
        "items"
      ]
    },
    "PackLink": {
      "type": "object",
      "properties": {
        "a": {
          "type": "number"
        },
        "b": {
          "type": "number"
        },
        "weight": {
          "type": "number"
        }
      },
      "required": [
        "a",
        "b"
      ]
    },
    "PackOutput": {
      "type": "object",
      "properties": {
        "placements": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Placement"
          }
        },
        "overflow": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the items that the packer did not place."
        },
        "size": {
          "type": "object",
          "properties": {
            "w": {
              "type": "number"
            },
            "h": {
              "type": "number"
            }
          },
          "required": [
            "w",
            "h"
          ],
          "description": "The size of the container after the pack. For a free size, the size that the search found."
        },
        "moved": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "id": {
                "type": "string"
              },
              "x": {
                "type": "number"
              },
              "y": {
                "type": "number"
              }
            },
            "required": [
              "id",
              "x",
              "y"
            ]
          },
          "description": "The new top-left corner of the bounding box of each obstacle that moved."
        },
        "trace": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/StageTrace"
          }
        }
      },
      "required": [
        "placements",
        "overflow",
        "size",
        "moved"
      ]
    },
    "PackRun": {
      "type": "object",
      "properties": {
        "start": {
          "anyOf": [
            {
              "$ref": "#/$defs/LayoutFrame"
            },
            {
              "$ref": "#/$defs/PackOutput"
            }
          ],
          "description": "The start: a frame or a previous output. It fills `PackContext.previous`. An engine of the mode `incremental` starts from it."
        },
        "onFrame": {
          "type": "object",
          "description": "The callback of the frames. One call of a pure procedure, as data, for the function FrameCallback. It reads each parameter as {\"$ref\": \"<name>\"}: frame, step.",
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
              "frame",
              "step"
            ],
            "inputs": [
              {
                "$ref": "#/$defs/LayoutFrame"
              },
              {
                "type": "number"
              }
            ],
            "output": {
              "const": "stop"
            },
            "undefinedForNull": true
          }
        }
      }
    },
    "PairGap": {
      "type": "object",
      "properties": {
        "a": {
          "type": "string"
        },
        "b": {
          "type": "string"
        },
        "gap": {
          "type": "number",
          "description": "The minimum distance between the two boxes, in units: a finite number of 0 or more."
        },
        "lanes": {
          "type": "number",
          "description": "The count of the channels that the gap has space for. It is information only: a whole number of 0 or more."
        }
      },
      "required": [
        "a",
        "b",
        "gap"
      ]
    },
    "ParamValue": {
      "anyOf": [
        {
          "type": "boolean"
        },
        {
          "type": "string"
        },
        {
          "type": "number"
        }
      ]
    },
    "PinnedInput": {
      "type": "object",
      "properties": {
        "input": {
          "$ref": "#/$defs/PackInput",
          "description": "The changed input, with each pinned item locked at its old place."
        },
        "pinned": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the pinned items, in the order of the input."
        }
      },
      "required": [
        "input",
        "pinned"
      ]
    },
    "Placement": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "x": {
          "type": "number"
        },
        "y": {
          "type": "number"
        },
        "turn": {
          "enum": [
            0,
            90
          ]
        },
        "w": {
          "type": "number"
        },
        "h": {
          "type": "number"
        },
        "shape": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "circle"
                },
                "cx": {
                  "type": "number"
                },
                "cy": {
                  "type": "number"
                },
                "r": {
                  "type": "number"
                }
              },
              "required": [
                "kind",
                "cx",
                "cy",
                "r"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "ellipse"
                },
                "cx": {
                  "type": "number"
                },
                "cy": {
                  "type": "number"
                },
                "rx": {
                  "type": "number"
                },
                "ry": {
                  "type": "number"
                }
              },
              "required": [
                "kind",
                "cx",
                "cy",
                "rx",
                "ry"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "polygon"
                },
                "points": {
                  "type": "array",
                  "items": {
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
                },
                "holes": {
                  "type": "array",
                  "items": {
                    "type": "array",
                    "items": {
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
                  }
                }
              },
              "required": [
                "kind",
                "points"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "rect"
                },
                "x": {
                  "type": "number"
                },
                "y": {
                  "type": "number"
                },
                "w": {
                  "type": "number"
                },
                "h": {
                  "type": "number"
                }
              },
              "required": [
                "kind",
                "x",
                "y",
                "w",
                "h"
              ]
            }
          ],
          "description": "The shape of the placed box, relative to its origin, as `LayoutBox.shape`. Only a box with `resize.reshape` can get it (`size-kept`). The shape stays inside the box: `w` by `h` of the placement, or of the box without them."
        }
      },
      "required": [
        "id",
        "x",
        "y"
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
    "Port": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "side": {
          "enum": [
            "bottom",
            "left",
            "right",
            "top"
          ]
        },
        "x": {
          "type": "number"
        },
        "y": {
          "type": "number"
        },
        "along": {
          "type": "number",
          "description": "The place of the port on its `side`: a fraction from 0 to 1, from the start of the side. The start of `left` and `right` is the top end. The start of `top` and `bottom` is the left end. It needs a `side`. A port with `along` has no `x` and no `y`."
        }
      },
      "required": [
        "id"
      ]
    },
    "PortfolioCell": {
      "type": "object",
      "properties": {
        "shape": {
          "enum": [
            "circle",
            "convex",
            "ellipse",
            "holes",
            "polygon",
            "rect"
          ]
        },
        "count": {
          "$ref": "#/$defs/CountScale",
          "description": "The band of the item count, as `countCell` gives it: `1`, `10`, `100`, `1k` or `10k`."
        },
        "spread": {
          "$ref": "#/$defs/SpreadBand"
        }
      },
      "required": [
        "shape",
        "count",
        "spread"
      ]
    },
    "PortfolioCellSets": {
      "type": "object",
      "properties": {
        "inputs": {
          "type": "number",
          "description": "The inputs of the cell in the training records"
        },
        "thin": {
          "type": "boolean",
          "description": "The value `true` when `inputs` is less than `THIN_INPUTS`. A thin cell has no sets. It uses the sets of its shape."
        },
        "sets": {
          "type": "object",
          "properties": {
            "1": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "2": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "3": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "1",
            "3",
            "2"
          ],
          "description": "The ids of the members of each set, in the order of the pick. A thin cell has none."
        },
        "train": {
          "type": "object",
          "properties": {
            "1": {
              "$ref": "#/$defs/PortfolioTrainScore"
            },
            "2": {
              "$ref": "#/$defs/PortfolioTrainScore"
            },
            "3": {
              "$ref": "#/$defs/PortfolioTrainScore"
            }
          },
          "required": [
            "1",
            "3",
            "2"
          ],
          "description": "The training score of each set"
        },
        "prefixMedianMs": {
          "type": "object",
          "properties": {
            "1": {
              "type": "number"
            },
            "2": {
              "type": "number"
            },
            "3": {
              "type": "number"
            }
          },
          "required": [
            "1",
            "3",
            "2"
          ],
          "description": "The median over the inputs of the summed member times of each prefix of the set of 3, in milliseconds. A missing record counts 0."
        },
        "defaultMembers": {
          "enum": [
            1,
            2,
            3
          ],
          "description": "The default member count: the largest prefix of the set of 3 with `prefixMedianMs` of `PORTFOLIO_FRAME_MS` or less, and 1 at least"
        }
      },
      "required": [
        "inputs",
        "thin"
      ]
    },
    "PortfolioEntry": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "strategy": {
          "type": "string",
          "description": "The id of a strategy of the registry"
        },
        "options": {
          "description": "The options of the member over the defaults of the strategy"
        }
      },
      "required": [
        "id",
        "strategy"
      ]
    },
    "PortfolioSetSource": {
      "enum": [
        "cell",
        "default",
        "shape"
      ]
    },
    "PortfolioSets": {
      "type": "object",
      "properties": {
        "source": {
          "type": "object",
          "properties": {
            "corpus": {
              "type": "string"
            },
            "run": {
              "type": "string"
            },
            "commit": {
              "type": "string"
            },
            "inputs": {
              "type": "number"
            },
            "frameMs": {
              "type": "number"
            }
          },
          "required": [
            "corpus",
            "run",
            "commit",
            "inputs",
            "frameMs"
          ],
          "description": "The run of the records: the corpus, the commit of the code and the id of the run of `bench.yml`. It also has the frame budget of the default counts."
        },
        "entries": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/PortfolioEntry"
          },
          "description": "The member of each id: a strategy of the registry with some options"
        },
        "all": {
          "$ref": "#/$defs/PortfolioCellSets",
          "description": "The sets of all the inputs. They are the fixed default of an input of an unknown shape."
        },
        "shapes": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/PortfolioCellSets"
          },
          "description": "The sets of each container shape. They are the fallback of a thin cell and of an unknown cell."
        },
        "cells": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/PortfolioCellSets"
          },
          "description": "The sets of each cell, by `cellKey`"
        }
      },
      "required": [
        "source",
        "entries",
        "all",
        "shapes",
        "cells"
      ]
    },
    "PortfolioTrainScore": {
      "type": "object",
      "properties": {
        "inputs": {
          "type": "number"
        },
        "hardRegret": {
          "type": "number",
          "description": "The mean of the hard breaks of the winner of the set less those of the oracle"
        },
        "excessAreaRegret": {
          "type": "number",
          "description": "The mean of `pack.overflow.excessArea` of the winner of the set less that of the oracle"
        },
        "fillRegret": {
          "type": "number",
          "description": "The mean of `pack.fill` of the oracle less that of the winner of the set"
        },
        "wins": {
          "type": "number",
          "description": "The inputs where the winner of the set is in the last kept list of the oracle"
        },
        "winShare": {
          "type": "number"
        },
        "msMean": {
          "type": "number",
          "description": "The mean of the summed times of the members on an input, in milliseconds"
        }
      },
      "required": [
        "inputs",
        "hardRegret",
        "excessAreaRegret",
        "fillRegret",
        "wins",
        "winShare",
        "msMean"
      ]
    },
    "RasterCover": {
      "type": "object",
      "properties": {
        "cell": {
          "type": "number",
          "description": "The side of a cell after `rasterCell`."
        },
        "col": {
          "type": "number",
          "description": "The grid column of the first column of the cover."
        },
        "row": {
          "type": "number",
          "description": "The grid row of the first row of the cover."
        },
        "cols": {
          "type": "number"
        },
        "rows": {
          "type": "number"
        },
        "spans": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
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
          },
          "description": "The filled spans of each row: a start column and an end column after the span, relative to `col`."
        },
        "count": {
          "type": "number",
          "description": "The count of the filled cells."
        }
      },
      "required": [
        "cell",
        "col",
        "row",
        "cols",
        "rows",
        "spans",
        "count"
      ]
    },
    "RasterNofitOptions": {
      "type": "object",
      "properties": {
        "cell": {
          "type": "number",
          "description": "The side of a grid cell. The function rounds it down with `rasterCell`. The default is a quarter of the shortest side of a box, and the width has at most 1024 cells."
        },
        "trials": {
          "type": "number",
          "description": "The count of the orders that the search decodes. A whole number of 1 or more. The default is 64."
        },
        "seed": {
          "type": "number",
          "description": "The seed of the moves of the search. The default is 0."
        }
      }
    },
    "Region": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "circle"
            },
            "cx": {
              "type": "number"
            },
            "cy": {
              "type": "number"
            },
            "r": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "cx",
            "cy",
            "r"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "ellipse"
            },
            "cx": {
              "type": "number"
            },
            "cy": {
              "type": "number"
            },
            "rx": {
              "type": "number"
            },
            "ry": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "cx",
            "cy",
            "rx",
            "ry"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "polygon"
            },
            "points": {
              "type": "array",
              "items": {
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
            },
            "holes": {
              "type": "array",
              "items": {
                "type": "array",
                "items": {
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
              }
            }
          },
          "required": [
            "kind",
            "points"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "rect"
            },
            "x": {
              "type": "number"
            },
            "y": {
              "type": "number"
            },
            "w": {
              "type": "number"
            },
            "h": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "x",
            "y",
            "w",
            "h"
          ]
        }
      ]
    },
    "RepackMethod": {
      "enum": [
        "fresh",
        "pin",
        "prefix"
      ]
    },
    "Repacked": {
      "type": "object",
      "properties": {
        "output": {
          "$ref": "#/$defs/PackOutput",
          "description": "The layout of the changed input."
        },
        "input": {
          "$ref": "#/$defs/PackInput",
          "description": "The input that gave `output`, with the pinned items locked. Check the hard rules of `output` against this input."
        },
        "method": {
          "$ref": "#/$defs/RepackMethod",
          "description": "The pack that `repackPinned` keeps: the first of `pin`, `prefix` and `fresh` with no overflow."
        },
        "pinned": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the items that `method` locks at their old places. A fresh pack locks no item."
        }
      },
      "required": [
        "output",
        "input",
        "method",
        "pinned"
      ]
    },
    "Resize": {
      "type": "object",
      "properties": {
        "minW": {
          "type": "number"
        },
        "maxW": {
          "type": "number"
        },
        "minH": {
          "type": "number"
        },
        "maxH": {
          "type": "number"
        },
        "aspect": {
          "enum": [
            "free",
            "keep"
          ]
        },
        "reshape": {
          "type": "boolean",
          "description": "With `true`, the placement can give the box a shape (`Placement.shape`), for example the polygon cell of a Voronoi treemap. The bounds of the size also limit the bounds of that shape."
        }
      }
    },
    "SelectFeatures": {
      "type": "object",
      "properties": {
        "count": {
          "type": "number",
          "description": "The count of the items"
        },
        "fixed": {
          "type": "boolean",
          "description": "The value `true` when the container has the size `fixed`. A free width, a free height or a free size gives `false`."
        },
        "rect": {
          "type": "boolean",
          "description": "The value `true` when the container is a rectangle with no obstacle of another shape: the `containerShape` `rect` of `cellOf`"
        },
        "spread": {
          "type": "number",
          "description": "The size spread: `spreadOf`, the standard deviation of the natural log of `sqrt(w * h)` of each item"
        }
      },
      "required": [
        "count",
        "fixed",
        "rect",
        "spread"
      ]
    },
    "SelectFlagFeature": {
      "enum": [
        "fixed",
        "rect"
      ]
    },
    "SelectNode": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "feature": {
              "$ref": "#/$defs/SelectFlagFeature"
            },
            "yes": {
              "$ref": "#/$defs/SelectNode"
            },
            "no": {
              "$ref": "#/$defs/SelectNode"
            }
          },
          "required": [
            "feature",
            "yes",
            "no"
          ]
        },
        {
          "type": "object",
          "properties": {
            "feature": {
              "$ref": "#/$defs/SelectNumberFeature"
            },
            "below": {
              "type": "number"
            },
            "yes": {
              "$ref": "#/$defs/SelectNode"
            },
            "no": {
              "$ref": "#/$defs/SelectNode"
            }
          },
          "required": [
            "feature",
            "below",
            "yes",
            "no"
          ]
        },
        {
          "type": "object",
          "properties": {
            "leaf": {
              "type": "number"
            },
            "pick": {
              "type": "number"
            }
          },
          "required": [
            "leaf",
            "pick"
          ]
        }
      ]
    },
    "SelectNumberFeature": {
      "enum": [
        "count",
        "spread"
      ]
    },
    "ShelfBreaksResult": {
      "type": "object",
      "properties": {
        "output": {
          "$ref": "#/$defs/PackOutput",
          "description": "The layout. Each item has a place, with no turn."
        },
        "height": {
          "type": "number",
          "description": "The height of `output`: the sum of the heights of the rows."
        },
        "rows": {
          "type": "number",
          "description": "The count of the rows."
        }
      },
      "required": [
        "output",
        "height",
        "rows"
      ]
    },
    "ShelfLevelsResult": {
      "type": "object",
      "properties": {
        "output": {
          "$ref": "#/$defs/PackOutput",
          "description": "The layout. Each item has a place, with no turn."
        },
        "height": {
          "type": "number",
          "description": "The height of `output`: the bottom edge of the lowest level."
        },
        "levels": {
          "type": "number",
          "description": "The count of the levels. The levels at the side of other levels count too."
        }
      },
      "required": [
        "output",
        "height",
        "levels"
      ]
    },
    "ShelfOnlineOptions": {
      "type": "object",
      "properties": {
        "r": {
          "type": "number",
          "description": "The ratio of the heights of two classes that follow each other, more than 0 and less than 1. The default is `0.5`."
        },
        "fit": {
          "enum": [
            "first",
            "next"
          ],
          "description": "`next` examines only the last shelf of the class. `first` examines each shelf of the class in the order of opening. The default is `first`."
        }
      }
    },
    "ShelfOnlineResult": {
      "type": "object",
      "properties": {
        "output": {
          "$ref": "#/$defs/PackOutput",
          "description": "The layout. Each item has a place, with no turn."
        },
        "height": {
          "type": "number",
          "description": "The height of `output`: the sum of the heights of the shelves."
        },
        "shelves": {
          "type": "number",
          "description": "The count of the shelves."
        }
      },
      "required": [
        "output",
        "height",
        "shelves"
      ]
    },
    "SideAnchor": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The id of an item that is not locked."
        },
        "side": {
          "$ref": "#/$defs/AnchorSide",
          "description": "The side that the item touches."
        },
        "at": {
          "type": "number",
          "description": "The place along the side, as a share of the free length: 0 is the start, 1 is the end."
        },
        "offset": {
          "type": "number",
          "description": "The place along the side, as a distance from its start. It is 0 or more."
        }
      },
      "required": [
        "id",
        "side"
      ]
    },
    "SideAnchorOptions": {
      "type": "object",
      "properties": {
        "strategy": {
          "type": "string",
          "description": "The member that packs the other items. The default is `maxrects` with the rule `bl`."
        },
        "strategyOptions": {
          "description": "The options of the member."
        },
        "seed": {
          "type": "number",
          "description": "The seed of the member. The default is 0."
        },
        "precision": {
          "type": "number",
          "description": "The search stops when the range is at most this share of its top. It is above 0. The default is 0.005."
        }
      }
    },
    "SideAnchorResult": {
      "type": "object",
      "properties": {
        "output": {
          "$ref": "#/$defs/PackOutput",
          "description": "The shortest good layout, or the layout with the fewest problems if no try was good."
        },
        "packs": {
          "type": "number",
          "description": "The count of the packs of the member."
        },
        "good": {
          "type": "boolean",
          "description": "The value `true` tells that each item has a place and the 4 hard rules have no break."
        }
      },
      "required": [
        "output",
        "packs",
        "good"
      ]
    },
    "Sides": {
      "type": "object",
      "properties": {
        "top": {
          "type": "number"
        },
        "right": {
          "type": "number"
        },
        "bottom": {
          "type": "number"
        },
        "left": {
          "type": "number"
        }
      },
      "required": [
        "top",
        "right",
        "bottom",
        "left"
      ]
    },
    "SizeDistribution": {
      "enum": [
        "bimodal",
        "extremeAspect",
        "heavyTail",
        "identical",
        "nearIdentical",
        "uniform"
      ]
    },
    "SleatorResult": {
      "type": "object",
      "properties": {
        "output": {
          "$ref": "#/$defs/PackOutput",
          "description": "The layout. Each item has a place, and each item keeps its turn."
        },
        "height": {
          "type": "number",
          "description": "The height of `output`."
        }
      },
      "required": [
        "output",
        "height"
      ]
    },
    "SortOrder": {
      "enum": [
        "area-desc",
        "diagonal-desc",
        "height-asc",
        "height-desc",
        "input",
        "long-side-desc",
        "perimeter-desc",
        "ratio-desc",
        "short-side-desc",
        "side-diff-desc",
        "width-desc"
      ]
    },
    "SpreadBand": {
      "enum": [
        "heavyTail",
        "identical",
        "uniform"
      ]
    },
    "StageChoice": {
      "type": "object",
      "properties": {
        "option": {
          "type": "string"
        },
        "params": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/ParamValue"
          },
          "description": "The values of the active params. A param that is not set gets its default."
        },
        "members": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/StrategyConfig"
          },
          "description": "The members of a meta option: configs of the same space, with no meta option."
        }
      },
      "required": [
        "option"
      ]
    },
    "StageTrace": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "ms": {
          "type": "number"
        },
        "measures": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          }
        }
      },
      "required": [
        "id"
      ]
    },
    "StrategyConfig": {
      "type": "object",
      "properties": {
        "space": {
          "type": "string",
          "description": "The `engine` of the space, without its version."
        },
        "stages": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "$ref": "#/$defs/StageChoice"
              }
            ]
          }
        }
      },
      "required": [
        "space",
        "stages"
      ]
    },
    "StrategyPoint": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "reason": {
              "type": "string"
            }
          },
          "required": [
            "ok",
            "reason"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "config": {
              "$ref": "#/$defs/StrategyConfig"
            }
          },
          "required": [
            "ok",
            "config"
          ]
        }
      ]
    },
    "Supports": {
      "type": "object",
      "properties": {
        "containerSize": {
          "type": "array",
          "items": {
            "enum": [
              "fixed",
              "freeArea",
              "freeAspect",
              "freeHeight",
              "freeWidth"
            ]
          }
        },
        "containerShape": {
          "type": "array",
          "items": {
            "enum": [
              "circle",
              "convex",
              "ellipse",
              "holes",
              "polygon",
              "rect"
            ]
          }
        },
        "obstacleMove": {
          "type": "array",
          "items": {
            "enum": [
              "costly",
              "fixed",
              "free"
            ]
          },
          "description": "The movement of the obstacles. An empty list supports only an input with no obstacle and no locked item."
        },
        "itemShape": {
          "type": "array",
          "items": {
            "enum": [
              "circle",
              "free",
              "mixed",
              "polygon",
              "rect"
            ]
          },
          "description": "The shape kinds of the items: a `ShapeKind` of the contract, or `mixed` for more kinds."
        },
        "rotation": {
          "type": "array",
          "items": {
            "enum": [
              "any",
              "none",
              "quarter"
            ]
          }
        },
        "order": {
          "type": "array",
          "items": {
            "enum": [
              "free",
              "hard",
              "soft"
            ]
          }
        },
        "groups": {
          "type": "array",
          "items": {
            "enum": [
              "flat",
              "nested",
              "none"
            ]
          }
        },
        "mode": {
          "type": "array",
          "items": {
            "enum": [
              "incremental",
              "offline",
              "online"
            ]
          }
        }
      },
      "required": [
        "containerSize",
        "containerShape",
        "obstacleMove",
        "itemShape",
        "rotation",
        "order",
        "groups",
        "mode"
      ]
    },
    "TreemapFrame": {
      "type": "object",
      "properties": {
        "x": {
          "type": "number"
        },
        "y": {
          "type": "number"
        },
        "w": {
          "type": "number"
        },
        "h": {
          "type": "number"
        }
      },
      "required": [
        "x",
        "y",
        "w",
        "h"
      ]
    },
    "TreemapNode": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "children": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/TreemapNode"
              }
            }
          },
          "required": [
            "id",
            "children"
          ]
        },
        {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "weight": {
              "type": "number"
            }
          },
          "required": [
            "id",
            "weight"
          ]
        }
      ]
    },
    "TreemapStripOptions": {
      "type": "object",
      "properties": {
        "lookahead": {
          "type": "boolean",
          "description": "With `true`, the method tries to join each strip with the next strip, as in section 2.2.1 of Bederson 2002. This step removes a long thin last strip. The default is `true`."
        }
      }
    }
  },
  "procedures": [
    {
      "name": "anchorStability",
      "path": [
        "packing",
        "anchorStability"
      ],
      "description": "This function measures the stability of a layout when one anchor moves (roadmap item k111).",
      "params": [
        "input",
        "config",
        "id",
        "step",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "config": {
            "$ref": "#/$defs/AnchorStrategy"
          },
          "id": {
            "type": "string"
          },
          "step": {
            "$ref": "#/$defs/AnchorStep"
          },
          "options": {
            "$ref": "#/$defs/AnchorStabilityOptions"
          }
        },
        "required": [
          "input",
          "config",
          "id",
          "step"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/AnchorStability"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "anchorStep",
      "path": [
        "packing",
        "anchorStep"
      ],
      "description": "This function gives the step of the bench for an anchor: a move along the wall that the anchor touches.",
      "params": [
        "input",
        "output",
        "id",
        "steps"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "output": {
            "$ref": "#/$defs/PackOutput"
          },
          "id": {
            "type": "string"
          },
          "steps": {
            "type": "number"
          }
        },
        "required": [
          "input",
          "output",
          "id"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/AnchorStep"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "aspectError",
      "path": [
        "packing",
        "aspectError"
      ],
      "description": "This function gives the distance between an aspect and a target aspect on a log scale.",
      "params": [
        "width",
        "height",
        "target"
      ],
      "input": {
        "type": "object",
        "properties": {
          "width": {
            "type": "number"
          },
          "height": {
            "type": "number"
          },
          "target": {
            "type": "number"
          }
        },
        "required": [
          "width",
          "height"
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
      "name": "assertSupported",
      "path": [
        "packing",
        "assertSupported"
      ],
      "description": "This function throws `UnsupportedCell` for the first value of the cell of an input that `supports` does not hold.",
      "params": [
        "supports",
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "supports": {
            "$ref": "#/$defs/Supports"
          },
          "input": {
            "$ref": "#/$defs/PackInput"
          }
        },
        "required": [
          "supports",
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "null"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "balanceContainerOf",
      "path": [
        "packing",
        "balanceContainerOf"
      ],
      "description": "This function gives the container of the balance measures. A fixed side keeps its length. A free side has the length of the output size. The container starts at 0, 0, as the placements do.",
      "params": [
        "input",
        "output"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "output": {
            "$ref": "#/$defs/PackOutput"
          }
        },
        "required": [
          "input",
          "output"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "x": {
            "type": "number"
          },
          "y": {
            "type": "number"
          },
          "w": {
            "type": "number"
          },
          "h": {
            "type": "number"
          }
        },
        "required": [
          "x",
          "y",
          "w",
          "h"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "beamStrip",
      "path": [
        "packing",
        "beamStrip"
      ],
      "description": "This function packs a strip with a beam search. It throws a `RangeError` for an input that `sleatorRefusal` refuses, or for a width that is not a whole number of 1 or more.",
      "params": [
        "input",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "options": {
            "$ref": "#/$defs/BeamOptions"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/BeamResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "beasleyGcutRange",
      "path": [
        "packing",
        "beasleyGcutRange"
      ],
      "description": "This function gives the range of each side of a piece of `beasley-gcut`: a quarter to three quarters of the stock side, both included.",
      "params": [
        "side"
      ],
      "input": {
        "type": "object",
        "properties": {
          "side": {
            "type": "number"
          }
        },
        "required": [
          "side"
        ],
        "additionalProperties": false
      },
      "output": {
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
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "binCountBound",
      "path": [
        "packing",
        "binCountBound"
      ],
      "description": "This function gives the bin count bound L1 of an input, in its continuous form: the item area divided by the bin area, rounded up. No packing puts the items in fewer bins. A container without a fixed size gives `null`.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "type": "object",
            "properties": {
              "container": {
                "$ref": "#/$defs/LayoutContainer"
              },
              "boxes": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/LayoutBox"
                }
              },
              "items": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/LayoutBox"
                }
              }
            },
            "required": [
              "container"
            ]
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "type": "number"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "boundGap",
      "path": [
        "packing",
        "boundGap"
      ],
      "description": "This function gives the ratio of a result to its bound, less 1. The value 0 tells that the result is the best possible.",
      "params": [
        "result",
        "bound",
        "sense"
      ],
      "input": {
        "type": "object",
        "properties": {
          "result": {
            "type": "number"
          },
          "bound": {
            "type": "number"
          },
          "sense": {
            "enum": [
              "lower",
              "upper"
            ]
          }
        },
        "required": [
          "result",
          "bound",
          "sense"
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
      "name": "boundMeasures",
      "path": [
        "packing",
        "boundMeasures"
      ],
      "description": "This function gives the bound measures of one layout. The values are not rounded. The function `measure` does not give them, so its records stay the same. The bench adds them.",
      "params": [
        "input",
        "output",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "output": {
            "$ref": "#/$defs/PackOutput"
          },
          "options": {
            "$ref": "#/$defs/BoundOptions"
          }
        },
        "required": [
          "input",
          "output"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/BoundMeasures"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "boundShare",
      "path": [
        "packing",
        "boundShare"
      ],
      "description": "This function gives the share of the better value that a result misses. It is the measure `pack.gap` since roadmap item k118.",
      "params": [
        "result",
        "bound",
        "sense"
      ],
      "input": {
        "type": "object",
        "properties": {
          "result": {
            "type": "number"
          },
          "bound": {
            "type": "number"
          },
          "sense": {
            "enum": [
              "lower",
              "upper"
            ]
          }
        },
        "required": [
          "result",
          "bound",
          "sense"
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
      "name": "burkeKendallWhitwellOf",
      "path": [
        "packing",
        "burkeKendallWhitwellOf"
      ],
      "description": "This function gives the object and the pieces of an input of `burke-kendall-whitwell`, at their places in the cut. The pieces are in the order of the boxes of the input, with the ids of the boxes.",
      "params": [
        "seed",
        "params"
      ],
      "input": {
        "type": "object",
        "properties": {
          "seed": {
            "type": "number"
          },
          "params": {
            "type": "object",
            "properties": {
              "instance": {
                "enum": [
                  "N1",
                  "N10",
                  "N11",
                  "N12",
                  "N13",
                  "N2",
                  "N3",
                  "N4",
                  "N5",
                  "N6",
                  "N7",
                  "N8",
                  "N9"
                ]
              },
              "cut": {
                "enum": [
                  "free",
                  "guillotine"
                ]
              },
              "containerSize": {
                "enum": [
                  "fixed",
                  "freeHeight"
                ]
              }
            }
          }
        },
        "required": [
          "seed"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "w": {
            "type": "number"
          },
          "h": {
            "type": "number"
          },
          "pieces": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/CutPiece"
            }
          }
        },
        "required": [
          "w",
          "h",
          "pieces"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "canonicalJson",
      "path": [
        "packing",
        "canonicalJson"
      ],
      "description": "This function gives the canonical form of a value: sorted keys, no whitespace and the numbers of `JSON.stringify` after `round3`. A key with the value `undefined` is not in the form.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {}
        },
        "required": [
          "value"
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
      "name": "cellKey",
      "path": [
        "packing",
        "cellKey"
      ],
      "description": "This function gives the key of a cell: `<shape>/<count>/<spread>`, for example `rect/100/uniform`.",
      "params": [
        "cell"
      ],
      "input": {
        "type": "object",
        "properties": {
          "cell": {
            "$ref": "#/$defs/PortfolioCell"
          }
        },
        "required": [
          "cell"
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
      "name": "cellOf",
      "path": [
        "packing",
        "cellOf"
      ],
      "description": "This function gives the cell of an input: the values of the packer dimensions that the input tells.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Cell"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkHard",
      "path": [
        "packing",
        "checkHard"
      ],
      "description": "This function counts the breaks of the 4 hard rules of the packer for an output.",
      "params": [
        "input",
        "output",
        "tolerance",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "output": {
            "$ref": "#/$defs/PackOutput"
          },
          "tolerance": {
            "type": "object",
            "properties": {
              "overlap": {
                "type": "number",
                "description": "Two boxes with their margins break `no-overlap` when their insides overlap by more than this on each axis."
              }
            },
            "required": [
              "overlap"
            ]
          },
          "options": {
            "$ref": "#/$defs/ContainerTest"
          }
        },
        "required": [
          "input",
          "output"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PackHard"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkInput",
      "path": [
        "packing",
        "checkInput"
      ],
      "description": "This function gives the problems of an input file. An empty list tells that the file is good. A problem is a bad input, not a break of a hard rule. Thus an engine refuses the input. In `pairGaps`, an unknown box, a pair of one box, a repeated pair in either order, a bad `gap` and bad `lanes` are problems. A port with `along` and no `side`, with `x` or `y`, or with a value outside [0, 1] is a problem.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/LayoutInput"
          }
        },
        "required": [
          "input"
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
      "name": "checkSelectTable",
      "path": [
        "packing",
        "checkSelectTable"
      ],
      "description": "This function checks a table against a count of members. A path has at most `SELECT_MAX_DEPTH` tests, thus the table has 8 leaves or fewer. It throws a `RangeError` for a longer path, a pick that is not a member index and a threshold that is not a number.",
      "params": [
        "table",
        "members"
      ],
      "input": {
        "type": "object",
        "properties": {
          "table": {
            "$ref": "#/$defs/SelectNode"
          },
          "members": {
            "type": "number"
          }
        },
        "required": [
          "table",
          "members"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "null"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkSideAnchors",
      "path": [
        "packing",
        "checkSideAnchors"
      ],
      "description": "This function counts the breaks of the rule `anchor-kept` for an output.",
      "params": [
        "input",
        "output",
        "anchors"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "output": {
            "$ref": "#/$defs/PackOutput"
          },
          "anchors": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/SideAnchor"
            }
          }
        },
        "required": [
          "input",
          "output",
          "anchors"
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
      "name": "circleOverlaps",
      "path": [
        "packing",
        "circleOverlaps"
      ],
      "description": "This function counts the pairs of placed circle items that overlap, by the distance of their centers (roadmap item k90). It gives `circleOverlaps` of the contract for an output. `packHard` does not read `input.gap`, and this function does.",
      "params": [
        "input",
        "output",
        "tolerance"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "output": {
            "type": "object",
            "properties": {
              "placements": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/Placement"
                }
              }
            },
            "required": [
              "placements"
            ]
          },
          "tolerance": {
            "type": "number"
          }
        },
        "required": [
          "input",
          "output"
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
      "name": "circlesOutside",
      "path": [
        "packing",
        "circlesOutside"
      ],
      "description": "This function counts the placed circle items that go out of a circle container, by the distance of the centers (roadmap item k94). It gives `circlesOutside` of the contract for an output.",
      "params": [
        "input",
        "output",
        "tolerance"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "output": {
            "type": "object",
            "properties": {
              "size": {
                "type": "object",
                "properties": {
                  "w": {
                    "type": "number"
                  },
                  "h": {
                    "type": "number"
                  }
                },
                "required": [
                  "w",
                  "h"
                ],
                "description": "The size of the container after the pack. For a free size, the size that the search found."
              },
              "placements": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/Placement"
                }
              }
            },
            "required": [
              "size",
              "placements"
            ]
          },
          "tolerance": {
            "type": "number"
          }
        },
        "required": [
          "input",
          "output"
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
      "name": "columnBalance",
      "path": [
        "packing",
        "columnBalance"
      ],
      "description": "This function gives the heights of the columns of a masonry layout and the measure `pack.columnBalance` of the catalog. Give it the options of the layout. The height of a column is the lowest bottom of its boxes with their margins. The measure reads the columns from the left edges of the boxes. A wide box of `masonryMultiSpan` counts on each column that it covers. An item that is not on a column is a `RangeError`.",
      "params": [
        "input",
        "output",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "output": {
            "$ref": "#/$defs/PackOutput"
          },
          "options": {
            "$ref": "#/$defs/MasonryOptions"
          }
        },
        "required": [
          "input",
          "output",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ColumnBalance"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "columnReading",
      "path": [
        "packing",
        "columnReading"
      ],
      "description": "This function tells how far the visual order of a layout is from the input order. The visual order sorts the boxes by their top, and then by their left. The input order is the `rank` of an item and then its position in the list.",
      "params": [
        "input",
        "output"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "output": {
            "$ref": "#/$defs/PackOutput"
          }
        },
        "required": [
          "input",
          "output"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ColumnReading"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "columnsCssBalance",
      "path": [
        "packing",
        "columnsCssBalance"
      ],
      "description": "This function gives the balance of CSS columns of the catalog (`columns-css-balance`), as `column-fill: balance` does. The tallest column is the least possible for a cut of the input order, as in `columnsLinearPartition`. The cut is not the same: each column takes the cards of the order while they fit under that height.",
      "params": [
        "input",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "options": {
            "$ref": "#/$defs/MasonryOptions"
          }
        },
        "required": [
          "input",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PackOutput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "columnsLinearPartition",
      "path": [
        "packing",
        "columnsLinearPartition"
      ],
      "description": "This function gives the ordered columns of the catalog (`columns-linear-partition`). It cuts the input order into one part for each column, from the left, with dynamic programming. No other cut has a shorter tallest column (Skiena 2008).",
      "params": [
        "input",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "options": {
            "$ref": "#/$defs/MasonryOptions"
          }
        },
        "required": [
          "input",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PackOutput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "compactLeft",
      "path": [
        "packing",
        "compactLeft"
      ],
      "description": "This function moves each free box of a layout left until it touches a box, a wall or the left side of the container. The function is a part of roadmap item k213. The order is the left edge of each box, then its top, then the order of the input.",
      "params": [
        "input",
        "output"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "output": {
            "$ref": "#/$defs/PackOutput"
          }
        },
        "required": [
          "input",
          "output"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PackOutput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "compactUp",
      "path": [
        "packing",
        "compactUp"
      ],
      "description": "This function moves each free box of a layout up until it touches a box, a wall or the top of the container. The order is the top of each box, then its left edge, then the order of the input.",
      "params": [
        "input",
        "output"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "output": {
            "$ref": "#/$defs/PackOutput"
          }
        },
        "required": [
          "input",
          "output"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PackOutput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "configOfStrategy",
      "path": [
        "packing",
        "configOfStrategy"
      ],
      "description": "This function gives the point in `packSpace` of a strategy of the registry with its options: the canonical config with the same output.",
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
            "properties": {},
            "additionalProperties": {}
          }
        },
        "required": [
          "id"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/StrategyPoint"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "corpus",
      "path": [
        "packing",
        "corpus"
      ],
      "description": "This function generates a corpus from specs. Each input gets the name of the corpus as its set. The function throws a `RangeError` for an unknown generator, a different version or 2 inputs with the same id.",
      "params": [
        "name",
        "specs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "specs": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/CorpusSpec"
            }
          }
        },
        "required": [
          "name",
          "specs"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Corpus"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "countCell",
      "path": [
        "packing",
        "countCell"
      ],
      "description": "This function gives the scale of a count: the nearest of 1, 10, 100, 1000 and 10000 on a log scale. The count 0 gives `1`.",
      "params": [
        "count"
      ],
      "input": {
        "type": "object",
        "properties": {
          "count": {
            "type": "number"
          }
        },
        "required": [
          "count"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/CountScale"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "cssGridDense",
      "path": [
        "packing",
        "cssGridDense"
      ],
      "description": "This function gives the CSS grid flow of the catalog entry `css-grid-dense`, as `grid-auto-flow: row dense` gives it. The grid is that of `cssGridSparse`. The search of each box starts at the first cell, so a small box can fill a hole that a wide box left before it. The output order of the boxes can then differ from the input order.",
      "params": [
        "input",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "options": {
            "$ref": "#/$defs/GridFlowOptions"
          }
        },
        "required": [
          "input",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PackOutput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "cssGridLanes",
      "path": [
        "packing",
        "cssGridLanes"
      ],
      "description": "This function gives the CSS grid lanes of the catalog entry `css-grid-lanes`, as `display: grid-lanes` of the CSS grid level 3 draft gives it. Each column keeps a running position, and a cursor starts at the left edge of the wall.",
      "params": [
        "input",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "options": {
            "$ref": "#/$defs/GridLanesOptions"
          }
        },
        "required": [
          "input",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PackOutput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "cssGridSparse",
      "path": [
        "packing",
        "cssGridSparse"
      ],
      "description": "This function gives the CSS grid flow of the catalog entry `css-grid-sparse`, as `grid-auto-flow: row` gives it. The grid has `columns` columns of the width `columnWidth` and rows of the height `rowHeight`, with the gap of the input between them. In the input order, each box goes to the first place where its cells are free. The search starts at the place of the box before it and goes to the right, then down. Thus the flow does not go back, and it can leave holes.",
      "params": [
        "input",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "options": {
            "$ref": "#/$defs/GridFlowOptions"
          }
        },
        "required": [
          "input",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PackOutput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "exactStrip",
      "path": [
        "packing",
        "exactStrip"
      ],
      "description": "This function gives the least height of a strip for an input. When the node limit stops it, it gives the best height and a lower bound. It throws a `RangeError` for an input that `exactStripRefusal` refuses, or for a limit that is not a whole number of 1 or more.",
      "params": [
        "input",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "options": {
            "$ref": "#/$defs/ExactStripOptions"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ExactStripResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "exactStripRefusal",
      "path": [
        "packing",
        "exactStripRefusal"
      ],
      "description": "This function gives the reason that `exactStrip` refuses an input, or `null` when it accepts the input.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "type": "string"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "fnv1a32",
      "path": [
        "packing",
        "fnv1a32"
      ],
      "description": "This function gives the `fnv1a32` hash of the UTF-8 bytes of a string, as `docs/FORMAT.md` gives it. A lone surrogate is U+FFFD. Its home is `@mark1russell7/rigor-generators`. This function keeps the name and the signature of the API.",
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
        "type": "number"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "frameOfOutput",
      "path": [
        "packing",
        "frameOfOutput"
      ],
      "description": "This function gives the frame of an output: each placed box with the size of its item, turned with the placement.",
      "params": [
        "input",
        "output"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "output": {
            "$ref": "#/$defs/PackOutput"
          }
        },
        "required": [
          "input",
          "output"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LayoutFrame"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "gapToOpt",
      "path": [
        "packing",
        "gapToOpt"
      ],
      "description": "This function gives the measure `pack.gapToOpt` of a layout: the distance from the known best value of the input. The best value is 0. `docs/MEASURES.md` defines it.",
      "params": [
        "input",
        "output",
        "known"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "output": {
            "$ref": "#/$defs/PackOutput"
          },
          "known": {
            "$ref": "#/$defs/KnownBest"
          }
        },
        "required": [
          "input",
          "output",
          "known"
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
      "name": "hardBreaks",
      "path": [
        "packing",
        "hardBreaks"
      ],
      "description": "This function gives the count of the hard breaks of an output: the sum of `checkHard` with `exactContainer`.",
      "params": [
        "input",
        "output"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "output": {
            "$ref": "#/$defs/PackOutput"
          }
        },
        "required": [
          "input",
          "output"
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
      "name": "hashInput",
      "path": [
        "packing",
        "hashInput"
      ],
      "description": "This function gives the hash of an input file: the first 16 hex characters of the SHA-256 of its canonical form without `hash`. The file goes through `canonicalInput` of the contract first. Thus the order of `pairGaps` does not change the hash. A file without `pairGaps` keeps its hash. The value is equal to `documentHash` of the contract.",
      "params": [
        "file"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "$ref": "#/$defs/LayoutInput"
          }
        },
        "required": [
          "file"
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
      "name": "hopperTurtonOf",
      "path": [
        "packing",
        "hopperTurtonOf"
      ],
      "description": "This function gives the object and the pieces of an input of `hopper-turton`, at their places in the cut. The pieces are in the order of the boxes of the input, with the ids of the boxes.",
      "params": [
        "seed",
        "params"
      ],
      "input": {
        "type": "object",
        "properties": {
          "seed": {
            "type": "number"
          },
          "params": {
            "type": "object",
            "properties": {
              "category": {
                "enum": [
                  "C1",
                  "C2",
                  "C3",
                  "C4",
                  "C5",
                  "C6",
                  "C7"
                ]
              },
              "problem": {
                "type": "number"
              },
              "cut": {
                "enum": [
                  "free",
                  "guillotine"
                ]
              },
              "containerSize": {
                "enum": [
                  "fixed",
                  "freeHeight"
                ]
              }
            }
          }
        },
        "required": [
          "seed"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "w": {
            "type": "number"
          },
          "h": {
            "type": "number"
          },
          "pieces": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/CutPiece"
            }
          }
        },
        "required": [
          "w",
          "h",
          "pieces"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "isAnchor",
      "path": [
        "packing",
        "isAnchor"
      ],
      "description": "This function tells if an id names a locked item with a position, or a fixed rectangle obstacle of an input.",
      "params": [
        "input",
        "id"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "id": {
            "type": "string"
          }
        },
        "required": [
          "input",
          "id"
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
      "name": "isDeterministic",
      "path": [
        "packing",
        "isDeterministic"
      ],
      "description": "This function gives the measure `pack.deterministic` of two runs with the same input, options and seed. It gives `true` when the runs have the same placements, overflow, size and moved obstacles.",
      "params": [
        "first",
        "second"
      ],
      "input": {
        "type": "object",
        "properties": {
          "first": {
            "$ref": "#/$defs/PackOutput"
          },
          "second": {
            "$ref": "#/$defs/PackOutput"
          }
        },
        "required": [
          "first",
          "second"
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
      "name": "isGraphOrder",
      "path": [
        "packing",
        "isGraphOrder"
      ],
      "description": "This function tells if an order is a graph order.",
      "params": [
        "order"
      ],
      "input": {
        "type": "object",
        "properties": {
          "order": {
            "$ref": "#/$defs/ItemOrder"
          }
        },
        "required": [
          "order"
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
      "name": "keepOrthogonal",
      "path": [
        "packing",
        "keepOrthogonal"
      ],
      "description": "This function gives a changed input with each staying box locked at a place that keeps the orthogonal order of the base output. The items match by id. A strategy then packs the new input and goes around the locked boxes.",
      "params": [
        "baseInput",
        "baseOutput",
        "changeInput"
      ],
      "input": {
        "type": "object",
        "properties": {
          "baseInput": {
            "$ref": "#/$defs/PackInput"
          },
          "baseOutput": {
            "$ref": "#/$defs/PackOutput"
          },
          "changeInput": {
            "$ref": "#/$defs/PackInput"
          }
        },
        "required": [
          "baseInput",
          "baseOutput",
          "changeInput"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PinnedInput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "keepPrefix",
      "path": [
        "packing",
        "keepPrefix"
      ],
      "description": "This function gives a copy of a changed input with each box before the first change locked at its place in the base output. A strategy then packs the suffix, from the first change to the end (roadmap item k30).",
      "params": [
        "baseInput",
        "baseOutput",
        "changeInput"
      ],
      "input": {
        "type": "object",
        "properties": {
          "baseInput": {
            "$ref": "#/$defs/PackInput"
          },
          "baseOutput": {
            "$ref": "#/$defs/PackOutput"
          },
          "changeInput": {
            "$ref": "#/$defs/PackInput"
          }
        },
        "required": [
          "baseInput",
          "baseOutput",
          "changeInput"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PinnedInput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "ladderRung",
      "path": [
        "packing",
        "ladderRung"
      ],
      "description": "This function gives the count and the side range of a rung of `ladder`.",
      "params": [
        "p"
      ],
      "input": {
        "type": "object",
        "properties": {
          "p": {
            "type": "object",
            "properties": {
              "axis": {
                "$ref": "#/$defs/LadderAxis"
              },
              "rung": {
                "type": "number"
              },
              "count": {
                "type": "number"
              }
            },
            "required": [
              "axis",
              "rung",
              "count"
            ]
          }
        },
        "required": [
          "p"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "count": {
            "type": "number"
          },
          "min": {
            "type": "number"
          },
          "max": {
            "type": "number"
          }
        },
        "required": [
          "count",
          "min",
          "max"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "legalizeRows",
      "path": [
        "packing",
        "legalizeRows"
      ],
      "description": "This function gives a layout of rows for a changed input, with the boxes near their places in the base layout.",
      "params": [
        "baseInput",
        "baseOutput",
        "changeInput",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "baseInput": {
            "$ref": "#/$defs/PackInput"
          },
          "baseOutput": {
            "$ref": "#/$defs/PackOutput"
          },
          "changeInput": {
            "$ref": "#/$defs/PackInput"
          },
          "options": {
            "$ref": "#/$defs/LegalizeOptions"
          }
        },
        "required": [
          "baseInput",
          "baseOutput",
          "changeInput"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PackOutput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "lowestWindow",
      "path": [
        "packing",
        "lowestWindow"
      ],
      "description": "This function finds the lowest window of width `rw` on a skyline. For each `x` in `[0, width - rw]`, the height of the window is the largest value of `skyline[x, x + rw)`. The first `x` with the smallest height wins. A monotonic deque makes the search O(width) for one rectangle.",
      "params": [
        "skyline",
        "width",
        "rw",
        "limit",
        "rh"
      ],
      "input": {
        "type": "object",
        "properties": {
          "skyline": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "width": {
            "type": "number"
          },
          "rw": {
            "type": "number"
          },
          "limit": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "rh": {
            "type": "number"
          }
        },
        "required": [
          "skyline",
          "width",
          "rw"
        ],
        "additionalProperties": false
      },
      "output": {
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
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "marginOf",
      "path": [
        "packing",
        "marginOf"
      ],
      "description": "This function gives the margin of an item on each side. A number is the same margin on each side.",
      "params": [
        "item"
      ],
      "input": {
        "type": "object",
        "properties": {
          "item": {
            "type": "object",
            "properties": {
              "margin": {
                "anyOf": [
                  {
                    "type": "number"
                  },
                  {
                    "$ref": "#/$defs/Sides"
                  }
                ],
                "description": "A ring around the box. No other box enters it. Only a route from a port of the box enters it, at a right angle."
              }
            }
          }
        },
        "required": [
          "item"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Sides"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "masonryDifferencing",
      "path": [
        "packing",
        "masonryDifferencing"
      ],
      "description": "This function gives the balanced columns of the catalog (`masonry-differencing`): the differencing method of Karmarkar 1982 for `c` columns. It joins partial walls with the largest spreads first, so the large cards balance each other.",
      "params": [
        "input",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "options": {
            "$ref": "#/$defs/MasonryOptions"
          }
        },
        "required": [
          "input",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PackOutput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "masonryLpt",
      "path": [
        "packing",
        "masonryLpt"
      ],
      "description": "This function gives the longest first layout of the catalog (`masonry-lpt`). It sorts the boxes by height, decreasing, and then does `masonryShortest`. The tallest column is at most `4/3 - 1/(3c)` times the optimum (Graham 1969). Equal heights keep the input order. The cost is `O(n log n + n c)`. The refusals are those of `masonryShortest`.",
      "params": [
        "input",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "options": {
            "$ref": "#/$defs/MasonryOptions"
          }
        },
        "required": [
          "input",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PackOutput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "masonryMultiSpan",
      "path": [
        "packing",
        "masonryMultiSpan"
      ],
      "description": "This function gives the masonry with wide cards of the catalog (`masonry-multi-span`). A box covers the least count `k` of columns that holds it. In the input order, each box goes to the `k` columns next to each other where the tallest of them is the lowest. Of equal places, the left place wins. Then the `k` columns get the bottom of the box.",
      "params": [
        "input",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "options": {
            "$ref": "#/$defs/MasonryOptions"
          }
        },
        "required": [
          "input",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PackOutput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "masonryShortest",
      "path": [
        "packing",
        "masonryShortest"
      ],
      "description": "This function gives the shortest column layout of the catalog (`masonry-shortest`). Each box, in the input order, goes to the bottom of the shortest column. This is the list scheduling of Graham 1966, so the tallest column is at most `2 - 1/c` times the optimum. The input order is the `rank` of an item and then its position in the list.",
      "params": [
        "input",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "options": {
            "$ref": "#/$defs/MasonryOptions"
          }
        },
        "required": [
          "input",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PackOutput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "matchPlaces",
      "path": [
        "packing",
        "matchPlaces"
      ],
      "description": "This function gives a copy of a fresh output with the same set of places. Boxes of one size change places, so that each box stays near its place in the base output. The items match by id.",
      "params": [
        "baseOutput",
        "changeInput",
        "freshOutput"
      ],
      "input": {
        "type": "object",
        "properties": {
          "baseOutput": {
            "$ref": "#/$defs/PackOutput"
          },
          "changeInput": {
            "$ref": "#/$defs/PackInput"
          },
          "freshOutput": {
            "$ref": "#/$defs/PackOutput"
          }
        },
        "required": [
          "baseOutput",
          "changeInput",
          "freshOutput"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PackOutput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "measure",
      "path": [
        "packing",
        "measure"
      ],
      "description": "This function gives the measures of one layout, by the ids of `docs/MEASURES.md`. The values are not rounded. A record rounds them with `roundMeasures`.",
      "params": [
        "input",
        "output",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "output": {
            "$ref": "#/$defs/PackOutput"
          },
          "options": {
            "$ref": "#/$defs/MeasureOptions"
          }
        },
        "required": [
          "input",
          "output"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LayoutMeasures"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "measureChange",
      "path": [
        "packing",
        "measureChange"
      ],
      "description": "This function gives the stability measures of a change pair: the run on the base input and the run on the changed input. The items match by id. The values are not rounded.",
      "params": [
        "baseInput",
        "baseOutput",
        "changeInput",
        "changeOutput"
      ],
      "input": {
        "type": "object",
        "properties": {
          "baseInput": {
            "$ref": "#/$defs/PackInput"
          },
          "baseOutput": {
            "$ref": "#/$defs/PackOutput"
          },
          "changeInput": {
            "$ref": "#/$defs/PackInput"
          },
          "changeOutput": {
            "$ref": "#/$defs/PackOutput"
          }
        },
        "required": [
          "baseInput",
          "baseOutput",
          "changeInput",
          "changeOutput"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ChangeMeasures"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "measureSeed",
      "path": [
        "packing",
        "measureSeed"
      ],
      "description": "This function gives `pack.stability.seed` (roadmap item k123). It is the move of `procrustesOf` between the outputs of two seeds of one input, in `W` of the first output. A strategy that does not read the seed gives 0.",
      "params": [
        "input",
        "first",
        "second"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "first": {
            "$ref": "#/$defs/PackOutput"
          },
          "second": {
            "$ref": "#/$defs/PackOutput"
          }
        },
        "required": [
          "input",
          "first",
          "second"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "pack.stability.seed": {
            "type": "number"
          }
        },
        "required": [
          "pack.stability.seed"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "medianRatio",
      "path": [
        "packing",
        "medianRatio"
      ],
      "description": "This function gives the median of the paired ratios of a corpus: the quantile 0.5. It is not a ratio of two medians.",
      "params": [
        "ratios"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ratios": {
            "type": "array",
            "items": {
              "type": "number"
            }
          }
        },
        "required": [
          "ratios"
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
      "name": "mmvBound",
      "path": [
        "packing",
        "mmvBound"
      ],
      "description": "This function gives the bound `mmv` of a strip of the width `width`: the bound L2 of Martello, Monaci and Vigo. The cost is `O(n log n)`.",
      "params": [
        "pieces",
        "width",
        "integral"
      ],
      "input": {
        "type": "object",
        "properties": {
          "pieces": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "w": {
                  "type": "number"
                },
                "h": {
                  "type": "number"
                }
              },
              "required": [
                "w",
                "h"
              ]
            }
          },
          "width": {
            "type": "number"
          },
          "integral": {
            "type": "boolean"
          }
        },
        "required": [
          "pieces",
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
      "name": "moveAnchor",
      "path": [
        "packing",
        "moveAnchor"
      ],
      "description": "This function gives a copy of an input with the anchor `id` moved by `dx` and `dy`. The anchor is a locked item or a fixed rectangle obstacle. It throws a `RangeError` for an id that `isAnchor` refuses.",
      "params": [
        "input",
        "id",
        "dx",
        "dy"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "id": {
            "type": "string"
          },
          "dx": {
            "type": "number"
          },
          "dy": {
            "type": "number"
          }
        },
        "required": [
          "input",
          "id",
          "dx",
          "dy"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PackInput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "mulberry32",
      "path": [
        "packing",
        "mulberry32"
      ],
      "description": "This function gives a generator of random numbers in `[0, 1)`: `mulberry32` of `docs/FORMAT.md`. Its home is `@mark1russell7/rigor-generators`. This function keeps the name and the signature of the API. The procedure calls the function that it gives one time, and gives the result.",
      "params": [
        "seed"
      ],
      "secondCall": [],
      "input": {
        "type": "object",
        "properties": {
          "seed": {
            "type": "number"
          }
        },
        "required": [
          "seed"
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
      "name": "objectiveBound",
      "path": [
        "packing",
        "objectiveBound"
      ],
      "description": "This function gives the bound of the objective of an input, or `null` when the cell has no sound bound.",
      "params": [
        "input",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "options": {
            "$ref": "#/$defs/BoundOptions"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "$ref": "#/$defs/ObjectiveBound"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "objectiveResult",
      "path": [
        "packing",
        "objectiveResult"
      ],
      "description": "This function gives the result of an output for the objective of a bound, or `undefined` when the result does not compare. A result does not compare when the output leaves out an item of `bound.items`.",
      "params": [
        "input",
        "output",
        "bound"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "output": {
            "$ref": "#/$defs/PackOutput"
          },
          "bound": {
            "$ref": "#/$defs/ObjectiveBound"
          }
        },
        "required": [
          "input",
          "output",
          "bound"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "number"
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
      "name": "outputHash",
      "path": [
        "packing",
        "outputHash"
      ],
      "description": "This function gives the `outputHash` of an output. It is the first 16 hex characters of the SHA-256 of the canonical form of its placements, sorted by id. The canonical form rounds each number with `round3`. Thus the order of the list does not count. The records of the benchmark and the key of `packPortfolio` use it. It is not `outputHash` of the contract, which uses a grid.",
      "params": [
        "output"
      ],
      "input": {
        "type": "object",
        "properties": {
          "output": {
            "type": "object",
            "properties": {
              "placements": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/Placement"
                }
              }
            },
            "required": [
              "placements"
            ]
          }
        },
        "required": [
          "output"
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
      "name": "packBinaryHeight",
      "path": [
        "packing",
        "packBinaryHeight"
      ],
      "description": "This function gives a low layout of a strip with a binary search on the height. It throws a `RangeError` for an input that it does not read.",
      "params": [
        "input",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "options": {
            "$ref": "#/$defs/BinaryHeightOptions"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/BinaryHeightResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "packConfig",
      "path": [
        "packing",
        "packConfig"
      ],
      "description": "This function packs an input with a config of `packSpace` and a seed. The default seed is 0.",
      "params": [
        "input",
        "config",
        "seed"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "config": {
            "$ref": "#/$defs/StrategyConfig"
          },
          "seed": {
            "type": "number"
          }
        },
        "required": [
          "input",
          "config"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PackOutput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "packDefault",
      "path": [
        "packing",
        "packDefault"
      ],
      "description": "This function packs an input with `DEFAULT_STRATEGY` and its defaults. The default seed is 0.",
      "params": [
        "input",
        "seed"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "seed": {
            "type": "number"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PackOutput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "packFrames",
      "path": [
        "packing",
        "packFrames"
      ],
      "description": "This function packs an input with the strategy of an id, as `packWith` does, and gives the output and each frame of the run.",
      "params": [
        "id",
        "input",
        "options",
        "seed",
        "run"
      ],
      "input": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          },
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "options": {},
          "seed": {
            "type": "number"
          },
          "run": {
            "type": "object",
            "properties": {
              "start": {
                "anyOf": [
                  {
                    "$ref": "#/$defs/LayoutFrame"
                  },
                  {
                    "$ref": "#/$defs/PackOutput"
                  }
                ],
                "description": "The start: a frame or a previous output. It fills `PackContext.previous`. An engine of the mode `incremental` starts from it."
              }
            }
          }
        },
        "required": [
          "id",
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "output": {
            "$ref": "#/$defs/PackOutput"
          },
          "frames": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/LayoutFrame"
            }
          }
        },
        "required": [
          "output",
          "frames"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "packNearRects",
      "path": [
        "packing",
        "packNearRects"
      ],
      "description": "This function packs shapes as groups that are near rectangles (idea S8 of the survey, catalog row `learn-super-patch`), with no learned model.",
      "params": [
        "input",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "options": {
            "$ref": "#/$defs/NearRectsOptions"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PackOutput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "packRasterNofit",
      "path": [
        "packing",
        "packRasterNofit"
      ],
      "description": "This function packs shapes on a grid of cells (idea S3 of the survey, catalog row `nest-raster-brkga`). It is a standalone function, and nothing default uses it.",
      "params": [
        "input",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "options": {
            "$ref": "#/$defs/RasterNofitOptions"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PackOutput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "packSideAnchors",
      "path": [
        "packing",
        "packSideAnchors"
      ],
      "description": "This function packs an input with each anchored item at its side.",
      "params": [
        "input",
        "anchors",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "anchors": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/SideAnchor"
            }
          },
          "options": {
            "$ref": "#/$defs/SideAnchorOptions"
          }
        },
        "required": [
          "input",
          "anchors"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SideAnchorResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "packWith",
      "path": [
        "packing",
        "packWith"
      ],
      "description": "This function packs an input with the strategy of an id. The options go over the defaults of the strategy. The context gets `mulberry32` with the seed. The default seed is 0. The run gives a start frame and a callback of the frames (roadmap item k220). The run is not part of the options, so the config id does not change.",
      "params": [
        "id",
        "input",
        "options",
        "seed",
        "run"
      ],
      "input": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          },
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "options": {},
          "seed": {
            "type": "number"
          },
          "run": {
            "$ref": "#/$defs/PackRun"
          }
        },
        "required": [
          "id",
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PackOutput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "packWork",
      "path": [
        "packing",
        "packWork"
      ],
      "description": "This function gives the work of one output in work units. One work unit is one item in one pack of a single strategy.",
      "params": [
        "input",
        "output"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "output": {
            "$ref": "#/$defs/PackOutput"
          }
        },
        "required": [
          "input",
          "output"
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
      "name": "pairedRatio",
      "path": [
        "packing",
        "pairedRatio"
      ],
      "description": "This function gives the paired ratio of a measure on one input: the value of the candidate against the value of the current default. A ratio above 1 is worse, in the direction of the measure.",
      "params": [
        "candidate",
        "current",
        "direction"
      ],
      "input": {
        "type": "object",
        "properties": {
          "candidate": {
            "type": "number"
          },
          "current": {
            "type": "number"
          },
          "direction": {
            "$ref": "#/$defs/Direction"
          }
        },
        "required": [
          "candidate",
          "current",
          "direction"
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
      "name": "perfectCutOf",
      "path": [
        "packing",
        "perfectCutOf"
      ],
      "description": "This function gives the container and the pieces of an input of `perfect-cut`, at their places in the cut. The pieces are in the order of the boxes of the input, with the ids of the boxes. The pieces tile the container with no free space.",
      "params": [
        "seed",
        "params"
      ],
      "input": {
        "type": "object",
        "properties": {
          "seed": {
            "type": "number"
          },
          "params": {
            "type": "object",
            "properties": {
              "cut": {
                "enum": [
                  "free",
                  "guillotine"
                ]
              },
              "containerSize": {
                "enum": [
                  "fixed",
                  "freeArea",
                  "freeHeight"
                ]
              },
              "count": {
                "type": "number"
              }
            }
          }
        },
        "required": [
          "seed"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "w": {
            "type": "number"
          },
          "h": {
            "type": "number"
          },
          "pieces": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/CutPiece"
            }
          }
        },
        "required": [
          "w",
          "h",
          "pieces"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "pinUnchanged",
      "path": [
        "packing",
        "pinUnchanged"
      ],
      "description": "This function gives a copy of a changed input with each unchanged box locked at its place in the base output. The items match by id.",
      "params": [
        "baseInput",
        "baseOutput",
        "changeInput"
      ],
      "input": {
        "type": "object",
        "properties": {
          "baseInput": {
            "$ref": "#/$defs/PackInput"
          },
          "baseOutput": {
            "$ref": "#/$defs/PackOutput"
          },
          "changeInput": {
            "$ref": "#/$defs/PackInput"
          }
        },
        "required": [
          "baseInput",
          "baseOutput",
          "changeInput"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PinnedInput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "placeRow",
      "path": [
        "packing",
        "placeRow"
      ],
      "description": "This function gives the left edges of the boxes of one row, with the least sum of squared moves. The boxes keep their order, and they stay from 0 to `limit`. Each box adds at most one cluster, so the count of the merges is linear.",
      "params": [
        "targets",
        "widths",
        "limit"
      ],
      "input": {
        "type": "object",
        "properties": {
          "targets": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "widths": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "limit": {
            "type": "number"
          }
        },
        "required": [
          "targets",
          "widths",
          "limit"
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
      "name": "portPoint",
      "path": [
        "packing",
        "portPoint"
      ],
      "description": "This function gives the point of a port on the border of its box, relative to the top-left corner of the box. A port with `x` and `y` gives that point. A port with `side` and `along` gives the point at that fraction of the side. Another port gives `undefined`, because the router picks its point.",
      "params": [
        "box",
        "port"
      ],
      "input": {
        "type": "object",
        "properties": {
          "box": {
            "type": "object",
            "properties": {
              "w": {
                "type": "number"
              },
              "h": {
                "type": "number"
              }
            },
            "required": [
              "w",
              "h"
            ]
          },
          "port": {
            "$ref": "#/$defs/Port"
          }
        },
        "required": [
          "box",
          "port"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Point"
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
      "name": "portfolioCell",
      "path": [
        "packing",
        "portfolioCell"
      ],
      "description": "This function gives the cell of an input for the per-cell portfolio. The function reads only the input, not a corpus id.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PortfolioCell"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "portfolioDefaultMembers",
      "path": [
        "packing",
        "portfolioDefaultMembers"
      ],
      "description": "This function gives the default member count of an input: `defaultMembers` of the sets of its cell, its shape or all the inputs. With a `k`, the count is not more than `k`. A table without the count gives `k`, or 3 without a `k`.",
      "params": [
        "input",
        "k",
        "table"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "k": {
            "type": "number"
          },
          "table": {
            "$ref": "#/$defs/PortfolioSets"
          }
        },
        "required": [
          "input"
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
      "name": "portfolioMembers",
      "path": [
        "packing",
        "portfolioMembers"
      ],
      "description": "This function gives the `k` members of an input for `packPortfolio`. The members are the set of the cell of the input. A thin cell or an unknown cell takes the set of its shape, or the set of all the inputs. The function throws a `RangeError` for a `k` other than 1, 2 or 3.",
      "params": [
        "input",
        "k",
        "table"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "k": {
            "type": "number"
          },
          "table": {
            "$ref": "#/$defs/PortfolioSets"
          }
        },
        "required": [
          "input",
          "k"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/PortfolioEntry"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "portfolioSetOf",
      "path": [
        "packing",
        "portfolioSetOf"
      ],
      "description": "This function gives the sets of an input from a table: the sets of its cell, or of its shape, or of all the inputs.",
      "params": [
        "input",
        "table"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "table": {
            "$ref": "#/$defs/PortfolioSets"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "key": {
            "type": "string"
          },
          "source": {
            "$ref": "#/$defs/PortfolioSetSource"
          },
          "sets": {
            "$ref": "#/$defs/PortfolioCellSets"
          }
        },
        "required": [
          "key",
          "source",
          "sets"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "quantile",
      "path": [
        "packing",
        "quantile"
      ],
      "description": "This function gives the quantile `q` of a list of numbers, with linear interpolation between the sorted values. The position in the sorted list is `(n - 1) * q`. An empty list or a `q` outside 0 to 1 throws a `RangeError`.",
      "params": [
        "values",
        "q"
      ],
      "input": {
        "type": "object",
        "properties": {
          "values": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "q": {
            "type": "number"
          }
        },
        "required": [
          "values",
          "q"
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
      "name": "rasterCell",
      "path": [
        "packing",
        "rasterCell"
      ],
      "description": "This function gives the cell side for a wanted side. The result has 20 significant bits, and it is the largest such value at or under the wanted side. Thus each whole multiple of the result is an exact float. It throws a `RangeError` for a value that is not above 0 and finite.",
      "params": [
        "cell"
      ],
      "input": {
        "type": "object",
        "properties": {
          "cell": {
            "type": "number"
          }
        },
        "required": [
          "cell"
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
      "name": "rasterCover",
      "path": [
        "packing",
        "rasterCover"
      ],
      "description": "This function gives the cover of a region on the grid of the cell side: the outer rounding rule of `packRasterNofit`.",
      "params": [
        "region",
        "cell"
      ],
      "input": {
        "type": "object",
        "properties": {
          "region": {
            "$ref": "#/$defs/Region"
          },
          "cell": {
            "type": "number"
          }
        },
        "required": [
          "region",
          "cell"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RasterCover"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "repackPinned",
      "path": [
        "packing",
        "repackPinned"
      ],
      "description": "This function packs a changed input again, and moves as few boxes as it can (the idea `new-pin-repack`, roadmap item k31). The argument `pack` is any packer that goes around the locked boxes.",
      "params": [
        "baseInput",
        "baseOutput",
        "changeInput",
        "pack"
      ],
      "input": {
        "type": "object",
        "properties": {
          "baseInput": {
            "$ref": "#/$defs/PackInput"
          },
          "baseOutput": {
            "$ref": "#/$defs/PackOutput"
          },
          "changeInput": {
            "$ref": "#/$defs/PackInput"
          },
          "pack": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (input: PackInput) => PackOutput. It reads each parameter as {\"$ref\": \"<name>\"}: input.",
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
                "input"
              ],
              "inputs": [
                {
                  "$ref": "#/$defs/PackInput"
                }
              ],
              "output": {
                "$ref": "#/$defs/PackOutput"
              }
            }
          }
        },
        "required": [
          "baseInput",
          "baseOutput",
          "changeInput",
          "pack"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Repacked"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "round3",
      "path": [
        "packing",
        "round3"
      ],
      "description": "This function rounds the numbers of a file to 3 decimals. A half goes up, and the value `-0` becomes 0.",
      "params": [
        "x"
      ],
      "input": {
        "type": "object",
        "properties": {
          "x": {
            "type": "number"
          }
        },
        "required": [
          "x"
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
      "name": "roundMeasures",
      "path": [
        "packing",
        "roundMeasures"
      ],
      "description": "This function rounds each number of a record of measures with `round3`, as `docs/FORMAT.md` tells. A half goes up, and `-0` becomes 0. The function keeps the other values, and it does not change its argument.",
      "params": [
        "measures"
      ],
      "input": {
        "type": "object",
        "properties": {
          "measures": {
            "type": "object"
          }
        },
        "required": [
          "measures"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object"
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "selectFeatures",
      "path": [
        "packing",
        "selectFeatures"
      ],
      "description": "This function gives the cheap features of an input. The spread is `spreadOf`.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SelectFeatures"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "selectLeaf",
      "path": [
        "packing",
        "selectLeaf"
      ],
      "description": "This function gives the leaf of the features in a table.",
      "params": [
        "features",
        "table"
      ],
      "input": {
        "type": "object",
        "properties": {
          "features": {
            "$ref": "#/$defs/SelectFeatures"
          },
          "table": {
            "$ref": "#/$defs/SelectNode"
          }
        },
        "required": [
          "features"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "leaf": {
            "type": "number"
          },
          "pick": {
            "type": "number"
          }
        },
        "required": [
          "leaf",
          "pick"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "shelfBreaks",
      "path": [
        "packing",
        "shelfBreaks"
      ],
      "description": "This function packs a strip into rows that keep the reading order. Of all the ways to break the order into rows, it takes a way with the least height. It throws a `RangeError` for an input that `shelfBreaksRefusal` refuses.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ShelfBreaksResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "shelfBreaksRefusal",
      "path": [
        "packing",
        "shelfBreaksRefusal"
      ],
      "description": "This function gives the reason that `shelfBreaks` refuses an input, or `null` when it accepts the input. It accepts the same inputs as `sleatorStrip`. The container is a strip of a fixed width with no obstacle and no gap. Each item has no lock and no margin, and fits the width with no turn.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "type": "string"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "shelfFloorCeiling",
      "path": [
        "packing",
        "shelfFloorCeiling"
      ],
      "description": "This function packs a strip with floor-ceiling of Lodi, Martello and Vigo 1999. It throws a `RangeError` for an input that `shelfLevelsRefusal` refuses.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ShelfLevelsResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "shelfKnapsack",
      "path": [
        "packing",
        "shelfKnapsack"
      ],
      "description": "This function packs a strip with the knapsack levels of Lodi, Martello and Vigo 1999. It throws a `RangeError` for an input that `shelfLevelsRefusal` refuses.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ShelfLevelsResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "shelfLevelsRefusal",
      "path": [
        "packing",
        "shelfLevelsRefusal"
      ],
      "description": "This function gives the reason that the level packers of this module refuse an input, or `null` when they accept the input. They accept the same inputs as `sleatorStrip`. The container is a strip of a fixed width with no obstacle and no gap. Each item has no lock and no margin, and fits the width with no turn.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "type": "string"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "shelfOnline",
      "path": [
        "packing",
        "shelfOnline"
      ],
      "description": "This function packs a strip with the online shelf of Baker 1983. Each item takes a place in the reading order of `byRank`, and only the items before it change its place. Thus a prefix of the input gives the same places to its items. It throws a `RangeError` for an input that `shelfOnlineRefusal` refuses, or for a value of `r` out of range.",
      "params": [
        "input",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "options": {
            "$ref": "#/$defs/ShelfOnlineOptions"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ShelfOnlineResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "shelfOnlineRefusal",
      "path": [
        "packing",
        "shelfOnlineRefusal"
      ],
      "description": "This function gives the reason that `shelfOnline` refuses an input, or `null` when it accepts the input. It accepts the same inputs as `sleatorStrip`. The container is a strip of a fixed width with no obstacle and no gap. Each item has no lock and no margin, and fits the width with no turn.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "type": "string"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "shelfSplitFit",
      "path": [
        "packing",
        "shelfSplitFit"
      ],
      "description": "This function packs a strip with split-fit of Coffman, Garey, Johnson and Tarjan 1980. It throws a `RangeError` for an input that `shelfLevelsRefusal` refuses.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ShelfLevelsResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sleatorRefusal",
      "path": [
        "packing",
        "sleatorRefusal"
      ],
      "description": "This function gives the reason that `sleatorStrip` refuses an input, or `null` when it accepts the input.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "type": "string"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sleatorStrip",
      "path": [
        "packing",
        "sleatorStrip"
      ],
      "description": "This function packs a strip with the algorithm of Sleator 1980. It throws a `RangeError` for an input that `sleatorRefusal` refuses.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SleatorResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sortKey",
      "path": [
        "packing",
        "sortKey"
      ],
      "description": "This function gives the key of a sort order for a box of the width `w` and the height `h`. The item with the larger key comes first. The key of `input` is 0 for each box. The key of `ratio-desc` is the longer side over the shorter side, and `Number.MAX_VALUE` for a side of 0. The keys of `perimeter-desc` and `diagonal-desc` keep the order of the perimeter and of the diagonal: they are `w + h` and `w * w + h * h`.",
      "params": [
        "order",
        "w",
        "h"
      ],
      "input": {
        "type": "object",
        "properties": {
          "order": {
            "$ref": "#/$defs/SortOrder"
          },
          "w": {
            "type": "number"
          },
          "h": {
            "type": "number"
          }
        },
        "required": [
          "order",
          "w",
          "h"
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
      "name": "spreadBand",
      "path": [
        "packing",
        "spreadBand"
      ],
      "description": "This function gives the band of a spread statistic by `SPREAD_THRESHOLDS`.",
      "params": [
        "spread"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spread": {
            "type": "number"
          }
        },
        "required": [
          "spread"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SpreadBand"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "spreadOf",
      "path": [
        "packing",
        "spreadOf"
      ],
      "description": "This function gives the spread statistic of an input: the standard deviation of the natural log of `sqrt(w * h)` of each item. An item with no area does not count. Fewer than 2 items with an area give 0.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          }
        },
        "required": [
          "input"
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
      "name": "stabilityUnitOf",
      "path": [
        "packing",
        "stabilityUnitOf"
      ],
      "description": "This function gives the unit `W` of the stability measures `pack.stability.procrustes` and `pack.stability.seed`.",
      "params": [
        "input",
        "output"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "output": {
            "$ref": "#/$defs/PackOutput"
          }
        },
        "required": [
          "input",
          "output"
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
      "name": "startOutputOf",
      "path": [
        "packing",
        "startOutputOf"
      ],
      "description": "This function gives the previous output of a start. A frame gives the placements of its boxes that stay or enter. The size of the output is the far corner of these boxes.",
      "params": [
        "start"
      ],
      "input": {
        "type": "object",
        "properties": {
          "start": {
            "anyOf": [
              {
                "$ref": "#/$defs/LayoutFrame"
              },
              {
                "$ref": "#/$defs/PackOutput"
              }
            ]
          }
        },
        "required": [
          "start"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PackOutput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "supportsCell",
      "path": [
        "packing",
        "supportsCell"
      ],
      "description": "This function tells if `supports` holds each value of a cell. A dimension that the cell does not have is held.",
      "params": [
        "supports",
        "cell"
      ],
      "input": {
        "type": "object",
        "properties": {
          "supports": {
            "$ref": "#/$defs/Supports"
          },
          "cell": {
            "type": "object",
            "properties": {
              "containerSize": {
                "type": "string"
              },
              "containerShape": {
                "type": "string"
              },
              "obstacleMove": {
                "type": "string"
              },
              "itemShape": {
                "type": "string"
              },
              "rotation": {
                "type": "string"
              },
              "order": {
                "type": "string"
              },
              "groups": {
                "type": "string"
              },
              "mode": {
                "type": "string"
              }
            }
          }
        },
        "required": [
          "supports",
          "cell"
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
      "name": "tailShare",
      "path": [
        "packing",
        "tailShare"
      ],
      "description": "This function gives the share of the paired ratios above a limit. An empty list throws a `RangeError`.",
      "params": [
        "ratios",
        "limit"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ratios": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "limit": {
            "type": "number"
          }
        },
        "required": [
          "ratios",
          "limit"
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
      "name": "toPackInput",
      "path": [
        "packing",
        "toPackInput"
      ],
      "description": "This function gives the packing input of a file. The boxes become the items, and the edges go. A file without a container gets `{ fixed: \"none\" }`, so the packer picks the size. It is `toPackInput` of the contract.",
      "params": [
        "file"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "type": "object",
            "properties": {
              "container": {
                "$ref": "#/$defs/LayoutContainer",
                "description": "A router input can have no container."
              },
              "boxes": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/LayoutBox"
                }
              },
              "obstacles": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/Obstacle"
                }
              },
              "gap": {
                "type": "number",
                "description": "The free space between two boxes with their margins. Routes use it."
              },
              "pairGaps": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/PairGap"
                },
                "description": "The distances of some pairs of boxes. An entry replaces the margins and the `gap` for its pair. `canonicalInput` sorts the list."
              }
            },
            "required": [
              "boxes"
            ]
          }
        },
        "required": [
          "file"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PackInput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "treemapHilbert",
      "path": [
        "packing",
        "treemapHilbert"
      ],
      "description": "This function gives the Hilbert treemap of Tak and Cockburn 2013. Each level cuts the items into four groups of near equal weight. The groups go to the four parts of the frame in the order of the Hilbert curve, and each part repeats the step.",
      "params": [
        "nodes",
        "frame"
      ],
      "input": {
        "type": "object",
        "properties": {
          "nodes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/TreemapNode"
            }
          },
          "frame": {
            "$ref": "#/$defs/TreemapFrame"
          }
        },
        "required": [
          "nodes",
          "frame"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/CutPiece"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "treemapMoore",
      "path": [
        "packing",
        "treemapMoore"
      ],
      "description": "This function gives the Moore treemap of Tak and Cockburn 2013. The root of each level uses the Moore curve, a loop of four Hilbert curves. The parts below the root use the Hilbert curve, as in `treemapHilbert`. Thus the first item and the last item of a level are near each other.",
      "params": [
        "nodes",
        "frame"
      ],
      "input": {
        "type": "object",
        "properties": {
          "nodes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/TreemapNode"
            }
          },
          "frame": {
            "$ref": "#/$defs/TreemapFrame"
          }
        },
        "required": [
          "nodes",
          "frame"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/CutPiece"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "treemapPack",
      "path": [
        "packing",
        "treemapPack"
      ],
      "description": "This function packs boxes with a treemap method, as the catalog compares a treemap with a packer. The weight of each box is its area with its margin and the gap. Each box goes to the center of its cell and keeps its size. The cells scale up until each box fits, so the boxes do not overlap.",
      "params": [
        "input",
        "layout"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/PackInput"
          },
          "layout": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function TreemapLayout. It reads each parameter as {\"$ref\": \"<name>\"}: nodes, frame.",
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
                "nodes",
                "frame"
              ],
              "inputs": [
                {
                  "type": "array",
                  "items": {
                    "$ref": "#/$defs/TreemapNode"
                  }
                },
                {
                  "$ref": "#/$defs/TreemapFrame"
                }
              ],
              "output": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/CutPiece"
                }
              }
            }
          }
        },
        "required": [
          "input",
          "layout"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PackOutput"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "treemapPivotMiddle",
      "path": [
        "packing",
        "treemapPivotMiddle"
      ],
      "description": "This function gives the pivot treemap of Shneiderman 2001 with the pivot by middle. The pivot is the item in the middle of the order. The other steps are the steps of `treemapPivotSplit`. The cost is `O(n log n)`, because each step halves the count.",
      "params": [
        "nodes",
        "frame"
      ],
      "input": {
        "type": "object",
        "properties": {
          "nodes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/TreemapNode"
            }
          },
          "frame": {
            "$ref": "#/$defs/TreemapFrame"
          }
        },
        "required": [
          "nodes",
          "frame"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/CutPiece"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "treemapPivotSize",
      "path": [
        "packing",
        "treemapPivotSize"
      ],
      "description": "This function gives the pivot treemap of Shneiderman 2001 with the pivot by size. The pivot is the largest item, so the largest cell has the aspect nearest to 1. The other steps are the steps of `treemapPivotSplit`. The cost is `O(n log n)` on average and `O(n^2)` at most.",
      "params": [
        "nodes",
        "frame"
      ],
      "input": {
        "type": "object",
        "properties": {
          "nodes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/TreemapNode"
            }
          },
          "frame": {
            "$ref": "#/$defs/TreemapFrame"
          }
        },
        "required": [
          "nodes",
          "frame"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/CutPiece"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "treemapPivotSplit",
      "path": [
        "packing",
        "treemapPivotSplit"
      ],
      "description": "This function gives the pivot treemap of Bederson 2002 with the pivot by split size. The pivot has the most equal weights before it and after it. Four items or fewer take the best of the pivot, the quad and the snake layouts. The order of the input is near in the layout, but not exact. The cost is `O(n log n)` on average and `O(n^2)` at most.",
      "params": [
        "nodes",
        "frame"
      ],
      "input": {
        "type": "object",
        "properties": {
          "nodes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/TreemapNode"
            }
          },
          "frame": {
            "$ref": "#/$defs/TreemapFrame"
          }
        },
        "required": [
          "nodes",
          "frame"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/CutPiece"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "treemapSliceDice",
      "path": [
        "packing",
        "treemapSliceDice"
      ],
      "description": "This function gives the slice and dice treemap of Shneiderman 1992. The root cuts along x, and each level of the tree turns the direction. The cells keep the input order. A flat list gives one row of thin cells. The cost is `O(n)`.",
      "params": [
        "nodes",
        "frame"
      ],
      "input": {
        "type": "object",
        "properties": {
          "nodes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/TreemapNode"
            }
          },
          "frame": {
            "$ref": "#/$defs/TreemapFrame"
          }
        },
        "required": [
          "nodes",
          "frame"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/CutPiece"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "treemapSpiral",
      "path": [
        "packing",
        "treemapSpiral"
      ],
      "description": "This function gives the spiral treemap of Tu and Shen 2007. Each level lays its items in strips along the top, the right, the bottom and the left side of the free frame in turn. Thus the order of the input goes around a spiral to the center. Each two items in a row of the input share an edge.",
      "params": [
        "nodes",
        "frame"
      ],
      "input": {
        "type": "object",
        "properties": {
          "nodes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/TreemapNode"
            }
          },
          "frame": {
            "$ref": "#/$defs/TreemapFrame"
          }
        },
        "required": [
          "nodes",
          "frame"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/CutPiece"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "treemapSquarified",
      "path": [
        "packing",
        "treemapSquarified"
      ],
      "description": "This function gives the squarified treemap of Bruls 2000. Each level sorts by weight, from the largest. A row grows along the short side of the free space while its worst aspect does not get higher. The cost is `O(n log n)`.",
      "params": [
        "nodes",
        "frame"
      ],
      "input": {
        "type": "object",
        "properties": {
          "nodes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/TreemapNode"
            }
          },
          "frame": {
            "$ref": "#/$defs/TreemapFrame"
          }
        },
        "required": [
          "nodes",
          "frame"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/CutPiece"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "treemapStrip",
      "path": [
        "packing",
        "treemapStrip"
      ],
      "description": "This function gives the strip treemap of Bederson 2002. The items keep the input order in horizontal strips. An item joins a strip while the mean aspect of the strip does not get higher. The cost is `O(n sqrt n)` on average and `O(n^2)` at most.",
      "params": [
        "nodes",
        "frame",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "nodes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/TreemapNode"
            }
          },
          "frame": {
            "$ref": "#/$defs/TreemapFrame"
          },
          "options": {
            "$ref": "#/$defs/TreemapStripOptions"
          }
        },
        "required": [
          "nodes",
          "frame"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/CutPiece"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "turnItem",
      "path": [
        "packing",
        "turnItem"
      ],
      "description": "This function gives an item after a turn of 90 degrees clockwise, with the y axis down (decision 1 of `docs/PACKER.md`). The width and the height change places. The top-left corner, the id and the other fields stay. The ports, the shape and the margin turn with the item. The function does not change its argument. It is `turnBox` of the contract.",
      "params": [
        "item"
      ],
      "input": {
        "type": "object",
        "properties": {
          "item": {
            "$ref": "#/$defs/LayoutBox"
          }
        },
        "required": [
          "item"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LayoutBox"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "turnPoint",
      "path": [
        "packing",
        "turnPoint"
      ],
      "description": "This function gives a point of a box of height `h` after the turn.",
      "params": [
        "x",
        "y",
        "h"
      ],
      "input": {
        "type": "object",
        "properties": {
          "x": {
            "type": "number"
          },
          "y": {
            "type": "number"
          },
          "h": {
            "type": "number"
          }
        },
        "required": [
          "x",
          "y",
          "h"
        ],
        "additionalProperties": false
      },
      "output": {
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
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "turnPort",
      "path": [
        "packing",
        "turnPort"
      ],
      "description": "This function gives a port of a box of height `h` after the turn. Each value of the port turns, also a port with only `x` or only `y`. The start of a side is its top end or its left end. Thus `left` goes to `top` and `right` goes to `bottom` with `along` changed to `1 - along`. `top` goes to `right` and `bottom` goes to `left` with the same `along`.",
      "params": [
        "port",
        "h"
      ],
      "input": {
        "type": "object",
        "properties": {
          "port": {
            "$ref": "#/$defs/Port"
          },
          "h": {
            "type": "number"
          }
        },
        "required": [
          "port",
          "h"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Port"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "turnRegion",
      "path": [
        "packing",
        "turnRegion"
      ],
      "description": "This function gives a region relative to the origin of a box of height `h` after the turn.",
      "params": [
        "region",
        "h"
      ],
      "input": {
        "type": "object",
        "properties": {
          "region": {
            "$ref": "#/$defs/Region"
          },
          "h": {
            "type": "number"
          }
        },
        "required": [
          "region",
          "h"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Region"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "unsupportedOf",
      "path": [
        "packing",
        "unsupportedOf"
      ],
      "description": "This function gives the first dimension of a cell that `supports` does not hold, or `undefined` when it holds each one.",
      "params": [
        "supports",
        "cell"
      ],
      "input": {
        "type": "object",
        "properties": {
          "supports": {
            "$ref": "#/$defs/Supports"
          },
          "cell": {
            "type": "object",
            "properties": {
              "containerSize": {
                "type": "string"
              },
              "containerShape": {
                "type": "string"
              },
              "obstacleMove": {
                "type": "string"
              },
              "itemShape": {
                "type": "string"
              },
              "rotation": {
                "type": "string"
              },
              "order": {
                "type": "string"
              },
              "groups": {
                "type": "string"
              },
              "mode": {
                "type": "string"
              }
            }
          }
        },
        "required": [
          "supports",
          "cell"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "dimension": {
                "enum": [
                  "containerShape",
                  "containerSize",
                  "groups",
                  "itemShape",
                  "mode",
                  "obstacleMove",
                  "order",
                  "rotation"
                ]
              },
              "value": {
                "type": "string"
              }
            },
            "required": [
              "dimension",
              "value"
            ]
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
      "name": "windowOrder",
      "path": [
        "packing",
        "windowOrder"
      ],
      "description": "This function gives items in a window order (the idea `new-rank-window`, roadmap item k31). Each step takes the tallest of the next `window` items that remain, and the first of them on a tie. A `window` of 1 keeps the input order, and a `window` of the item count gives the sort `height-desc`. No item comes more than `window - 1` places before its input place. The function does not change its argument.",
      "params": [
        "items",
        "window"
      ],
      "input": {
        "type": "object",
        "properties": {
          "items": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "h": {
                  "type": "number"
                }
              },
              "required": [
                "h"
              ]
            }
          },
          "window": {
            "type": "number"
          }
        },
        "required": [
          "items",
          "window"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "h": {
              "type": "number"
            }
          },
          "required": [
            "h"
          ]
        }
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "aspectFit",
      "reason": "input-not-json",
      "detail": "inner: an object with the method pack"
    },
    {
      "name": "compareRects",
      "reason": "output-not-json",
      "detail": "<T>(a: Rect<T>, b: Rect<T>) => number"
    },
    {
      "name": "createContext",
      "reason": "output-not-json",
      "detail": "rng: a function"
    },
    {
      "name": "defaultLayoutOf",
      "reason": "input-not-json",
      "detail": "rects: an instance of the class Rect"
    },
    {
      "name": "freeSpace",
      "reason": "output-not-json",
      "detail": "an object with the method band"
    },
    {
      "name": "fromRects",
      "reason": "input-not-json",
      "detail": "rects: an instance of the class Rect"
    },
    {
      "name": "generator",
      "reason": "output-not-json",
      "detail": "an object with the method withDefaults"
    },
    {
      "name": "graphOrder",
      "reason": "input-not-json",
      "detail": "rects: an instance of the class Rect"
    },
    {
      "name": "orderRects",
      "reason": "input-not-json",
      "detail": "rects: an instance of the class Rect"
    },
    {
      "name": "pack",
      "reason": "input-not-json",
      "detail": "rects: an instance of the class Rect"
    },
    {
      "name": "packFree",
      "reason": "input-not-json",
      "detail": "rects: an instance of the class Rect"
    },
    {
      "name": "packGuillotine",
      "reason": "input-not-json",
      "detail": "rects: an instance of the class Rect"
    },
    {
      "name": "packMaxRects",
      "reason": "input-not-json",
      "detail": "rects: an instance of the class Rect"
    },
    {
      "name": "packParts",
      "reason": "input-not-json",
      "detail": "split: an object with the method split"
    },
    {
      "name": "packPortfolio",
      "reason": "output-not-json",
      "detail": "an object with the method pick"
    },
    {
      "name": "packRows",
      "reason": "input-not-json",
      "detail": "rects: an instance of the class Rect"
    },
    {
      "name": "packShelf",
      "reason": "input-not-json",
      "detail": "rects: an instance of the class Rect"
    },
    {
      "name": "packSkyline",
      "reason": "input-not-json",
      "detail": "rects: an instance of the class Rect"
    },
    {
      "name": "packingMetrics",
      "reason": "input-not-json",
      "detail": "rects: an instance of the class Rect"
    },
    {
      "name": "pushCascade",
      "reason": "input-not-json",
      "detail": "rects: an instance of the class Rect"
    },
    {
      "name": "rectFeatures",
      "reason": "input-not-json",
      "detail": "rects: an instance of the class Rect"
    },
    {
      "name": "strategy",
      "reason": "overlay",
      "detail": "The hand-written procedure packing.strategies covers it: it gives the strategies as data."
    },
    {
      "name": "toRects",
      "reason": "input-not-json",
      "detail": "rects: an instance of the class Rect"
    }
  ],
  "others": {
    "classes": [
      "Rect",
      "UnsupportedCell",
      "UnsupportedShape",
      "Vector"
    ],
    "values": 175,
    "types": 209
  }
};
