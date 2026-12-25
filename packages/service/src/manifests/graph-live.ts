// The manifest of @mark1russell7/service 0.15.2, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/service",
  "version": "0.15.2",
  "entry": "./graph-live",
  "namespace": [
    "service",
    "graphLive"
  ],
  "$defs": {
    "GraphChange": {
      "type": "object",
      "properties": {
        "left": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "These nodes are only in the old graph."
        },
        "came": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "These nodes are only in the new graph."
        },
        "changed": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "These nodes have another type, another config or other dependencies."
        },
        "dependents": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "These nodes did not change, but they hold the value of a node that starts. Thus they start again."
        },
        "kept": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "These nodes keep their work."
        },
        "stop": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "description": "These are the nodes to stop, in layers: the dependents come first."
        },
        "start": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "description": "These are the nodes to start, in layers: the dependencies come first."
        }
      },
      "required": [
        "left",
        "came",
        "changed",
        "dependents",
        "kept",
        "stop",
        "start"
      ]
    },
    "NodeReference": {
      "type": "object",
      "properties": {
        "ref": {
          "type": "string"
        },
        "edge": {
          "enum": [
            "after",
            "hard",
            "soft"
          ]
        }
      },
      "required": [
        "ref"
      ]
    },
    "ServiceNode": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "This id is unique in the service. Other nodes name it."
        },
        "type": {
          "type": "string"
        },
        "dependencies": {
          "anyOf": [
            {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "anyOf": [
                  {
                    "type": "string"
                  },
                  {
                    "$ref": "#/$defs/NodeReference"
                  }
                ]
              }
            },
            {
              "type": "array",
              "items": {
                "anyOf": [
                  {
                    "type": "string"
                  },
                  {
                    "$ref": "#/$defs/NodeReference"
                  }
                ]
              }
            }
          ],
          "description": "These are the nodes that it depends on. Without a declaration, it depends on none."
        }
      },
      "required": [
        "id",
        "type"
      ],
      "additionalProperties": {}
    }
  },
  "procedures": [
    {
      "name": "graphChange",
      "path": [
        "service",
        "graphLive",
        "graphChange"
      ],
      "description": "This function gives the difference of two lists of nodes. A node starts again when it changed. It also starts again when it has a path of hard and soft edges to a node that starts: it then holds an old value. An `after` edge gives no value, thus it starts nothing again. The lists have the sequence of the graphs.",
      "params": [
        "from",
        "to"
      ],
      "input": {
        "type": "object",
        "properties": {
          "from": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ServiceNode"
            }
          },
          "to": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ServiceNode"
            }
          }
        },
        "required": [
          "from",
          "to"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/GraphChange"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "graphLayers",
      "path": [
        "service",
        "graphLive",
        "graphLayers"
      ],
      "description": "This function gives the layers of a list of nodes. Each edge goes from a layer to a lower one, also an `after` edge. Thus the nodes of one layer can start together. It throws an error on a cycle.",
      "params": [
        "nodes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "nodes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ServiceNode"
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
          "items": {
            "type": "string"
          }
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "graphProblems",
      "path": [
        "service",
        "graphLive",
        "graphProblems"
      ],
      "description": "This function gives the problems of a list of nodes, as data. They are two nodes with one id, an edge to an unknown id, and a cycle with its path. A config that is not JSON is a problem too: the function cannot compare two of them.",
      "params": [
        "nodes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "nodes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ServiceNode"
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
          "type": "string"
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
      "name": "liveGraph",
      "reason": "function-parameter",
      "detail": "options.types.start: (given: NodeStart) => RunningNode | Promise<RunningNode>"
    }
  ],
  "others": {
    "classes": [],
    "values": 0,
    "types": 9
  }
};
