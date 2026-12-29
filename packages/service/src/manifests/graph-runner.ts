// The manifest of @mark1russell7/service 0.15.7, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/service",
  "version": "0.15.7",
  "entry": "./graph-runner",
  "namespace": [
    "service",
    "graphRunner"
  ],
  "$defs": {
    "Backoff": {
      "type": "object",
      "properties": {
        "base": {
          "type": "number",
          "description": "This time is the backoff of the first try."
        },
        "factor": {
          "type": "number",
          "description": "This number multiplies the backoff from one try to the next. The default is 2."
        },
        "cap": {
          "type": "number",
          "description": "This time is the most that a backoff can be, before its jitter. The default is no limit."
        },
        "jitter": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "add"
                },
                "amount": {
                  "type": "number"
                }
              },
              "required": [
                "kind",
                "amount"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "none"
                }
              },
              "required": [
                "kind"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "subtract"
                },
                "fraction": {
                  "type": "number"
                }
              },
              "required": [
                "kind",
                "fraction"
              ]
            }
          ],
          "description": "This jitter gives the random part of each delay. The default is `none`."
        }
      },
      "required": [
        "base"
      ]
    },
    "EdgeKind": {
      "enum": [
        "after",
        "hard",
        "soft"
      ]
    },
    "GraphDifference": {
      "type": "object",
      "properties": {
        "left": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "These nodes are only in the old graph. They stop."
        },
        "came": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "These nodes are only in the new graph. They start."
        },
        "changed": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "These nodes have another type, another config, other settings of the runner or other dependencies. They start again."
        },
        "dependents": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "These nodes did not change, but they need a node of `changed` through hard edges. They start again."
        },
        "kept": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "These nodes keep their work."
        }
      },
      "required": [
        "left",
        "came",
        "changed",
        "dependents",
        "kept"
      ]
    },
    "JsonSchema": {
      "anyOf": [
        {
          "type": "boolean"
        },
        {
          "type": "object",
          "properties": {},
          "additionalProperties": {}
        }
      ]
    },
    "NodeHealth": {
      "enum": [
        "degraded",
        "down",
        "ready"
      ]
    },
    "NodeReadiness": {
      "type": "object",
      "properties": {
        "health": {
          "$ref": "#/$defs/NodeHealth"
        },
        "because": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/NodeReason"
          }
        }
      },
      "required": [
        "health",
        "because"
      ]
    },
    "NodeReason": {
      "type": "object",
      "properties": {
        "node": {
          "type": "string",
          "description": "This id is the node with the cause."
        },
        "check": {
          "type": "string",
          "description": "This text is the check that fails, or the phase of the node."
        },
        "since": {
          "type": "number",
          "description": "This time is the start of the cause, in milliseconds on the clock of the runner."
        },
        "path": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "This path goes from the node of the question to the node of the cause, along the dependencies."
        }
      },
      "required": [
        "node",
        "check",
        "since",
        "path"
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
    "NodeRestart": {
      "type": "object",
      "properties": {
        "rule": {
          "$ref": "#/$defs/RestartRule"
        },
        "backoff": {
          "$ref": "#/$defs/Backoff",
          "description": "This policy gives the delay before each restart. Its times are in milliseconds."
        },
        "limit": {
          "type": "object",
          "properties": {
            "restarts": {
              "type": "number"
            },
            "within": {
              "type": "object",
              "properties": {
                "value": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                }
              },
              "required": [
                "value",
                "unit"
              ]
            }
          },
          "required": [
            "restarts",
            "within"
          ],
          "description": "At most `restarts` restarts occur in each window `within`."
        }
      },
      "required": [
        "rule",
        "backoff",
        "limit"
      ]
    },
    "NodeRole": {
      "enum": [
        "host",
        "policy",
        "resource",
        "source",
        "view"
      ]
    },
    "OwnReason": {
      "type": "object",
      "properties": {
        "check": {
          "type": "string",
          "description": "This text is the check that fails, or the phase of the node."
        },
        "since": {
          "type": "number",
          "description": "This time is the start of the cause, in milliseconds on the clock of the runner."
        }
      },
      "required": [
        "check",
        "since"
      ]
    },
    "PlannedNode": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "type": {
          "type": "string"
        },
        "role": {
          "$ref": "#/$defs/NodeRole"
        },
        "layer": {
          "type": "number",
          "description": "The index of its layer: the longest path of dependencies below the node."
        },
        "edges": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ResolvedEdge"
          }
        },
        "caps": {
          "type": "object",
          "properties": {
            "create": {
              "$ref": "#/$defs/Quantity"
            },
            "start": {
              "$ref": "#/$defs/Quantity"
            },
            "open": {
              "$ref": "#/$defs/Quantity"
            },
            "close": {
              "$ref": "#/$defs/Quantity"
            },
            "drain": {
              "$ref": "#/$defs/Quantity"
            },
            "stop": {
              "$ref": "#/$defs/Quantity"
            }
          },
          "required": [
            "create",
            "start",
            "open",
            "close",
            "drain",
            "stop"
          ],
          "description": "The caps of its role, with the changes of its type and of its record."
        },
        "restart": {
          "$ref": "#/$defs/NodeRestart"
        }
      },
      "required": [
        "id",
        "type",
        "role",
        "layer",
        "edges",
        "caps",
        "restart"
      ]
    },
    "Quantity": {
      "type": "object",
      "properties": {
        "value": {
          "type": "number",
          "description": "This number is the amount, in the unit."
        },
        "unit": {
          "type": "string",
          "description": "This text is the canonical symbol of the unit."
        }
      },
      "required": [
        "value",
        "unit"
      ]
    },
    "ResolvedEdge": {
      "type": "object",
      "properties": {
        "slot": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This name is the slot of the type. An edge `after` has the slot null, because the node gets nothing from it."
        },
        "name": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This name is the field of `deps` that has the value. An edge `after` has the name null."
        },
        "ref": {
          "type": "string"
        },
        "edge": {
          "$ref": "#/$defs/EdgeKind"
        }
      },
      "required": [
        "slot",
        "name",
        "ref",
        "edge"
      ]
    },
    "RestartRule": {
      "enum": [
        "all",
        "dependents",
        "one"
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
      "name": "capsOf",
      "path": [
        "service",
        "graphRunner",
        "capsOf"
      ],
      "description": "This function gives the caps of a type: the caps of its role with its own changes.",
      "params": [
        "type"
      ],
      "input": {
        "type": "object",
        "properties": {
          "type": {
            "type": "object",
            "properties": {
              "role": {
                "$ref": "#/$defs/NodeRole"
              },
              "caps": {
                "type": "object",
                "properties": {
                  "create": {
                    "$ref": "#/$defs/Quantity"
                  },
                  "start": {
                    "$ref": "#/$defs/Quantity"
                  },
                  "open": {
                    "$ref": "#/$defs/Quantity"
                  },
                  "close": {
                    "$ref": "#/$defs/Quantity"
                  },
                  "drain": {
                    "$ref": "#/$defs/Quantity"
                  },
                  "stop": {
                    "$ref": "#/$defs/Quantity"
                  }
                },
                "description": "These caps change the caps of the role."
              }
            },
            "required": [
              "role"
            ]
          }
        },
        "required": [
          "type"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "create": {
            "$ref": "#/$defs/Quantity"
          },
          "start": {
            "$ref": "#/$defs/Quantity"
          },
          "open": {
            "$ref": "#/$defs/Quantity"
          },
          "close": {
            "$ref": "#/$defs/Quantity"
          },
          "drain": {
            "$ref": "#/$defs/Quantity"
          },
          "stop": {
            "$ref": "#/$defs/Quantity"
          }
        },
        "required": [
          "create",
          "start",
          "open",
          "close",
          "drain",
          "stop"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "configOf",
      "path": [
        "service",
        "graphRunner",
        "configOf"
      ],
      "description": "This function gives the config of a node: each field that has a value and that is not `id`, `type`, `dependencies` or `run`.",
      "params": [
        "node"
      ],
      "input": {
        "type": "object",
        "properties": {
          "node": {
            "type": "object",
            "properties": {},
            "additionalProperties": {}
          }
        },
        "required": [
          "node"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "graphDifference",
      "path": [
        "service",
        "graphRunner",
        "graphDifference"
      ],
      "description": "This function gives the difference of a list of nodes and the plan of a new graph. `to` has the records of the new graph. The lists of the old graph have its sequence, and the other lists have the sequence of the new plan.",
      "params": [
        "from",
        "to",
        "plan"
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
          },
          "plan": {
            "type": "object",
            "properties": {
              "nodes": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/PlannedNode"
                },
                "description": "The nodes, in the sequence of the layers."
              }
            },
            "required": [
              "nodes"
            ]
          }
        },
        "required": [
          "from",
          "to",
          "plan"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/GraphDifference"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readinessOf",
      "path": [
        "service",
        "graphRunner",
        "readinessOf"
      ],
      "description": "This function gives the readiness of each node. `nodes` has each node after its dependencies, as the nodes of a plan. `own` gives the causes of a node itself. An edge `after` has no effect.",
      "params": [
        "nodes",
        "own"
      ],
      "input": {
        "type": "object",
        "properties": {
          "nodes": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string"
                },
                "edges": {
                  "type": "array",
                  "items": {
                    "$ref": "#/$defs/ResolvedEdge"
                  }
                }
              },
              "required": [
                "id",
                "edges"
              ]
            }
          },
          "own": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (id: string) => readonly OwnReason[]. It reads each parameter as {\"$ref\": \"<name>\"}: id.",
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
                "id"
              ],
              "inputs": [
                {
                  "type": "string"
                }
              ],
              "output": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/OwnReason"
                }
              }
            }
          }
        },
        "required": [
          "nodes",
          "own"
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
              "$ref": "#/$defs/NodeReadiness"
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
      "name": "shownConfig",
      "path": [
        "service",
        "graphRunner",
        "shownConfig"
      ],
      "description": "This function gives a config that a view can show. The schema of the type marks each secret with `writeOnly`, as `SECRET_SCHEMA` does. A secret reference stays, because it is only a name. Each other secret value becomes `HIDDEN`.",
      "params": [
        "schema",
        "config"
      ],
      "input": {
        "type": "object",
        "properties": {
          "schema": {
            "$ref": "#/$defs/JsonSchema"
          },
          "config": {}
        },
        "required": [
          "schema",
          "config"
        ],
        "additionalProperties": false
      },
      "output": {},
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "touchedNodes",
      "path": [
        "service",
        "graphRunner",
        "touchedNodes"
      ],
      "description": "This function gives the nodes that a restart of a node stops, in the sequence of the layers. The rule `one` gives the node, `dependents` adds each node that needs it through hard edges, and `all` gives the graph. A drain has the rule `dependents`.",
      "params": [
        "nodes",
        "id",
        "rule"
      ],
      "input": {
        "type": "object",
        "properties": {
          "nodes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PlannedNode"
            }
          },
          "id": {
            "type": "string"
          },
          "rule": {
            "$ref": "#/$defs/RestartRule"
          }
        },
        "required": [
          "nodes",
          "id",
          "rule"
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
      "name": "checkGraph",
      "reason": "input-not-json",
      "detail": "options.types: an object with the method get"
    },
    {
      "name": "checkRecords",
      "reason": "input-not-json",
      "detail": "arg1.types: an object with the method get"
    },
    {
      "name": "defineType",
      "reason": "input-not-json",
      "detail": "spec: an object with the method problems"
    },
    {
      "name": "planGraph",
      "reason": "input-not-json",
      "detail": "options.types: an object with the method get"
    },
    {
      "name": "runGraph",
      "reason": "input-not-json",
      "detail": "options.types: an object with the method get"
    },
    {
      "name": "serviceGraph",
      "reason": "output-not-json",
      "detail": "an object with the method node"
    },
    {
      "name": "slot",
      "reason": "output-not-json",
      "detail": "<const Spec extends SlotSpec>(spec: Spec) => Slot<Value, Spec>"
    },
    {
      "name": "typeRecord",
      "reason": "overlay",
      "detail": "It takes a node type, an object with functions. No procedure makes one."
    },
    {
      "name": "typeRegistry",
      "reason": "input-not-json",
      "detail": "types: an object with the method problems"
    }
  ],
  "others": {
    "classes": [
      "GraphError",
      "NodeError"
    ],
    "values": 10,
    "types": 63
  }
};
