// The manifest of @mark1russell7/rigor-testkit 0.3.10, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/rigor-testkit",
  "version": "0.3.10",
  "entry": "./rigs",
  "namespace": [
    "testkit",
    "rigs"
  ],
  "$defs": {
    "CellChange": {
      "type": "object",
      "properties": {
        "key": {
          "type": "string"
        },
        "from": {
          "enum": [
            "gap",
            "gated",
            "planned",
            "ungated"
          ]
        },
        "to": {
          "enum": [
            "gap",
            "gated",
            "planned",
            "ungated"
          ]
        }
      },
      "required": [
        "key"
      ]
    },
    "CellCover": {
      "type": "object",
      "properties": {
        "key": {
          "type": "string",
          "description": "The key of the combination, as `<dimension>=<value>&<dimension>=<value>`, in the order of the dimensions."
        },
        "values": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          }
        },
        "state": {
          "$ref": "#/$defs/CellState"
        },
        "rigs": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the rigs that hold the combination, in the order of the rigs."
        }
      },
      "required": [
        "key",
        "values",
        "state",
        "rigs"
      ]
    },
    "CellState": {
      "enum": [
        "gap",
        "gated",
        "planned",
        "ungated"
      ]
    },
    "CoverageChange": {
      "type": "object",
      "properties": {
        "worse": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/CellChange"
          },
          "description": "The combinations of the two sides whose state is worse than in the baseline."
        },
        "better": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/CellChange"
          },
          "description": "The combinations of the two sides whose state is better than in the baseline."
        },
        "added": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/CellChange"
          },
          "description": "The new combinations, from a new value or a new dimension. A new combination with the state `gap` is a new gap."
        },
        "removed": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/CellChange"
          },
          "description": "The combinations of the baseline that the space or its rules do not have: lost cells."
        },
        "problems": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The problems that stop a comparison: a bad baseline, a strength that is not the same, or the problems of the map."
        },
        "holds": {
          "type": "boolean",
          "description": "True when the coverage holds the baseline: no problem, no worse or removed combination and no new gap. A coverage that is better holds the baseline. Update the baseline to keep the gain."
        }
      },
      "required": [
        "worse",
        "better",
        "added",
        "removed",
        "problems",
        "holds"
      ]
    },
    "GateFilters": {
      "type": "object",
      "properties": {
        "paths": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "paths-ignore": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      }
    },
    "GateJob": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "if": {
          "type": "string",
          "description": "The condition of the job, or an empty text."
        },
        "uses": {
          "type": "string",
          "description": "The workflow that the job calls, for example `./.github/workflows/lab.yml`, or an empty text."
        },
        "steps": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/GateStep"
          }
        }
      },
      "required": [
        "id",
        "if",
        "uses",
        "steps"
      ]
    },
    "GateOptions": {
      "type": "object",
      "properties": {
        "mayRun": {
          "type": "object",
          "description": "This function tells if a job with a condition can start on an event. Give `mayRun` of conventions. The default gives `true` for each condition, so a job with a condition that excludes the event counts as a gate job. One call of a pure procedure, as data, for the function (condition: string, event: string) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: condition, event.",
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
              "condition",
              "event"
            ],
            "inputs": [
              {
                "type": "string"
              },
              {
                "type": "string"
              }
            ],
            "output": {
              "type": "boolean"
            }
          }
        }
      }
    },
    "GateRig": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "state": {
          "type": "string",
          "description": "The state of the rig. Only a rig with the state `built` has a gate to examine."
        },
        "gated": {
          "type": "boolean"
        },
        "runs": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The places where the rig runs. An entry `ci:<file>` names a workflow of its gate."
        },
        "path": {
          "type": "string",
          "description": "The code paths of the rig, separated by commas."
        }
      },
      "required": [
        "id",
        "state",
        "gated"
      ]
    },
    "GateStep": {
      "type": "object",
      "properties": {
        "uses": {
          "type": "string",
          "description": "The action of the step, for example `actions/checkout@v4`, or an empty text for a step with `run`."
        },
        "with": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The inputs of the step."
        }
      },
      "required": [
        "uses",
        "with"
      ]
    },
    "GateWorkflow": {
      "type": "object",
      "properties": {
        "file": {
          "type": "string",
          "description": "The file name in `.github/workflows`, for example `kind.yml`."
        },
        "triggers": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The events of `on`."
        },
        "filters": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/GateFilters"
          },
          "description": "The filters of each event that has one."
        },
        "jobs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/GateJob"
          }
        }
      },
      "required": [
        "file",
        "triggers",
        "filters",
        "jobs"
      ]
    },
    "JoinedRigs": {
      "type": "object",
      "properties": {
        "map": {
          "$ref": "#/$defs/RigMap"
        },
        "problems": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "required": [
        "map",
        "problems"
      ]
    },
    "MatrixSquare": {
      "type": "object",
      "properties": {
        "row": {
          "type": "string"
        },
        "column": {
          "type": "string"
        },
        "state": {
          "enum": [
            "gap",
            "gated",
            "infeasible",
            "planned",
            "ungated"
          ]
        },
        "rigs": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "missing": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The traits that make the pair infeasible: a value of the pair needs the trait, and no value that can go with it gives it. The list is empty for each other state. It is also empty when a `forbid` rule or a conflict of two traits stops the pair."
        }
      },
      "required": [
        "row",
        "column",
        "state",
        "rigs",
        "missing"
      ]
    },
    "PlanFrom": {
      "enum": [
        "all",
        "built",
        "gated"
      ]
    },
    "PlanRun": {
      "type": "object",
      "properties": {
        "key": {
          "type": "string",
          "description": "The key of the cell, as `<dimension>=<value>&...`, with each dimension in the order of the map."
        },
        "cell": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          }
        },
        "rig": {
          "type": "string",
          "description": "The id of the rig that runs the cell."
        }
      },
      "required": [
        "key",
        "cell",
        "rig"
      ]
    },
    "Rig": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "title": {
          "type": "string"
        },
        "repo": {
          "type": "string",
          "description": "The repository of the rig, for example `mark1russell7/rigor`."
        },
        "path": {
          "type": "string",
          "description": "The path of the rig in its repository."
        },
        "runs": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The places where the rig runs, for example `local` or `ci:cells.yml`."
        },
        "state": {
          "$ref": "#/$defs/RigState"
        },
        "gated": {
          "type": "boolean",
          "description": "It is `true` when a gate holds the result of the rig: a break of a cell fails a check."
        },
        "cells": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "description": "The cells of the rig. Each set names each dimension of the space."
        },
        "note": {
          "type": "string"
        }
      },
      "required": [
        "id",
        "state",
        "gated",
        "cells"
      ]
    },
    "RigBaseline": {
      "type": "object",
      "properties": {
        "format": {
          "const": "rigor-rig-baseline/1"
        },
        "strength": {
          "type": "number"
        },
        "cells": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/CellState"
          },
          "description": "The state of each combination that a cell can hold, by its key, in the order of the keys."
        }
      },
      "required": [
        "format",
        "strength",
        "cells"
      ]
    },
    "RigCoverage": {
      "type": "object",
      "properties": {
        "strength": {
          "type": "number"
        },
        "tuples": {
          "type": "number",
          "description": "The count of the combinations that a cell can hold."
        },
        "infeasible": {
          "type": "number",
          "description": "The count of the combinations that no cell can hold."
        },
        "counts": {
          "type": "object",
          "properties": {
            "gated": {
              "type": "number"
            },
            "ungated": {
              "type": "number"
            },
            "planned": {
              "type": "number"
            },
            "gap": {
              "type": "number"
            }
          },
          "required": [
            "gated",
            "ungated",
            "planned",
            "gap"
          ],
          "description": "The count of the combinations in each state."
        },
        "cells": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/CellCover"
          },
          "description": "Each combination that a cell can hold, in the order of `tupleCoverage` of `rigor-generators`."
        },
        "gaps": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/CellCover"
          },
          "description": "The combinations with the state `gap`."
        },
        "single": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The keys of the combinations that only one built rig with a gate holds. A change of that rig can lose them."
        },
        "problems": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The problems of the map, from `rigProblems`. A map with problems gives no trusted coverage."
        }
      },
      "required": [
        "strength",
        "tuples",
        "infeasible",
        "counts",
        "cells",
        "gaps",
        "single",
        "problems"
      ]
    },
    "RigCoverageOptions": {
      "type": "object",
      "properties": {
        "strength": {
          "type": "number",
          "description": "The strength `t`: the count of dimensions of each combination. The default is 2."
        }
      }
    },
    "RigMap": {
      "type": "object",
      "properties": {
        "format": {
          "const": "rigor-rigs/1"
        },
        "dimensions": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "description": "The dimensions of the space, each with its values. The names and the values contain no `&` and no `=`."
        },
        "traits": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/ValueTraits"
            }
          },
          "description": "For each dimension, the traits of some of its values. A cell can exist only when its values give each trait that its values need. For example, a fault that needs `kernel` cannot exist in an environment that does not give `kernel`."
        },
        "forbid": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "array",
              "items": {}
            }
          },
          "description": "More cells that cannot exist, as the rules of `rigor-generators`."
        },
        "rigs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Rig"
          }
        },
        "sources": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RigSource"
          },
          "description": "The files of rig records in other repositories. `joinRigs` adds their rigs to the map."
        }
      },
      "required": [
        "format",
        "dimensions",
        "rigs"
      ]
    },
    "RigPlan": {
      "type": "object",
      "properties": {
        "strength": {
          "type": "number"
        },
        "from": {
          "$ref": "#/$defs/PlanFrom"
        },
        "runs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PlanRun"
          },
          "description": "The runs, in the order of the pick: each run holds the most combinations that the runs before it do not hold."
        },
        "cells": {
          "type": "number",
          "description": "The count of the cells that the rigs of the plan can run. A plan that runs each of them has this count of runs."
        },
        "tuples": {
          "type": "number",
          "description": "The count of the combinations of `t` values that the rigs of the plan hold. The runs hold each of them."
        },
        "problems": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The problems of the map, from `rigProblems`. A map with a problem of its space gives no run."
        }
      },
      "required": [
        "strength",
        "from",
        "runs",
        "cells",
        "tuples",
        "problems"
      ]
    },
    "RigPlanOptions": {
      "type": "object",
      "properties": {
        "strength": {
          "type": "number",
          "description": "The strength `t`: the plan holds each combination of `t` values that its rigs hold. The default is 2."
        },
        "from": {
          "enum": [
            "all",
            "built",
            "gated"
          ],
          "description": "The rigs that the plan can use. The default is `built`."
        },
        "cost": {
          "type": "object",
          "description": "The cost of one run of a cell on a rig, for example its minutes in CI. Each cost is a finite number above 0. The default cost of each run is 1. Thus the default plan has few runs. One call of a pure procedure, as data, for the function (cell: Readonly<Record<string, string>>, rig: Rig) => number. It reads each parameter as {\"$ref\": \"<name>\"}: cell, rig.",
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
              "cell",
              "rig"
            ],
            "inputs": [
              {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "type": "string"
                }
              },
              {
                "$ref": "#/$defs/Rig"
              }
            ],
            "output": {
              "type": "number"
            }
          }
        }
      }
    },
    "RigSource": {
      "type": "object",
      "properties": {
        "repo": {
          "type": "string"
        },
        "path": {
          "type": "string"
        }
      },
      "required": [
        "repo",
        "path"
      ]
    },
    "RigSourceCheck": {
      "type": "object",
      "properties": {
        "source": {
          "$ref": "#/$defs/RigSource"
        },
        "problems": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The problems of the local file: its format, its records, its cells, and the problems that stop the check."
        },
        "change": {
          "$ref": "#/$defs/CoverageChange",
          "description": "The change of the coverage from the read of the source to the local file. It is absent when the check has problems."
        },
        "holds": {
          "type": "boolean",
          "description": "True when the local file has no problem and its change holds the coverage: no worse or lost combination and no new gap."
        }
      },
      "required": [
        "source",
        "problems",
        "holds"
      ]
    },
    "RigState": {
      "enum": [
        "built",
        "planned"
      ]
    },
    "SourceRead": {
      "type": "object",
      "properties": {
        "source": {
          "$ref": "#/$defs/RigSource"
        },
        "text": {
          "type": "string"
        },
        "error": {
          "type": "string"
        }
      },
      "required": [
        "source"
      ]
    },
    "ValueTraits": {
      "type": "object",
      "properties": {
        "gives": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "needs": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      }
    }
  },
  "procedures": [
    {
      "name": "checkRigBaseline",
      "path": [
        "testkit",
        "rigs",
        "checkRigBaseline"
      ],
      "description": "This function gives each problem of a baseline from a record. An empty list means that the baseline is valid.",
      "params": [
        "baseline"
      ],
      "input": {
        "type": "object",
        "properties": {
          "baseline": {}
        },
        "required": [
          "baseline"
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
      "name": "checkRigSource",
      "path": [
        "testkit",
        "rigs",
        "checkRigSource"
      ],
      "description": "This function checks the local file of one source of a map, as the repository of the source changes it. The `reads` are the reads of the sources as they are, for example from their main branches. The function joins the map twice: with the reads, and with `local` in place of the read of its source. It gives the problems of the local file only, thus a problem of another source does not fail the check. Then it compares the two coverages: the change of the local file must not make a combination worse, lose a combination or add a gap. A source with no read, or a read that failed, is a new file.",
      "params": [
        "map",
        "reads",
        "local",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "map": {
            "$ref": "#/$defs/RigMap"
          },
          "reads": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/SourceRead"
            }
          },
          "local": {
            "$ref": "#/$defs/SourceRead"
          },
          "options": {
            "$ref": "#/$defs/RigCoverageOptions"
          }
        },
        "required": [
          "map",
          "reads",
          "local"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RigSourceCheck"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "compareCoverage",
      "path": [
        "testkit",
        "rigs",
        "compareCoverage"
      ],
      "description": "This function compares a coverage with a baseline. The rank of a state is its place in `CELL_STATES`: `gated` is the best and `gap` is the worst. A gate fails when `holds` is false. The lists are in the order of the keys.",
      "params": [
        "baseline",
        "coverage"
      ],
      "input": {
        "type": "object",
        "properties": {
          "baseline": {
            "$ref": "#/$defs/RigBaseline"
          },
          "coverage": {
            "$ref": "#/$defs/RigCoverage"
          }
        },
        "required": [
          "baseline",
          "coverage"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/CoverageChange"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "gateFiles",
      "path": [
        "testkit",
        "rigs",
        "gateFiles"
      ],
      "description": "This function gives the workflow files of the gate of a rig: each entry `ci:<file>` of `runs`, with the text after a space removed.",
      "params": [
        "rig"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rig": {
            "$ref": "#/$defs/GateRig"
          }
        },
        "required": [
          "rig"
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
      "name": "gateProblems",
      "path": [
        "testkit",
        "rigs",
        "gateProblems"
      ],
      "description": "This function gives the problems of the gate of a rig, from the workflows of its repository. A rig that is not built or has no gate gives none. A gated rig must name the workflow files of its gate in `runs` as `ci:<file>`, and each file must exist. A pull request that changes a path of the rig must start a job of a named workflow. The probe tries the path itself and a file `index.ts` in it, thus a pattern for a folder or for its files matches.",
      "params": [
        "rig",
        "workflows",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rig": {
            "$ref": "#/$defs/GateRig"
          },
          "workflows": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/GateWorkflow"
            }
          },
          "options": {
            "$ref": "#/$defs/GateOptions"
          }
        },
        "required": [
          "rig",
          "workflows"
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
      "name": "joinRigs",
      "path": [
        "testkit",
        "rigs",
        "joinRigs"
      ],
      "description": "This function joins the rigs of the sources of a map to the rigs of the map. Each repository is the one home of its rigs. Thus the map cannot have a rig of a repository that is a source. Each source of the map must have one read. A source that gives no good records is a problem, and the joined map does not have its rigs. A rig of a source with a different `repo` is a problem. Give the joined map to `rigProblems`, `rigCoverage` and `rigPlan`. They find the other problems.",
      "params": [
        "map",
        "reads"
      ],
      "input": {
        "type": "object",
        "properties": {
          "map": {
            "$ref": "#/$defs/RigMap"
          },
          "reads": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/SourceRead"
            }
          }
        },
        "required": [
          "map",
          "reads"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/JoinedRigs"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "mapRules",
      "path": [
        "testkit",
        "rigs",
        "mapRules"
      ],
      "description": "This function gives each rule of a map: the rules of its traits, then its other rules.",
      "params": [
        "map"
      ],
      "input": {
        "type": "object",
        "properties": {
          "map": {
            "$ref": "#/$defs/RigMap"
          }
        },
        "required": [
          "map"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "array",
            "items": {}
          }
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "passesPathFilter",
      "path": [
        "testkit",
        "rigs",
        "passesPathFilter"
      ],
      "description": "This function tells if a file passes a path filter, with the meaning of `on.pull_request.paths` and `paths-ignore`. The last pattern that matches the file decides. A pattern that starts with `!` takes a file out again.",
      "params": [
        "file",
        "paths",
        "ignore"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "type": "string"
          },
          "paths": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "ignore": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "file",
          "paths",
          "ignore"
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
      "name": "rigBaseline",
      "path": [
        "testkit",
        "rigs",
        "rigBaseline"
      ],
      "description": "This function makes the baseline of a coverage. The keys are in code point order, so a file of it changes little.",
      "params": [
        "coverage"
      ],
      "input": {
        "type": "object",
        "properties": {
          "coverage": {
            "$ref": "#/$defs/RigCoverage"
          }
        },
        "required": [
          "coverage"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RigBaseline"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "rigCoverage",
      "path": [
        "testkit",
        "rigs",
        "rigCoverage"
      ],
      "description": "This function gives the gap query of a rig map: the state of each combination of `t` values that a cell can hold. A cell of a rig that breaks a rule holds nothing, and `problems` tells it. The combinations come from `tupleCoverage` of `rigor-generators` with the rules of the map. This function throws an `Error` when that package is older than 0.2.10.",
      "params": [
        "map",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "map": {
            "$ref": "#/$defs/RigMap"
          },
          "options": {
            "$ref": "#/$defs/RigCoverageOptions"
          }
        },
        "required": [
          "map"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RigCoverage"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "rigMatrix",
      "path": [
        "testkit",
        "rigs",
        "rigMatrix"
      ],
      "description": "This function gives the matrix of two dimensions of a rig map. Each square is the state of a value of `rows` and a value of `columns`, in the order of their values. A pair that no cell can hold has the state `infeasible`, and `missing` names the traits that it does not get.",
      "params": [
        "map",
        "rows",
        "columns"
      ],
      "input": {
        "type": "object",
        "properties": {
          "map": {
            "$ref": "#/$defs/RigMap"
          },
          "rows": {
            "type": "string"
          },
          "columns": {
            "type": "string"
          }
        },
        "required": [
          "map",
          "rows",
          "columns"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/MatrixSquare"
          }
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "rigPaths",
      "path": [
        "testkit",
        "rigs",
        "rigPaths"
      ],
      "description": "This function gives the code paths of a rig: the parts of `path`, separated by commas.",
      "params": [
        "rig"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rig": {
            "$ref": "#/$defs/GateRig"
          }
        },
        "required": [
          "rig"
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
      "name": "rigPlan",
      "path": [
        "testkit",
        "rigs",
        "rigPlan"
      ],
      "description": "This function gives a run plan of a rig map. The plan has few runs of full cells. The runs hold each combination of `t` values that the rigs hold. The `rigCoverage` gaps stay gaps: a plan cannot hold a combination that no rig holds. Each cell runs on the first rig that holds it. A built rig with a gate comes first, then a built rig, then a planned rig. Rigs of one kind come in the order of the map. The pick is `coveringSubset` of `rigor-generators`. It uses the rules of the map and the costs of `options.cost`. The same map gives the same plan. A plan has no cell that breaks a rule. This function throws a `RangeError` for a bad strength or cost. It throws an `Error` when `rigor-generators` is older than 0.2.10.",
      "params": [
        "map",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "map": {
            "$ref": "#/$defs/RigMap"
          },
          "options": {
            "$ref": "#/$defs/RigPlanOptions"
          }
        },
        "required": [
          "map"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RigPlan"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "rigProblems",
      "path": [
        "testkit",
        "rigs",
        "rigProblems"
      ],
      "description": "This function gives the problems of a rig map, as sentences. It finds a wrong format, a name or a value with `&` or `=`, and a dimension with no value. It finds two rigs with one id, and a trait or a cell of an unknown dimension or value. It finds a cell set that does not name each dimension, and a cell that breaks a rule. A good map gives an empty list.",
      "params": [
        "map"
      ],
      "input": {
        "type": "object",
        "properties": {
          "map": {
            "$ref": "#/$defs/RigMap"
          }
        },
        "required": [
          "map"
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
      "name": "sharedWordProblems",
      "path": [
        "testkit",
        "rigs",
        "sharedWordProblems"
      ],
      "description": "This function compares the words of one dimension in two maps. It gives a problem for each value of `dimension` in `map` that `other` does not have, in the order of `map`. An `other` with no such dimension has none of the values. A second map with its own dimensions uses this check to keep the words of the main map, for example the words of `env`.",
      "params": [
        "map",
        "other",
        "dimension"
      ],
      "input": {
        "type": "object",
        "properties": {
          "map": {
            "$ref": "#/$defs/RigMap"
          },
          "other": {
            "$ref": "#/$defs/RigMap"
          },
          "dimension": {
            "type": "string"
          }
        },
        "required": [
          "map",
          "other",
          "dimension"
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
      "name": "traitRules",
      "path": [
        "testkit",
        "rigs",
        "traitRules"
      ],
      "description": "This function changes the traits of a space into rules. A value that needs a trait cannot be in a cell with no value that gives the trait. The rules are exact: a row breaks a rule only when no value of the row gives a trait that a value needs.",
      "params": [
        "dimensions",
        "traits"
      ],
      "input": {
        "type": "object",
        "properties": {
          "dimensions": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "traits": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "$ref": "#/$defs/ValueTraits"
              }
            }
          }
        },
        "required": [
          "dimensions",
          "traits"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "array",
            "items": {}
          }
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "workflowsStartedBy",
      "path": [
        "testkit",
        "rigs",
        "workflowsStartedBy"
      ],
      "description": "This function gives the workflow files that start a job with work for a pull request that changes `file`. A job with work is a job with a step other than the action `changes`, or a call of a workflow of another repository. The search starts at each workflow with a pull request event whose filter passes the file. It follows each call of a local workflow. The action `changes` of a workflow must pass the file: with no such step, each job of the workflow starts.",
      "params": [
        "file",
        "workflows",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "type": "string"
          },
          "workflows": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/GateWorkflow"
            }
          },
          "options": {
            "$ref": "#/$defs/GateOptions"
          }
        },
        "required": [
          "file",
          "workflows"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "x-procedures-codec": "set"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "readRigSources",
      "reason": "function-parameter",
      "detail": "read: (source: RigSource) => Promise<string>"
    }
  ],
  "others": {
    "classes": [],
    "values": 5,
    "types": 28
  }
};
