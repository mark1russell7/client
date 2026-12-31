// The manifest of @mark1russell7/rigor-testkit 0.3.10, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/rigor-testkit",
  "version": "0.3.10",
  "entry": "./test-plan",
  "namespace": [
    "testkit",
    "testPlan"
  ],
  "$defs": {
    "LimitVerdict": {
      "enum": [
        "held",
        "impossible",
        "open"
      ]
    },
    "MarkedCaseOptions": {
      "type": "object",
      "properties": {
        "mark": {
          "type": "string",
          "description": "The text at the start of a line that marks a test file with split cases, for example `//"
        },
        "shard": {
          "$ref": "#/$defs/Shard",
          "description": "The shard of this run. With no shard, each case runs."
        }
      },
      "required": [
        "mark"
      ]
    },
    "PlanLimit": {
      "type": "object",
      "properties": {
        "seconds": {
          "type": "number",
          "description": "The limit in seconds."
        },
        "verdict": {
          "$ref": "#/$defs/LimitVerdict"
        },
        "tooLong": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The tests that are over the limit alone, sorted. No split helps them: make such a test quicker, or split its cases. The plan then uses the time of the longest of these tests as the limit of the other jobs."
        }
      },
      "required": [
        "seconds",
        "verdict",
        "tooLong"
      ]
    },
    "PlannedTest": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The name of the test, usually the path of its file from the root of the repository. Each name occurs one time."
        },
        "seconds": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "type": "array",
              "items": {
                "type": "number"
              }
            }
          ],
          "description": "The measured time in seconds. A test that splits its cases can have one time for each job. With no time, the test gets `unknownSeconds` of the options."
        },
        "splitCases": {
          "type": "boolean",
          "description": "With `true`, the test is in each job, and each job runs its share of the cases (`caseShare`)."
        },
        "alone": {
          "type": "boolean",
          "description": "With `true`, no other test runs beside this test in its job. Then it holds each worker of the job."
        }
      },
      "required": [
        "id"
      ]
    },
    "ProcessEnv": {
      "type": "object",
      "properties": {},
      "additionalProperties": {
        "type": "string"
      }
    },
    "ReachedTest": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "because": {
          "type": "string",
          "description": "The first changed file that reaches the test. A test with no known files has no such field."
        }
      },
      "required": [
        "id"
      ]
    },
    "ReachedTests": {
      "type": "object",
      "properties": {
        "run": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ReachedTest"
          },
          "description": "The tests to run, sorted by name."
        },
        "skipped": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the tests that the change does not reach, sorted."
        }
      },
      "required": [
        "run",
        "skipped"
      ]
    },
    "Shard": {
      "type": "object",
      "properties": {
        "index": {
          "type": "number",
          "description": "The number of the job, from 1."
        },
        "count": {
          "type": "number"
        }
      },
      "required": [
        "index",
        "count"
      ]
    },
    "TestInputs": {
      "type": "object",
      "properties": {
        "format": {
          "const": "test-inputs/1"
        },
        "test": {
          "type": "string",
          "description": "The path of the test file."
        },
        "files": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The files that the process read or looked for, sorted. A file that does not exist is here too: a new file changes the result."
        },
        "folders": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The folders that the process listed, sorted. The root is an empty text."
        }
      },
      "required": [
        "format",
        "test",
        "files",
        "folders"
      ]
    },
    "TestJob": {
      "type": "object",
      "properties": {
        "index": {
          "type": "number",
          "description": "The number of the job, from 1."
        },
        "tests": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the tests, from the slowest to the quickest. The planned time counts on this order."
        },
        "seconds": {
          "type": "number",
          "description": "The planned time of the job in seconds, with its setup."
        }
      },
      "required": [
        "index",
        "tests",
        "seconds"
      ]
    },
    "TestPlan": {
      "type": "object",
      "properties": {
        "format": {
          "const": "test-plan/1"
        },
        "jobs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/TestJob"
          }
        },
        "limit": {
          "$ref": "#/$defs/PlanLimit",
          "description": "The time limit. A plan with no `limitSeconds` has no such field."
        },
        "unknown": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The tests with no measured time, sorted."
        },
        "slowestShare": {
          "type": "number",
          "description": "The time of the slowest job as a multiple of the mean job. The value 1 is a perfect split."
        }
      },
      "required": [
        "format",
        "jobs",
        "unknown",
        "slowestShare"
      ]
    },
    "TestPlanOptions": {
      "type": "object",
      "properties": {
        "jobs": {
          "type": "number",
          "description": "The count of the jobs. With no count, the plan looks for the fewest jobs that hold `limitSeconds`."
        },
        "limitSeconds": {
          "type": "number",
          "description": "The longest time of a job in seconds, with its setup."
        },
        "maxJobs": {
          "type": "number",
          "description": "The most jobs of a plan with no `jobs`. The default is 256, the most jobs of one matrix of GitHub Actions."
        },
        "workers": {
          "type": "number",
          "description": "The count of the tests that run at the same time in one job. The default is 1."
        },
        "setupSeconds": {
          "type": "number",
          "description": "The time of a job before its first test in seconds, for example the install. The default is 0."
        },
        "unknownSeconds": {
          "type": "number",
          "description": "The time of a test with no measured time. The default is the median of the known times, and 1 when no time is known."
        }
      }
    },
    "TestReach": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The path of the test file from the root of the repository."
        },
        "files": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "Each file that changes the result of the test, from the root: its imports and its reads. With no list, each change reaches the test."
        },
        "folders": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The folders that the test lists, from the root. The root is an empty text. A change of an entry of a folder reaches the test."
        }
      },
      "required": [
        "id"
      ]
    }
  },
  "procedures": [
    {
      "name": "caseShare",
      "path": [
        "testkit",
        "testPlan",
        "caseShare"
      ],
      "description": "This function gives the cases that one job runs of a test with split cases. Each case goes to one job. With no shard, it gives each case.",
      "params": [
        "cases",
        "shard"
      ],
      "input": {
        "type": "object",
        "properties": {
          "cases": {
            "type": "array",
            "items": {}
          },
          "shard": {
            "$ref": "#/$defs/Shard"
          }
        },
        "required": [
          "cases",
          "shard"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {}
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
      "name": "joinSeconds",
      "path": [
        "testkit",
        "testPlan",
        "joinSeconds"
      ],
      "description": "This function joins the times of the jobs of one run. A file of one job gets its time. A file of two jobs or more is a test with split cases, and it gets one time for each job. A job with no such file gives 0.",
      "params": [
        "jobs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "jobs": {
            "type": "array",
            "items": {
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
            }
          }
        },
        "required": [
          "jobs"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "type": "array",
              "items": {
                "type": "number"
              }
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
      "name": "markedCaseShare",
      "path": [
        "testkit",
        "testPlan",
        "markedCaseShare"
      ],
      "description": "This function gives the cases of one shard for a marked test file. `text` is the text of the file.",
      "params": [
        "file",
        "text",
        "cases",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "type": "string"
          },
          "text": {
            "type": "string"
          },
          "cases": {
            "type": "array",
            "items": {}
          },
          "options": {
            "$ref": "#/$defs/MarkedCaseOptions"
          }
        },
        "required": [
          "file",
          "text",
          "cases",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {}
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
      "name": "parseShard",
      "path": [
        "testkit",
        "testPlan",
        "parseShard"
      ],
      "description": "This function reads the text `<index>/<count>`, for example `2/8`. It is the form of the option `--shard` of vitest and Playwright.",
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
        "$ref": "#/$defs/Shard"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "planTests",
      "path": [
        "testkit",
        "testPlan",
        "planTests"
      ],
      "description": "This function plans the jobs of a suite.",
      "params": [
        "tests",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tests": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PlannedTest"
            }
          },
          "options": {
            "$ref": "#/$defs/TestPlanOptions"
          }
        },
        "required": [
          "tests",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/TestPlan"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "playwrightArgs",
      "path": [
        "testkit",
        "testPlan",
        "playwrightArgs"
      ],
      "description": "This function gives the arguments of `playwright test` that select the test files of one job. Playwright reads each argument as a regular expression on the absolute path, so each argument matches the full path of one file.",
      "params": [
        "files",
        "root"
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
          "root": {
            "type": "string"
          }
        },
        "required": [
          "files",
          "root"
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
      "name": "playwrightSeconds",
      "path": [
        "testkit",
        "testPlan",
        "playwrightSeconds"
      ],
      "description": "This function reads the time of each test file from a report of the reporter `json` of Playwright. The time has each retry and each project of the file. `root` is the root of the repository.",
      "params": [
        "report",
        "root"
      ],
      "input": {
        "type": "object",
        "properties": {
          "report": {},
          "root": {
            "type": "string"
          }
        },
        "required": [
          "report",
          "root"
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
              "type": "number"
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
      "name": "reachOf",
      "path": [
        "testkit",
        "testPlan",
        "reachOf"
      ],
      "description": "This function joins the records of the entry `/test-inputs` with the import graph, and gives the reach of each test. The records do not have the imports of a test, so `importsOf` gives them. A test with no record gets no `files`, so it always runs.",
      "params": [
        "tests",
        "records",
        "importsOf"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tests": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "records": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/TestInputs"
            }
          },
          "importsOf": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (test: string) => readonly string[]. It reads each parameter as {\"$ref\": \"<name>\"}: test.",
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
                "test"
              ],
              "inputs": [
                {
                  "type": "string"
                }
              ],
              "output": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            }
          }
        },
        "required": [
          "tests",
          "records",
          "importsOf"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/TestReach"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "reachedTests",
      "path": [
        "testkit",
        "testPlan",
        "reachedTests"
      ],
      "description": "This function selects the tests that a change reaches. A test with no known files always runs, so a missing fact does not skip a test.",
      "params": [
        "tests",
        "changed",
        "everything"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tests": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/TestReach"
            }
          },
          "changed": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "everything": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (path: string) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: path.",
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
                "type": "boolean"
              }
            }
          }
        },
        "required": [
          "tests",
          "changed"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ReachedTests"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "shardFromEnv",
      "path": [
        "testkit",
        "testPlan",
        "shardFromEnv"
      ],
      "description": "This function reads the shard of a run from a variable of the environment. With no text, it gives undefined, and each case runs. A bad text throws.",
      "params": [
        "variable",
        "env"
      ],
      "input": {
        "type": "object",
        "properties": {
          "variable": {
            "type": "string"
          },
          "env": {
            "$ref": "#/$defs/ProcessEnv"
          }
        },
        "required": [
          "variable"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Shard"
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
      "name": "slowestShare",
      "path": [
        "testkit",
        "testPlan",
        "slowestShare"
      ],
      "description": "This function gives the time of the slowest job as a multiple of the mean job. Jobs with no time give 1.",
      "params": [
        "seconds"
      ],
      "input": {
        "type": "object",
        "properties": {
          "seconds": {
            "type": "array",
            "items": {
              "type": "number"
            }
          }
        },
        "required": [
          "seconds"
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
      "name": "vitestSeconds",
      "path": [
        "testkit",
        "testPlan",
        "vitestSeconds"
      ],
      "description": "This function reads the time of each test file from a report of the reporter `json` of vitest. `root` is the root of the repository.",
      "params": [
        "report",
        "root"
      ],
      "input": {
        "type": "object",
        "properties": {
          "report": {},
          "root": {
            "type": "string"
          }
        },
        "required": [
          "report",
          "root"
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
              "type": "number"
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
    }
  ],
  "exempt": [],
  "others": {
    "classes": [],
    "values": 0,
    "types": 12
  }
};
