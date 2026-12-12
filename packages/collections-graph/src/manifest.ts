// The manifest of @mark1russell7/collections 0.12.6, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/collections",
  "version": "0.12.6",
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
          "type": "number",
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
            "type": "number"
          },
          "description": "The indices of the edges of the path in the edge list, in the order from the source to the target."
        },
        "cost": {
          "type": "number",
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
          "type": "number",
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
          "type": "number",
          "description": "The factor of the mode `penalty`: a finite number above 1. The default is 2."
        },
        "maxOverlap": {
          "type": "number",
          "description": "The largest overlap of a path after the first, from 0 to 1. The result does not keep a path with more overlap, but the search still adds the penalty to its edges. The default is 1, so each new path stays."
        },
        "maxRounds": {
          "type": "number",
          "description": "The largest count of searches. A whole number from 1. The default is three times `count`."
        },
        "heuristic": {
          "type": "object",
          "description": "This function gives a lower bound of the cost from a node to the target: a finite number from 0. With it, the search is A*. A bound above the true cost gives a path that is not always the shortest.",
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
              "type": "number"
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
          }
        },
        "rounds": {
          "type": "number"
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
          "type": "number",
          "description": "The sum of the weights of the nodes."
        }
      },
      "required": [
        "nodes",
        "weight"
      ]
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
              "type": "number",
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
    "HittingSetChoice_T": {
      "type": "object",
      "properties": {
        "elements": {
          "type": "array",
          "items": {},
          "description": "The elements, in the order of their first occurrence in the family."
        },
        "weight": {
          "type": "number"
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
          "description": "This function gives the weight of an element: a finite number above 0. The default weight is 1.",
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
              "type": "number"
            }
          }
        },
        "maxSteps": {
          "type": "number",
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
              "type": "number"
            },
            "kind": {
              "const": "exact"
            },
            "steps": {
              "type": "number"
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
              "type": "number"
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
              "type": "number"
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
          "description": "The resource of a task. The default puts each task on one shared resource, `undefined`.",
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
          "description": "The count of units of a resource: a whole number from 1, or `Infinity`. The default is 1.",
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
              "type": "number"
            }
          }
        },
        "priority": {
          "type": "object",
          "description": "The priority of a task: a ready task with a higher priority starts first. The default is the tail of the task.",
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
              "type": "number"
            }
          }
        },
        "release": {
          "type": "object",
          "description": "The earliest start of a task, a finite number from 0. The default is 0.",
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
              "type": "number"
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
              "type": "number",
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
          "description": "This function gives the order of `a` and `b`. The number is below 0 when `a` is less, and above 0 when `a` is more. It is 0 when they are equal, and `NaN` when they have no order.",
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
              "type": "number"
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
    "OrderedRing_N_2": {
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
          "description": "This function gives the order of `a` and `b`. The number is below 0 when `a` is less, and above 0 when `a` is more. It is 0 when they are equal, and `NaN` when they have no order.",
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
              "type": "number"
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
          "type": "number"
        }
      },
      "required": [
        "weight"
      ]
    },
    "PathEdge_Node_2": {
      "type": "object",
      "properties": {
        "from": {},
        "to": {},
        "weight": {
          "type": "number"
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
          "type": "number",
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
              "type": "number"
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
              "type": "number"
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
              "type": "number"
            },
            "steps": {
              "type": "number"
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
          "description": "The resource of a task. The default puts each task on one shared resource, `undefined`.",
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
          "description": "The capacity of a resource in a period, a finite number from 0. The default is 1. The schedule uses the function for each period from 0 up to its last period. In each period, it uses the function one time for each resource, in the order in which the tasks name the resources. So a seeded stream of draws gives the same schedule each time. Two plans on the same resources get the same draws.",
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
                "type": "number"
              }
            ],
            "output": {
              "type": "number"
            }
          }
        },
        "priority": {
          "type": "object",
          "description": "The priority of a task: a ready task with a higher priority gets the capacity first. The default is its tail.",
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
              "type": "number"
            }
          }
        },
        "release": {
          "type": "object",
          "description": "The earliest period of a task, a whole number from 0. The default is 0.",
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
              "type": "number"
            }
          }
        },
        "gap": {
          "type": "number",
          "description": "The count of periods from the end period of the last dependency of a task to its earliest period, a whole number from 1. The default is 1: a task can start in the period after its dependencies end."
        },
        "horizon": {
          "type": "number",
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
              "type": "number",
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
          "type": "number",
          "description": "The first period in which the task got capacity, or its ready period for a task with no work."
        },
        "end": {
          "type": "number",
          "description": "The period in which the work of the task ended."
        },
        "wait": {
          "type": "number",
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
          "type": "number",
          "description": "The most edges of a path. A longer path does not count. A whole number from 0, or `Infinity`, the default."
        },
        "maxSteps": {
          "type": "number",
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
            "type": "number"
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
          "type": "number",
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
    "ScheduleTask_K_2": {
      "type": "object",
      "properties": {
        "id": {
          "description": "The id of the task. The functions compare the ids as a `Map` compares its keys."
        },
        "duration": {
          "type": "number",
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
    "ScheduleTask_K_3": {
      "type": "object",
      "properties": {
        "id": {
          "description": "The id of the task. The functions compare the ids as a `Map` compares its keys."
        },
        "duration": {
          "type": "number",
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
          "type": "number",
          "description": "The unit of the resource that does the task, from 0. Each unit does one task at a time."
        },
        "start": {
          "type": "number"
        },
        "end": {
          "type": "number"
        },
        "wait": {
          "type": "number",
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
          "description": "This function gives a lower bound of the cost from a node to the target: a finite number from 0. With it, the search is A*. A bound above the true cost gives a path that is not always the shortest.",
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
              "type": "number"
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
                "type": "number"
              },
              "description": "The indices of the edges of the path in the edge list, in the order from the source to the target."
            },
            "cost": {
              "type": "number",
              "description": "The sum of the weights of the edges of the path, in the order of the path."
            },
            "kind": {
              "const": "path"
            },
            "steps": {
              "type": "number"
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
              "type": "number"
            }
          },
          "required": [
            "kind",
            "steps"
          ]
        }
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
              "type": "number"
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
          "type": "number",
          "description": "The earliest time at which the task can start: the latest end of its dependencies, or 0."
        },
        "earliestEnd": {
          "type": "number",
          "description": "`earliestStart` plus the duration."
        },
        "latestStart": {
          "type": "number",
          "description": "The latest start that does not make the schedule longer."
        },
        "latestEnd": {
          "type": "number",
          "description": "`latestStart` plus the duration."
        },
        "slack": {
          "type": "number",
          "description": "`latestStart` minus `earliestStart`, from 0. A task with slack 0 is on a critical path."
        },
        "tail": {
          "type": "number",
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
              "type": "number"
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
              "type": "number"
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
              "type": "number"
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
            "type": "number"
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
                  "type": "number"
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
        },
        "required": [
          "n"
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
              "$ref": "#/$defs/ScheduleTask_K_2"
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
            "description": "The function that gives the nodes that an edge from a node reaches.",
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
            "description": "The weight of a node: a whole number from 0. The default is 1.",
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
                "type": "number"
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
                "type": "number"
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
              "$ref": "#/$defs/ScheduleTask_K_3"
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
              "$ref": "#/$defs/PathEdge_Node_2"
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
            "type": "number"
          },
          "start": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "targets": {
            "type": "array",
            "items": {
              "type": "number"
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
            "description": "The function that gives the nodes that an edge from a node reaches.",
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
            "$ref": "#/$defs/OrderedRing_N_2"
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
  "exempt": [
    {
      "name": "stopOrder",
      "reason": "overlay",
      "detail": "Its output can hold Infinity in the field slack of a visit, and JSON has no form for a number that is not finite. Item d40-number-codec gives such a number a JSON form."
    }
  ],
  "others": {
    "classes": [],
    "values": 2,
    "types": 35
  }
};
