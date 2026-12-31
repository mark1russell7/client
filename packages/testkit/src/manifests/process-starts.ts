// The manifest of @mark1russell7/rigor-testkit 0.3.10, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/rigor-testkit",
  "version": "0.3.10",
  "entry": "./process-starts",
  "namespace": [
    "testkit",
    "processStarts"
  ],
  "$defs": {
    "FileStarts": {
      "type": "object",
      "properties": {
        "file": {
          "type": "string",
          "description": "The path of the test file, from the root of its package."
        },
        "counts": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          }
        }
      },
      "required": [
        "file",
        "counts"
      ]
    },
    "StartBudgetOptions": {
      "type": "object",
      "properties": {
        "command": {
          "type": "string",
          "description": "The command that the budget counts. The default is `git`."
        },
        "source": {
          "type": "string",
          "description": "The name of the budget file in the message. The default is `the budget file`."
        },
        "advice": {
          "type": "string",
          "description": "A sentence at the end of the message that tells how to start fewer processes."
        },
        "inFull": {
          "type": "boolean",
          "description": "True when each test of the file passed, from `ranInFull`. Then a file budget above `budgetOf` the count also breaks. Thus each gain stays held. The default is false."
        },
        "step": {
          "type": "number",
          "description": "The step of `budgetOf`. The default is 10."
        }
      }
    },
    "StartBudgets": {
      "type": "object",
      "properties": {
        "default": {
          "type": "number"
        },
        "files": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          }
        }
      },
      "required": [
        "default",
        "files"
      ]
    },
    "SuiteTask": {
      "type": "object",
      "properties": {
        "type": {
          "type": "string"
        },
        "mode": {
          "type": "string"
        },
        "result": {
          "type": "object",
          "properties": {
            "state": {
              "type": "string"
            }
          }
        },
        "tasks": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SuiteTask"
          }
        }
      },
      "required": [
        "type",
        "mode"
      ]
    }
  },
  "procedures": [
    {
      "name": "budgetOf",
      "path": [
        "testkit",
        "processStarts",
        "budgetOf"
      ],
      "description": "This function gives the budget of a count of starts: the next multiple of `step` above the count.",
      "params": [
        "count",
        "step"
      ],
      "input": {
        "type": "object",
        "properties": {
          "count": {
            "type": "number"
          },
          "step": {
            "type": "number"
          }
        },
        "required": [
          "count"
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
      "name": "commandName",
      "path": [
        "testkit",
        "processStarts",
        "commandName"
      ],
      "description": "This function gives the name of a command file: its name with no folder and no extension, or `node` for this Node.js.",
      "params": [
        "file"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {}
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
      "name": "lineCommandName",
      "path": [
        "testkit",
        "processStarts",
        "lineCommandName"
      ],
      "description": "This function gives the name of the command of a command line: the first word, or the first part in quotes.",
      "params": [
        "line"
      ],
      "input": {
        "type": "object",
        "properties": {
          "line": {}
        },
        "required": [
          "line"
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
      "name": "parseStartBudgets",
      "path": [
        "testkit",
        "processStarts",
        "parseStartBudgets"
      ],
      "description": "This function reads the text of a budget file: an object with a count `default` and an object `files` of counts. `source` names the file in the messages.",
      "params": [
        "text",
        "source"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "source": {
            "type": "string"
          }
        },
        "required": [
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/StartBudgets"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "ranInFull",
      "path": [
        "testkit",
        "processStarts",
        "ranInFull"
      ],
      "description": "This function tells if each test of the tasks passed, with no filter and no skip. A name filter, `.only`, `.skip` or a failed test gives fewer starts, so then a count below the budget shows no gain.",
      "params": [
        "tasks"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tasks": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/SuiteTask"
            }
          }
        },
        "required": [
          "tasks"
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
      "name": "startBudgetBreak",
      "path": [
        "testkit",
        "processStarts",
        "startBudgetBreak"
      ],
      "description": "This function gives the message for a test file with more starts of the command than its budget, or `undefined`. With `inFull`, it also gives a message for a file budget above `budgetOf` the count.",
      "params": [
        "file",
        "counts",
        "budgets",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "type": "string"
          },
          "counts": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map"
          },
          "budgets": {
            "$ref": "#/$defs/StartBudgets"
          },
          "options": {
            "$ref": "#/$defs/StartBudgetOptions"
          }
        },
        "required": [
          "file",
          "counts",
          "budgets"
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
      "name": "startKey",
      "path": [
        "testkit",
        "processStarts",
        "startKey"
      ],
      "description": "This function gives the key of a start in the count. A git start counts under `git-<command>`, for example `git-ls-files`, so a report shows which git commands start most. The first argument that is not an option, and not the value of `-c` or `-C`, is the git command. Each other start counts under the name of its command.",
      "params": [
        "name",
        "args"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "args": {}
        },
        "required": [
          "name",
          "args"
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
      "name": "startListProblems",
      "path": [
        "testkit",
        "processStarts",
        "startListProblems"
      ],
      "description": "This function gives the problems of a list of the test files that start processes. A suite can keep these files for CI, so a local run stays small. A problem is a test file that starts processes and is not on the list, or a glob of the list with no test file.",
      "params": [
        "files",
        "listed",
        "read",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "files": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "listed": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "read": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (path: string) => string. It reads each parameter as {\"$ref\": \"<name>\"}: path.",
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
                "path"
              ],
              "inputs": [
                {
                  "type": "string"
                }
              ],
              "output": {
                "type": "string"
              }
            }
          },
          "options": {
            "type": "object",
            "properties": {
              "source": {
                "type": "string",
                "description": "The name of the list in the messages. The default is `the list of the process tests`."
              }
            },
            "additionalProperties": false,
            "description": "The procedure does not take options.texts, options.fixtures: they are not JSON."
          }
        },
        "required": [
          "files",
          "listed",
          "read"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "omitted": [
        "options.texts",
        "options.fixtures"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "startsIn",
      "path": [
        "testkit",
        "processStarts",
        "startsIn"
      ],
      "description": "This function gives the count of the starts of the command `name` in the counts: the key `name` and each key `<name>-<command>`.",
      "params": [
        "counts",
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "counts": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "type": "number"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map"
          },
          "name": {
            "type": "string"
          }
        },
        "required": [
          "counts",
          "name"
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
      "name": "startsReport",
      "path": [
        "testkit",
        "processStarts",
        "startsReport"
      ],
      "description": "This function gives the lines of a report: one line for each file, the most starts first, and a line of the sums.",
      "params": [
        "rows"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rows": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/FileStarts"
            }
          }
        },
        "required": [
          "rows"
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
      "name": "countProcessStarts",
      "reason": "overlay",
      "detail": "It wraps `node:child_process` in its own process, and it gives the live map of the counts."
    },
    {
      "name": "startsOf",
      "reason": "overlay",
      "detail": "It reads the counts of its own process. The procedure testkit.processStarts.startsIn reads counts as data."
    },
    {
      "name": "traceGitStarts",
      "reason": "output-not-json",
      "detail": "an object with the method count"
    }
  ],
  "others": {
    "classes": [],
    "values": 1,
    "types": 6
  }
};
