// The manifest of @mark1russell7/collections 0.13.6, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/collections",
  "version": "0.13.6",
  "entry": "./graph",
  "namespace": [
    "collections",
    "graph"
  ],
  "$defs": {
    "AlternativePath_Node": {
      "type": "object",
      "properties": {
        "overlap": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The share of the cost of this path on edges of the first path, from 0 to 1. The first path has the overlap 1. A path with the cost 0 uses the share of its edges, and a path with no edges has the overlap 1."
        },
        "nodes": {
          "type": "array",
          "items": {},
          "description": "The nodes of the path, from the source to the target. A path from a node to the same node has one node."
        },
        "edges": {
          "type": "array",
          "items": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "enum": [
                  "Infinity",
                  "-Infinity",
                  "NaN"
                ],
                "x-procedures-codec": "non-finite"
              }
            ]
          },
          "description": "The indices of the edges of the path in the edge list, in the order from the source to the target."
        },
        "cost": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The sum of the weights of the edges of the path, in the order of the path."
        }
      },
      "required": [
        "overlap",
        "nodes",
        "edges",
        "cost"
      ]
    },
    "AlternativePathsOptions_Node": {
      "type": "object",
      "properties": {
        "count": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The largest count of paths in the result, with the first path. A whole number from 1. The default is 3."
        },
        "mode": {
          "enum": [
            "disjoint",
            "penalty"
          ],
          "description": "The rule of the next search."
        },
        "penalty": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The factor of the mode `penalty`: a finite number above 1. The default is 2."
        },
        "maxOverlap": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The largest overlap of a path after the first, from 0 to 1. The result does not keep a path with more overlap, but the search still adds the penalty to its edges. The default is 1, so each new path stays."
        },
        "maxRounds": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The largest count of searches. A whole number from 1. The default is three times `count`."
        },
        "heuristic": {
          "type": "object",
          "description": "This function gives a lower bound of the cost from a node to the target: a finite number from 0. With it, the search is A*. A bound above the true cost gives a path that is not always the shortest. One call of a pure procedure, as data, for the function (node: Node) => number. It reads each parameter as {\"$ref\": \"<name>\"}: node.",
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
              {}
            ],
            "output": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          }
        }
      }
    },
    "AlternativePaths_Node": {
      "type": "object",
      "properties": {
        "paths": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/AlternativePath_Node"
          },
          "description": "The paths, with the cheapest path first. The list is empty when no path goes to the target."
        },
        "rounds": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The count of the searches."
        }
      },
      "required": [
        "paths",
        "rounds"
      ]
    },
    "Antichain_Id": {
      "type": "object",
      "properties": {
        "nodes": {
          "type": "array",
          "items": {},
          "description": "The nodes, in the order of `nodes`. No path goes from one of them to a different one."
        },
        "weight": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The sum of the weights of the nodes."
        }
      },
      "required": [
        "nodes",
        "weight"
      ]
    },
    "ComponentHeightsOptions": {
      "type": "object",
      "properties": {
        "isJoint": {
          "type": "object",
          "description": "This function tells if a node is a joint. A joint stands for a set of edges, not for a real node. A component with only joints adds no height, and it passes the height of its highest target on. The default has no joint. One call of a pure procedure, as data, for the function (node: number) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: node.",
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
                "anyOf": [
                  {
                    "type": "number"
                  },
                  {
                    "enum": [
                      "Infinity",
                      "-Infinity",
                      "NaN"
                    ],
                    "x-procedures-codec": "non-finite"
                  }
                ]
              }
            ],
            "output": {
              "type": "boolean"
            }
          }
        }
      }
    },
    "CriticalPath_K": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "cycle"
            },
            "cycle": {
              "type": "array",
              "items": {}
            }
          },
          "required": [
            "kind",
            "cycle"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "duplicate"
            },
            "task": {}
          },
          "required": [
            "kind"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "missing"
            },
            "task": {},
            "dependency": {}
          },
          "required": [
            "kind"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "ok"
            },
            "length": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ],
              "description": "The length of the schedule: the longest tail of a task, or 0 for no task."
            },
            "order": {
              "type": "array",
              "items": {},
              "description": "The ids in a topological order: each task after its dependencies, and else in the input order."
            },
            "times": {
              "type": "array",
              "items": {
                "type": "array",
                "prefixItems": [
                  {},
                  {
                    "$ref": "#/$defs/TaskTimes"
                  }
                ],
                "minItems": 2,
                "maxItems": 2
              },
              "x-procedures-codec": "map",
              "description": "The times of each task."
            },
            "path": {
              "type": "array",
              "items": {},
              "description": "One critical path: a chain of tasks, each after the one before it, whose durations add up to `length`."
            }
          },
          "required": [
            "kind",
            "length",
            "order",
            "times",
            "path"
          ]
        }
      ]
    },
    "DirectedCycle_Id": {
      "type": "object",
      "properties": {
        "nodes": {
          "type": "array",
          "items": {},
          "description": "Each node of the strongly connected component, in the order of the list of nodes."
        },
        "path": {
          "type": "array",
          "items": {},
          "description": "A shortest cycle through the first node of `nodes`. Its first item and its last item are that node."
        }
      },
      "required": [
        "nodes",
        "path"
      ]
    },
    "HittingSetChoice_T": {
      "type": "object",
      "properties": {
        "elements": {
          "type": "array",
          "items": {},
          "description": "The elements, in the order of their first occurrence in the family."
        },
        "weight": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        }
      },
      "required": [
        "elements",
        "weight"
      ]
    },
    "HittingSetOptions_T": {
      "type": "object",
      "properties": {
        "weight": {
          "type": "object",
          "description": "This function gives the weight of an element: a finite number above 0. The default weight is 1. One call of a pure procedure, as data, for the function (element: T) => number. It reads each parameter as {\"$ref\": \"<name>\"}: element.",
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
              "element"
            ],
            "inputs": [
              {}
            ],
            "output": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          }
        },
        "maxSteps": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The largest count of steps of the search. A step is one choice of an element. The default is 1000000."
        }
      }
    },
    "HittingSet_T": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "elements": {
              "type": "array",
              "items": {},
              "description": "The elements, in the order of their first occurrence in the family."
            },
            "weight": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            },
            "kind": {
              "const": "exact"
            },
            "steps": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          },
          "required": [
            "elements",
            "weight",
            "kind",
            "steps"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "budget"
            },
            "best": {
              "$ref": "#/$defs/HittingSetChoice_T"
            },
            "steps": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          },
          "required": [
            "kind",
            "best",
            "steps"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "none"
            },
            "empty": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          },
          "required": [
            "kind",
            "empty"
          ]
        }
      ]
    },
    "ListScheduleOptions_K_R": {
      "type": "object",
      "properties": {
        "resource": {
          "type": "object",
          "description": "The resource of a task. The default puts each task on one shared resource, `undefined`. One call of a pure procedure, as data, for the function (task: K) => R. It reads each parameter as {\"$ref\": \"<name>\"}: task.",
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
              "task"
            ],
            "inputs": [
              {}
            ],
            "output": {}
          }
        },
        "capacity": {
          "type": "object",
          "description": "The count of units of a resource: a whole number from 1, or `Infinity`. The default is 1. One call of a pure procedure, as data, for the function (resource: R) => number. It reads each parameter as {\"$ref\": \"<name>\"}: resource.",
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
              "resource"
            ],
            "inputs": [
              {}
            ],
            "output": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          }
        },
        "priority": {
          "type": "object",
          "description": "The priority of a task: a ready task with a higher priority starts first. The default is the tail of the task. One call of a pure procedure, as data, for the function (task: K) => number. It reads each parameter as {\"$ref\": \"<name>\"}: task.",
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
              "task"
            ],
            "inputs": [
              {}
            ],
            "output": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          }
        },
        "release": {
          "type": "object",
          "description": "The earliest start of a task, a finite number from 0. The default is 0. One call of a pure procedure, as data, for the function (task: K) => number. It reads each parameter as {\"$ref\": \"<name>\"}: task.",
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
              "task"
            ],
            "inputs": [
              {}
            ],
            "output": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          }
        }
      }
    },
    "ListSchedule_K_R": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "cycle"
            },
            "cycle": {
              "type": "array",
              "items": {}
            }
          },
          "required": [
            "kind",
            "cycle"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "duplicate"
            },
            "task": {}
          },
          "required": [
            "kind"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "missing"
            },
            "task": {},
            "dependency": {}
          },
          "required": [
            "kind"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "ok"
            },
            "makespan": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ],
              "description": "The latest end of a task, or 0 for no task."
            },
            "tasks": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/ScheduledTask_K_R"
              },
              "description": "The tasks by start, and else in the input order."
            },
            "byId": {
              "type": "array",
              "items": {
                "type": "array",
                "prefixItems": [
                  {},
                  {
                    "$ref": "#/$defs/ScheduledTask_K_R"
                  }
                ],
                "minItems": 2,
                "maxItems": 2
              },
              "x-procedures-codec": "map"
            }
          },
          "required": [
            "kind",
            "makespan",
            "tasks",
            "byId"
          ]
        }
      ]
    },
    "OrderedRing_N": {
      "type": "object",
      "properties": {
        "zero": {},
        "one": {},
        "add": {
          "type": "object",
          "description": "One call of a pure procedure, as data, for the function (a: N, b: N) => N. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
              "a",
              "b"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {}
          }
        },
        "sub": {
          "type": "object",
          "description": "One call of a pure procedure, as data, for the function (a: N, b: N) => N. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
              "a",
              "b"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {}
          }
        },
        "mul": {
          "type": "object",
          "description": "One call of a pure procedure, as data, for the function (a: N, b: N) => N. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
              "a",
              "b"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {}
          }
        },
        "compare": {
          "type": "object",
          "description": "This function gives the order of `a` and `b`. The number is below 0 when `a` is less, and above 0 when `a` is more. It is 0 when they are equal, and `NaN` when they have no order. One call of a pure procedure, as data, for the function (a: N, b: N) => number. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
              "a",
              "b"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          }
        }
      },
      "required": [
        "add",
        "sub",
        "mul",
        "compare"
      ]
    },
    "PathEdge_Node": {
      "type": "object",
      "properties": {
        "from": {},
        "to": {},
        "weight": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        }
      },
      "required": [
        "weight"
      ]
    },
    "PathSetReliabilityOptions": {
      "type": "object",
      "properties": {
        "maxSteps": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The largest count of steps. A step is one subproblem of the factoring, or one comparison of two paths. The default is 1000000."
        },
        "interval": {
          "type": "boolean",
          "description": "When true, a factoring that passes `maxSteps` gives the `interval` result, not the `budget` result. The default is false. The work stays near `maxSteps`: after the budget, each new subproblem is open, and no path is compared."
        }
      }
    },
    "PathSetReliability_N": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "budget"
            },
            "steps": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          },
          "required": [
            "kind",
            "steps"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "exact"
            },
            "value": {},
            "importance": {
              "type": "array",
              "items": {}
            },
            "steps": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          },
          "required": [
            "kind",
            "importance",
            "steps"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "interval"
            },
            "low": {},
            "high": {},
            "open": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            },
            "steps": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          },
          "required": [
            "kind",
            "open",
            "steps"
          ]
        }
      ]
    },
    "PeriodScheduleOptions_K_R": {
      "type": "object",
      "properties": {
        "resource": {
          "type": "object",
          "description": "The resource of a task. The default puts each task on one shared resource, `undefined`. One call of a pure procedure, as data, for the function (task: K) => R. It reads each parameter as {\"$ref\": \"<name>\"}: task.",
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
              "task"
            ],
            "inputs": [
              {}
            ],
            "output": {}
          }
        },
        "capacity": {
          "type": "object",
          "description": "The capacity of a resource in a period, a finite number from 0. The default is 1. The schedule uses the function for each period from 0 up to its last period. In each period, it uses the function one time for each resource, in the order in which the tasks name the resources. So a seeded stream of draws gives the same schedule each time. Two plans on the same resources get the same draws. One call of a pure procedure, as data, for the function (resource: R, period: number) => number. It reads each parameter as {\"$ref\": \"<name>\"}: resource, period.",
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
              "resource",
              "period"
            ],
            "inputs": [
              {},
              {
                "anyOf": [
                  {
                    "type": "number"
                  },
                  {
                    "enum": [
                      "Infinity",
                      "-Infinity",
                      "NaN"
                    ],
                    "x-procedures-codec": "non-finite"
                  }
                ]
              }
            ],
            "output": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          }
        },
        "priority": {
          "type": "object",
          "description": "The priority of a task: a ready task with a higher priority gets the capacity first. The default is its tail. One call of a pure procedure, as data, for the function (task: K) => number. It reads each parameter as {\"$ref\": \"<name>\"}: task.",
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
              "task"
            ],
            "inputs": [
              {}
            ],
            "output": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          }
        },
        "release": {
          "type": "object",
          "description": "The earliest period of a task, a whole number from 0. The default is 0. One call of a pure procedure, as data, for the function (task: K) => number. It reads each parameter as {\"$ref\": \"<name>\"}: task.",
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
              "task"
            ],
            "inputs": [
              {}
            ],
            "output": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          }
        },
        "gap": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The count of periods from the end period of the last dependency of a task to its earliest period, a whole number from 1. The default is 1: a task can start in the period after its dependencies end."
        },
        "horizon": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The count of periods after which the schedule stops, a whole number from 0. The default is 100000."
        }
      }
    },
    "PeriodSchedule_K_R": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "cycle"
            },
            "cycle": {
              "type": "array",
              "items": {}
            }
          },
          "required": [
            "kind",
            "cycle"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "duplicate"
            },
            "task": {}
          },
          "required": [
            "kind"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "missing"
            },
            "task": {},
            "dependency": {}
          },
          "required": [
            "kind"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "ok"
            },
            "periods": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ],
              "description": "The count of periods up to the end of the last task: its end period plus 1, or 0 for no task."
            },
            "tasks": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/PeriodTask_K_R"
              },
              "description": "The tasks that ended, by start, and else in the input order."
            },
            "byId": {
              "type": "array",
              "items": {
                "type": "array",
                "prefixItems": [
                  {},
                  {
                    "$ref": "#/$defs/PeriodTask_K_R"
                  }
                ],
                "minItems": 2,
                "maxItems": 2
              },
              "x-procedures-codec": "map"
            },
            "unfinished": {
              "type": "array",
              "items": {},
              "description": "The tasks that did not end before the horizon, in the input order. Empty when each task ended."
            }
          },
          "required": [
            "kind",
            "periods",
            "tasks",
            "byId",
            "unfinished"
          ]
        }
      ]
    },
    "PeriodTask_K_R": {
      "type": "object",
      "properties": {
        "id": {},
        "resource": {},
        "start": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The first period in which the task got capacity, or its ready period for a task with no work."
        },
        "end": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The period in which the work of the task ended."
        },
        "wait": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The count of periods that the task waited for capacity: `start` minus its ready period."
        }
      },
      "required": [
        "start",
        "end",
        "wait"
      ]
    },
    "ReliabilityEdge_Node_N": {
      "type": "object",
      "properties": {
        "from": {},
        "to": {},
        "chance": {
          "description": "The chance that the edge works, from zero to one of the ring."
        }
      }
    },
    "ReliabilityOptions": {
      "type": "object",
      "properties": {
        "hopCap": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The most edges of a path. A longer path does not count. A whole number from 0, or `Infinity`, the default."
        },
        "maxSteps": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The largest count of steps. A step is one edge of the path search, one state of the expansion, or one comparison of two paths in a state. Each step is a bounded amount of work. The default is 1000000."
        }
      }
    },
    "ReliabilityPath_N": {
      "type": "object",
      "properties": {
        "edges": {
          "type": "array",
          "items": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "enum": [
                  "Infinity",
                  "-Infinity",
                  "NaN"
                ],
                "x-procedures-codec": "non-finite"
              }
            ]
          },
          "description": "The indices of the edges of the path, in the order from the source to the target."
        },
        "chance": {
          "description": "The product of the chances of the edges of the path."
        }
      },
      "required": [
        "edges"
      ]
    },
    "ScheduleTask_K": {
      "type": "object",
      "properties": {
        "id": {
          "description": "The id of the task. The functions compare the ids as a `Map` compares its keys."
        },
        "duration": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The length of the task, a finite number from 0. In `periodSchedule` it is the work of the task, in units of the capacity of its resource."
        },
        "after": {
          "type": "array",
          "items": {},
          "x-procedures-codec": "iterable",
          "description": "The ids of the tasks that end before this task starts. An id that comes two times counts one time."
        }
      },
      "required": [
        "duration"
      ]
    },
    "ScheduledTask_K_R": {
      "type": "object",
      "properties": {
        "id": {},
        "resource": {},
        "unit": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The unit of the resource that does the task, from 0. Each unit does one task at a time."
        },
        "start": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        },
        "end": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        },
        "wait": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The time that the task waited for a free unit: `start` minus the time at which it was ready."
        }
      },
      "required": [
        "unit",
        "start",
        "end",
        "wait"
      ]
    },
    "ShortestPathOptions_Node": {
      "type": "object",
      "properties": {
        "heuristic": {
          "type": "object",
          "description": "This function gives a lower bound of the cost from a node to the target: a finite number from 0. With it, the search is A*. A bound above the true cost gives a path that is not always the shortest. One call of a pure procedure, as data, for the function (node: Node) => number. It reads each parameter as {\"$ref\": \"<name>\"}: node.",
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
              {}
            ],
            "output": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          }
        }
      }
    },
    "ShortestPath_Node": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "nodes": {
              "type": "array",
              "items": {},
              "description": "The nodes of the path, from the source to the target. A path from a node to the same node has one node."
            },
            "edges": {
              "type": "array",
              "items": {
                "anyOf": [
                  {
                    "type": "number"
                  },
                  {
                    "enum": [
                      "Infinity",
                      "-Infinity",
                      "NaN"
                    ],
                    "x-procedures-codec": "non-finite"
                  }
                ]
              },
              "description": "The indices of the edges of the path in the edge list, in the order from the source to the target."
            },
            "cost": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ],
              "description": "The sum of the weights of the edges of the path, in the order of the path."
            },
            "kind": {
              "const": "path"
            },
            "steps": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          },
          "required": [
            "nodes",
            "edges",
            "cost",
            "kind",
            "steps"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "none"
            },
            "steps": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          },
          "required": [
            "kind",
            "steps"
          ]
        }
      ]
    },
    "StopOrder": {
      "type": "object",
      "properties": {
        "kind": {
          "enum": [
            "exact",
            "local",
            "none"
          ],
          "description": "The kind of the result: `exact`, `local` or `none`."
        },
        "visits": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/StopVisit"
          },
          "description": "The nodes of the trip in their order, from the start to the end. A round trip ends with the start again."
        },
        "dropped": {
          "type": "array",
          "items": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "enum": [
                  "Infinity",
                  "-Infinity",
                  "NaN"
                ],
                "x-procedures-codec": "non-finite"
              }
            ]
          },
          "description": "The stops that the trip does not visit, because no order fits their windows. They are in ascending order."
        },
        "finish": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The time at the end of the trip: the arrival at a fixed end, or the departure from the last stop."
        },
        "drive": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The sum of the costs of the travel."
        },
        "wait": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The sum of the waits for the windows."
        },
        "lowerBound": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "A lower bound of the objective for the visited stops. For the kind `exact`, it is the objective."
        },
        "gap": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The objective minus `lowerBound`. It is 0 for the kind `exact`."
        },
        "steps": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The count of labels of the exact search, or the count of evaluations of the local search."
        }
      },
      "required": [
        "kind",
        "visits",
        "dropped",
        "finish",
        "drive",
        "wait",
        "lowerBound",
        "gap",
        "steps"
      ]
    },
    "StopOrderInput": {
      "type": "object",
      "properties": {
        "cost": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "anyOf": [
                {
                  "type": "null"
                },
                {
                  "anyOf": [
                    {
                      "type": "number"
                    },
                    {
                      "enum": [
                        "Infinity",
                        "-Infinity",
                        "NaN"
                      ],
                      "x-procedures-codec": "non-finite"
                    }
                  ]
                }
              ]
            }
          },
          "description": "The cost of the travel from node `i` to node `j` is `cost[i][j]`: a finite number from 0, or `null` when there is no way. The matrix is square. The function ignores the diagonal. The matrix can be asymmetric."
        },
        "start": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The node at which the trip starts. The default is 0."
        },
        "end": {
          "anyOf": [
            {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            },
            {
              "const": "start"
            }
          ],
          "description": "The end of the trip. `\"start\"` gives a round trip. A node index gives a fixed end. The default, `undefined`, ends the trip at its last stop."
        },
        "stops": {
          "type": "array",
          "items": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "enum": [
                  "Infinity",
                  "-Infinity",
                  "NaN"
                ],
                "x-procedures-codec": "non-finite"
              }
            ]
          },
          "description": "The nodes to visit. The default is each node except the start and the end."
        },
        "dwell": {
          "type": "array",
          "items": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "enum": [
                  "Infinity",
                  "-Infinity",
                  "NaN"
                ],
                "x-procedures-codec": "non-finite"
              },
              {
                "type": "null",
                "x-procedures-codec": "undefined"
              }
            ]
          },
          "description": "The time of the visit at each stop, a finite number from 0. A missing value is 0. The function ignores the dwell of the start and of a fixed end."
        },
        "windows": {
          "type": "array",
          "items": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "$ref": "#/$defs/StopWindow"
              }
            ]
          },
          "description": "The window of each node. A missing value has no limit. The trip arrives at a fixed end by the `close` of its window. The function ignores the window of the start."
        },
        "startTime": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The time at which the trip leaves the start. The default is 0."
        }
      },
      "required": [
        "cost"
      ]
    },
    "StopOrderOptions": {
      "type": "object",
      "properties": {
        "objective": {
          "enum": [
            "drive",
            "finish"
          ],
          "description": "The value to make smallest after the count of stops. `\"finish\"` is the time at the end, with the waits. `\"drive\"` is the sum of the costs of the travel. The default is `\"finish\"`."
        },
        "exactUpTo": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The largest count of stops of the exact search, a whole number from 0 to 16. The default is 9."
        },
        "maxRounds": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The largest count of passes of the local search, a whole number from 0. The default is 100."
        }
      }
    },
    "StopVisit": {
      "type": "object",
      "properties": {
        "node": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The index of the node in the cost matrix."
        },
        "arrive": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The time of the arrival. For the start, it is the start time."
        },
        "begin": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The time at which the visit begins: the arrival, or the `open` of the window after a wait."
        },
        "leave": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The time at which the trip leaves the node: `begin` plus the dwell."
        },
        "slack": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The largest delay of `begin` that keeps each later window. It can be `Infinity`. For the start, it is the largest delay of the departure."
        }
      },
      "required": [
        "node",
        "arrive",
        "begin",
        "leave",
        "slack"
      ]
    },
    "StopWindow": {
      "type": "object",
      "properties": {
        "open": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The first time at which a visit can begin. An early arrival waits until this time."
        },
        "close": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The last time at which a visit can end. It can be `Infinity`."
        }
      },
      "required": [
        "open",
        "close"
      ]
    },
    "StrongComponents": {
      "type": "object",
      "properties": {
        "of": {
          "type": "array",
          "items": {
            "type": "integer",
            "minimum": -2147483648,
            "maximum": 2147483647
          },
          "x-procedures-codec": "typed-array",
          "x-procedures-typed-array": "Int32Array",
          "description": "The index of the component of each node."
        },
        "list": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          },
          "description": "The nodes of each component, in increasing order. Each component comes after each component that its nodes reach, so the deepest component is first."
        }
      },
      "required": [
        "of",
        "list"
      ]
    },
    "TaskTimes": {
      "type": "object",
      "properties": {
        "earliestStart": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The earliest time at which the task can start: the latest end of its dependencies, or 0."
        },
        "earliestEnd": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "`earliestStart` plus the duration."
        },
        "latestStart": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The latest start that does not make the schedule longer."
        },
        "latestEnd": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "`latestStart` plus the duration."
        },
        "slack": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "`latestStart` minus `earliestStart`, from 0. A task with slack 0 is on a critical path."
        },
        "tail": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ],
          "description": "The length of the longest chain of tasks that starts with this task: its duration plus the longest tail after it."
        }
      },
      "required": [
        "earliestStart",
        "earliestEnd",
        "latestStart",
        "latestEnd",
        "slack",
        "tail"
      ]
    },
    "TwoTerminalReliability_N": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "bounds"
            },
            "best": {},
            "noisyOr": {},
            "paths": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/ReliabilityPath_N"
              }
            },
            "steps": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          },
          "required": [
            "kind",
            "paths",
            "steps"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "exact"
            },
            "value": {},
            "best": {},
            "noisyOr": {},
            "importance": {
              "type": "array",
              "items": {}
            },
            "paths": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/ReliabilityPath_N"
              }
            },
            "steps": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          },
          "required": [
            "kind",
            "importance",
            "paths",
            "steps"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "partial"
            },
            "best": {},
            "paths": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/ReliabilityPath_N"
              }
            },
            "steps": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          },
          "required": [
            "kind",
            "paths",
            "steps"
          ]
        }
      ]
    },
    "WeightedEdge": {
      "type": "object",
      "properties": {
        "a": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        },
        "b": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        },
        "weight": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        }
      },
      "required": [
        "a",
        "b"
      ]
    }
  },
  "procedures": [
    {
      "name": "alternativePaths",
      "path": [
        "collections",
        "graph",
        "alternativePaths"
      ],
      "description": "This function gives a shortest path from `from` to `to`, and different paths after it. Each search after the first changes the weights by the option `mode`, and then searches again.",
      "params": [
        "edges",
        "from",
        "to",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "edges": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PathEdge_Node"
            }
          },
          "from": {},
          "to": {},
          "options": {
            "$ref": "#/$defs/AlternativePathsOptions_Node"
          }
        },
        "required": [
          "edges",
          "from",
          "to"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/AlternativePaths_Node"
      },
      "generics": [
        "Node"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "componentHeights",
      "path": [
        "collections",
        "graph",
        "componentHeights"
      ],
      "description": "This function gives the height of each strongly connected component of a directed graph. The heights are the order of a schedule that evaluates each node after the nodes that its edges reach.",
      "params": [
        "components",
        "start",
        "targets",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "components": {
            "$ref": "#/$defs/StrongComponents",
            "description": "The components from `strongComponentsCompact` of the same graph. The deepest component is first."
          },
          "start": {
            "type": "array",
            "items": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            },
            "description": "The first edge of each node: the edges of `v` go from `start[v]` up to `start[v + 1]`."
          },
          "targets": {
            "type": "array",
            "items": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            },
            "description": "The node that each edge reaches."
          },
          "options": {
            "$ref": "#/$defs/ComponentHeightsOptions",
            "description": "The option `isJoint` marks the nodes that add no height."
          }
        },
        "required": [
          "components",
          "start",
          "targets"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "integer",
          "minimum": -2147483648,
          "maximum": 2147483647
        },
        "x-procedures-codec": "typed-array",
        "x-procedures-typed-array": "Int32Array"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "criticalPath",
      "path": [
        "collections",
        "graph",
        "criticalPath"
      ],
      "description": "This function gives the critical path of the tasks. It gives the earliest and the latest times of each task and its slack. It also gives one chain of tasks whose durations give the length of the schedule. The schedule has no limit of resources.",
      "params": [
        "tasks"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tasks": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ScheduleTask_K"
            },
            "x-procedures-codec": "iterable"
          }
        },
        "required": [
          "tasks"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/CriticalPath_K"
      },
      "generics": [
        "K"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "cycleThrough",
      "path": [
        "collections",
        "graph",
        "cycleThrough"
      ],
      "description": "This function gives a shortest cycle through the node `start` of a directed graph. The result is `undefined` when `start` is on no cycle.",
      "params": [
        "start",
        "successors"
      ],
      "input": {
        "type": "object",
        "properties": {
          "start": {
            "description": "The node that the cycle goes through."
          },
          "successors": {
            "type": "object",
            "description": "The function that gives the nodes that an edge from a node reaches. One call of a pure procedure, as data, for the function (node: Id) => Iterable<Id>. It reads each parameter as {\"$ref\": \"<name>\"}: node.",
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
                {}
              ],
              "output": {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            }
          }
        },
        "required": [
          "start",
          "successors"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "array",
            "items": {}
          },
          {
            "type": "null"
          }
        ]
      },
      "generics": [
        "Id"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "cyclicComponents",
      "path": [
        "collections",
        "graph",
        "cyclicComponents"
      ],
      "description": "This function tells which strongly connected components have a cycle. Such a component has two or more nodes, or one node with an edge to itself.",
      "params": [
        "components",
        "start",
        "targets"
      ],
      "input": {
        "type": "object",
        "properties": {
          "components": {
            "$ref": "#/$defs/StrongComponents",
            "description": "The components from `strongComponentsCompact` of the same graph."
          },
          "start": {
            "type": "array",
            "items": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            },
            "description": "The first edge of each node: the edges of `v` go from `start[v]` up to `start[v + 1]`."
          },
          "targets": {
            "type": "array",
            "items": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            },
            "description": "The node that each edge reaches."
          }
        },
        "required": [
          "components",
          "start",
          "targets"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "boolean"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "directedCycles",
      "path": [
        "collections",
        "graph",
        "directedCycles"
      ],
      "description": "This function gives the cycles of a directed graph: one for each strongly connected component that has a cycle. Use it to tell a person which tasks wait on each other, and on which way.",
      "params": [
        "nodes",
        "successors"
      ],
      "input": {
        "type": "object",
        "properties": {
          "nodes": {
            "type": "array",
            "items": {},
            "x-procedures-codec": "iterable",
            "description": "The nodes. Their order gives the order of the search, and the order in each component."
          },
          "successors": {
            "type": "object",
            "description": "The function that gives the nodes that an edge from a node reaches. One call of a pure procedure, as data, for the function (node: Id) => Iterable<Id>. It reads each parameter as {\"$ref\": \"<name>\"}: node.",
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
                {}
              ],
              "output": {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            }
          }
        },
        "required": [
          "nodes",
          "successors"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/DirectedCycle_Id"
        }
      },
      "generics": [
        "Id"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "hubBreadthFirstOrder",
      "path": [
        "collections",
        "graph",
        "hubBreadthFirstOrder"
      ],
      "description": "This function gives a breadth-first order of the nodes `0` to `n - 1` of an undirected weighted graph.",
      "params": [
        "n",
        "edges",
        "compare"
      ],
      "input": {
        "type": "object",
        "properties": {
          "n": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "enum": [
                  "Infinity",
                  "-Infinity",
                  "NaN"
                ],
                "x-procedures-codec": "non-finite"
              }
            ]
          },
          "edges": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/WeightedEdge"
            }
          },
          "compare": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (i: number, j: number) => number. It reads each parameter as {\"$ref\": \"<name>\"}: i, j.",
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
                "i",
                "j"
              ],
              "inputs": [
                {
                  "anyOf": [
                    {
                      "type": "number"
                    },
                    {
                      "enum": [
                        "Infinity",
                        "-Infinity",
                        "NaN"
                      ],
                      "x-procedures-codec": "non-finite"
                    }
                  ]
                },
                {
                  "anyOf": [
                    {
                      "type": "number"
                    },
                    {
                      "enum": [
                        "Infinity",
                        "-Infinity",
                        "NaN"
                      ],
                      "x-procedures-codec": "non-finite"
                    }
                  ]
                }
              ],
              "output": {
                "anyOf": [
                  {
                    "type": "number"
                  },
                  {
                    "enum": [
                      "Infinity",
                      "-Infinity",
                      "NaN"
                    ],
                    "x-procedures-codec": "non-finite"
                  }
                ]
              }
            }
          }
        },
        "required": [
          "n"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "enum": [
                "Infinity",
                "-Infinity",
                "NaN"
              ],
              "x-procedures-codec": "non-finite"
            }
          ]
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "listSchedule",
      "path": [
        "collections",
        "graph",
        "listSchedule"
      ],
      "description": "This function gives a list schedule of the tasks on resources with a count of units. At each time, each free unit starts the ready task of its resource with the highest priority. A task is ready when its dependencies end and its release time comes. A task keeps its unit from its start to its end.",
      "params": [
        "tasks",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tasks": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ScheduleTask_K"
            },
            "x-procedures-codec": "iterable"
          },
          "options": {
            "$ref": "#/$defs/ListScheduleOptions_K_R"
          }
        },
        "required": [
          "tasks"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ListSchedule_K_R"
      },
      "generics": [
        "K",
        "R"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "maxWeightAntichain",
      "path": [
        "collections",
        "graph",
        "maxWeightAntichain"
      ],
      "description": "This function gives an antichain of a directed acyclic graph with the largest sum of weights. A node `u` comes before a node `v` when a path goes from `u` to `v`. An antichain is a set of nodes with no path between two of them. Thus the nodes of an antichain can occur at the same time. For example, let the nodes be the jobs of a workflow. Let each edge go from a job to a job that needs it. Let the weight be the runners of each job. Then the result is the peak count of runners.",
      "params": [
        "nodes",
        "successors",
        "weight"
      ],
      "input": {
        "type": "object",
        "properties": {
          "nodes": {
            "type": "array",
            "items": {},
            "x-procedures-codec": "iterable",
            "description": "The nodes. Their order gives the order of the result."
          },
          "successors": {
            "type": "object",
            "description": "The function that gives the nodes that an edge from a node reaches. One call of a pure procedure, as data, for the function (node: Id) => Iterable<Id>. It reads each parameter as {\"$ref\": \"<name>\"}: node.",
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
                {}
              ],
              "output": {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            }
          },
          "weight": {
            "type": "object",
            "description": "The weight of a node: a whole number from 0. The default is 1. One call of a pure procedure, as data, for the function (node: Id) => number. It reads each parameter as {\"$ref\": \"<name>\"}: node.",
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
                {}
              ],
              "output": {
                "anyOf": [
                  {
                    "type": "number"
                  },
                  {
                    "enum": [
                      "Infinity",
                      "-Infinity",
                      "NaN"
                    ],
                    "x-procedures-codec": "non-finite"
                  }
                ]
              }
            }
          }
        },
        "required": [
          "nodes",
          "successors"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Antichain_Id"
      },
      "generics": [
        "Id"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "minimumHittingSet",
      "path": [
        "collections",
        "graph",
        "minimumHittingSet"
      ],
      "description": "This function gives a hitting set of a family of sets with the smallest sum of weights. A hitting set has one or more elements of each set of the family. It is the vertex cover of a hypergraph.",
      "params": [
        "sets",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "sets": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {},
              "x-procedures-codec": "iterable"
            },
            "x-procedures-codec": "iterable"
          },
          "options": {
            "$ref": "#/$defs/HittingSetOptions_T"
          }
        },
        "required": [
          "sets"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/HittingSet_T"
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
      "name": "pathSetReliability",
      "path": [
        "collections",
        "graph",
        "pathSetReliability"
      ],
      "description": "This function gives the chance that each edge of one path or more of `paths` works. Each edge works or fails alone, with its chance in `chances`. A path is a list of the indices of its edges, in any order.",
      "params": [
        "paths",
        "chances",
        "ring",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "paths": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "anyOf": [
                  {
                    "type": "number"
                  },
                  {
                    "enum": [
                      "Infinity",
                      "-Infinity",
                      "NaN"
                    ],
                    "x-procedures-codec": "non-finite"
                  }
                ]
              }
            }
          },
          "chances": {
            "type": "array",
            "items": {}
          },
          "ring": {
            "$ref": "#/$defs/OrderedRing_N"
          },
          "options": {
            "$ref": "#/$defs/PathSetReliabilityOptions"
          }
        },
        "required": [
          "paths",
          "chances",
          "ring"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PathSetReliability_N"
      },
      "generics": [
        "N"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "periodSchedule",
      "path": [
        "collections",
        "graph",
        "periodSchedule"
      ],
      "description": "This function gives a schedule of the tasks by periods, for example by days. Each resource has a capacity in each period, for example the count of items that a team ends on a day, drawn by a seed. In each period, the capacity of a resource goes first to its started tasks, in the order of their start. Then it goes to its ready tasks by priority. A task ends in the period in which it gets the last part of its work.",
      "params": [
        "tasks",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tasks": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ScheduleTask_K"
            },
            "x-procedures-codec": "iterable"
          },
          "options": {
            "$ref": "#/$defs/PeriodScheduleOptions_K_R"
          }
        },
        "required": [
          "tasks"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PeriodSchedule_K_R"
      },
      "generics": [
        "K",
        "R"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "postorder",
      "path": [
        "collections",
        "graph",
        "postorder"
      ],
      "description": "This function gives a node and the nodes that it reaches, each after the nodes that its edges reach. This order is the postorder of a depth-first search. Only an edge that closes a cycle goes to a node that is later in the order.",
      "params": [
        "from",
        "successors"
      ],
      "input": {
        "type": "object",
        "properties": {
          "from": {
            "description": "The node where the search starts. It is the last node of the order."
          },
          "successors": {
            "type": "object",
            "description": "The function that gives the nodes that an edge from a node reaches. One call of a pure procedure, as data, for the function (node: Id) => Iterable<Id> | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: node.",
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
                {}
              ],
              "output": {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              },
              "undefinedForNull": true
            }
          }
        },
        "required": [
          "from",
          "successors"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {}
      },
      "generics": [
        "Id"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "reachableCompact",
      "path": [
        "collections",
        "graph",
        "reachableCompact"
      ],
      "description": "This function gives the nodes that a set of nodes reaches in a directed graph, in its compact form. The set itself is in the answer. The edges of the node `v` go to the items of `targets` from `start[v]` up to `start[v + 1]`.",
      "params": [
        "n",
        "start",
        "targets",
        "from"
      ],
      "input": {
        "type": "object",
        "properties": {
          "n": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "enum": [
                  "Infinity",
                  "-Infinity",
                  "NaN"
                ],
                "x-procedures-codec": "non-finite"
              }
            ],
            "description": "The count of the nodes."
          },
          "start": {
            "type": "array",
            "items": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            },
            "description": "The first edge of each node, and the end of the last edges."
          },
          "targets": {
            "type": "array",
            "items": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            },
            "description": "The node that each edge reaches."
          },
          "from": {
            "type": "array",
            "items": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            },
            "x-procedures-codec": "iterable",
            "description": "The nodes where the search starts. A repeated node counts one time."
          }
        },
        "required": [
          "n",
          "start",
          "targets",
          "from"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "integer",
          "minimum": 0,
          "maximum": 255
        },
        "x-procedures-codec": "typed-array",
        "x-procedures-typed-array": "Uint8Array"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "shortestPath",
      "path": [
        "collections",
        "graph",
        "shortestPath"
      ],
      "description": "This function gives the path with the smallest cost from `from` to `to`, by the algorithm of Dijkstra on a binary heap. With the option `heuristic`, the search is A*.",
      "params": [
        "edges",
        "from",
        "to",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "edges": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PathEdge_Node"
            }
          },
          "from": {},
          "to": {},
          "options": {
            "$ref": "#/$defs/ShortestPathOptions_Node"
          }
        },
        "required": [
          "edges",
          "from",
          "to"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ShortestPath_Node"
      },
      "generics": [
        "Node"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "stopOrder",
      "path": [
        "collections",
        "graph",
        "stopOrder"
      ],
      "description": "This function gives the order of the stops of a trip that visits the most stops in their windows. For the same count, it makes the objective smallest.",
      "params": [
        "input",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/StopOrderInput"
          },
          "options": {
            "$ref": "#/$defs/StopOrderOptions"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/StopOrder"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "strongComponentsCompact",
      "path": [
        "collections",
        "graph",
        "strongComponentsCompact"
      ],
      "description": "This function gives the strongly connected components of the directed graph of the nodes `0` to `n - 1`, in its compact form. The edges of the node `v` go to the items of `targets` from `start[v]` up to `start[v + 1]`.",
      "params": [
        "n",
        "start",
        "targets"
      ],
      "input": {
        "type": "object",
        "properties": {
          "n": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "enum": [
                  "Infinity",
                  "-Infinity",
                  "NaN"
                ],
                "x-procedures-codec": "non-finite"
              }
            ]
          },
          "start": {
            "type": "array",
            "items": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          },
          "targets": {
            "type": "array",
            "items": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "enum": [
                    "Infinity",
                    "-Infinity",
                    "NaN"
                  ],
                  "x-procedures-codec": "non-finite"
                }
              ]
            }
          }
        },
        "required": [
          "n",
          "start",
          "targets"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/StrongComponents"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "stronglyConnectedComponents",
      "path": [
        "collections",
        "graph",
        "stronglyConnectedComponents"
      ],
      "description": "This function gives the strongly connected components of a directed graph, with the nodes and a function that gives the successors of a node. It uses `strongComponentsCompact`, so it keeps its own stack too.",
      "params": [
        "nodes",
        "successors"
      ],
      "input": {
        "type": "object",
        "properties": {
          "nodes": {
            "type": "array",
            "items": {},
            "x-procedures-codec": "iterable",
            "description": "The nodes. Their order gives the order of the search, and the order in each component."
          },
          "successors": {
            "type": "object",
            "description": "The function that gives the nodes that an edge from a node reaches. One call of a pure procedure, as data, for the function (node: Id) => Iterable<Id>. It reads each parameter as {\"$ref\": \"<name>\"}: node.",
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
                {}
              ],
              "output": {
                "type": "array",
                "items": {},
                "x-procedures-codec": "iterable"
              }
            }
          }
        },
        "required": [
          "nodes",
          "successors"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "items": {}
        }
      },
      "generics": [
        "Id"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "twoTerminalReliability",
      "path": [
        "collections",
        "graph",
        "twoTerminalReliability"
      ],
      "description": "This function gives the chance that the target gets a signal from the source. Each edge works or fails alone, with its chance. The signal goes along a path of `hopCap` edges or fewer, with each edge of the path working. A path goes through no node two times.",
      "params": [
        "edges",
        "source",
        "target",
        "ring",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "edges": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ReliabilityEdge_Node_N"
            }
          },
          "source": {},
          "target": {},
          "ring": {
            "$ref": "#/$defs/OrderedRing_N"
          },
          "options": {
            "$ref": "#/$defs/ReliabilityOptions"
          }
        },
        "required": [
          "edges",
          "source",
          "target",
          "ring"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/TwoTerminalReliability_N"
      },
      "generics": [
        "Node",
        "N"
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
    "values": 2,
    "types": 37
  }
};
