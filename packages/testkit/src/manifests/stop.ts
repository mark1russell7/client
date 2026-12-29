// The manifest of @mark1russell7/rigor-testkit 0.3.10, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/rigor-testkit",
  "version": "0.3.10",
  "entry": "./stop",
  "namespace": [
    "testkit",
    "stop"
  ],
  "$defs": {
    "ChildExit": {
      "type": "object",
      "properties": {
        "code": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ]
        },
        "signal": {
          "enum": [
            null,
            "SIGABRT",
            "SIGALRM",
            "SIGBREAK",
            "SIGBUS",
            "SIGCHLD",
            "SIGCONT",
            "SIGFPE",
            "SIGHUP",
            "SIGILL",
            "SIGINFO",
            "SIGINT",
            "SIGIO",
            "SIGIOT",
            "SIGKILL",
            "SIGLOST",
            "SIGPIPE",
            "SIGPOLL",
            "SIGPROF",
            "SIGPWR",
            "SIGQUIT",
            "SIGSEGV",
            "SIGSTKFLT",
            "SIGSTOP",
            "SIGSYS",
            "SIGTERM",
            "SIGTRAP",
            "SIGTSTP",
            "SIGTTIN",
            "SIGTTOU",
            "SIGUNUSED",
            "SIGURG",
            "SIGUSR1",
            "SIGUSR2",
            "SIGVTALRM",
            "SIGWINCH",
            "SIGXCPU",
            "SIGXFSZ"
          ]
        }
      },
      "required": [
        "code",
        "signal"
      ]
    },
    "ProgressLine": {
      "type": "object",
      "properties": {
        "step": {
          "type": "number"
        },
        "label": {
          "type": "string"
        },
        "stop": {
          "const": true
        }
      },
      "required": [
        "step"
      ]
    },
    "Stop": {
      "type": "object",
      "properties": {
        "at": {
          "$ref": "#/$defs/StopTrigger"
        },
        "signal": {
          "enum": [
            "SIGKILL",
            "SIGTERM"
          ]
        }
      },
      "required": [
        "at",
        "signal"
      ]
    },
    "StopEvidence": {
      "type": "object",
      "properties": {
        "stop": {
          "$ref": "#/$defs/Stop",
          "description": "The stop of the run, or `undefined` for a complete run."
        },
        "lines": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ProgressLine"
          },
          "description": "The lines of the progress file, from `parseProgress`."
        },
        "sent": {
          "type": "boolean",
          "description": "For a stop at a time, this value is `true` when the harness sent the signal and the send did not fail."
        },
        "exit": {
          "$ref": "#/$defs/ChildExit",
          "description": "The exit of the child."
        }
      },
      "required": [
        "lines",
        "sent",
        "exit"
      ]
    },
    "StopOrder": {
      "type": "object",
      "properties": {
        "progress": {
          "type": "string"
        },
        "step": {
          "type": "number"
        },
        "signal": {
          "enum": [
            "SIGKILL",
            "SIGTERM"
          ]
        }
      },
      "required": [
        "progress"
      ]
    },
    "StopRun": {
      "type": "object",
      "properties": {
        "stop": {
          "$ref": "#/$defs/Stop",
          "description": "The stop of the run, or `undefined` for a complete run."
        },
        "exit": {
          "$ref": "#/$defs/ChildExit"
        },
        "stopped": {
          "type": "boolean",
          "description": "This value is `true` when the stop occurred. For a step, the child got to the step. For a time, the signal went to the child before its end. A child that ends first gives `false`. A child with an exit code of 0 also gives `false` for a time, because the child got to its end. `stopOccurred` has the rule."
        },
        "steps": {
          "type": "number",
          "description": "The number of the stop points that the child got to."
        },
        "lastStep": {
          "type": "number",
          "description": "The last stop point that the child got to, or `undefined` when it got to no point. After a stop at a time, the stop at this step is the nearest earlier stop that a step can make."
        },
        "lastLabel": {
          "type": "string",
          "description": "The label of the last stop point, or `undefined` when that point has no label."
        },
        "stdout": {
          "type": "string",
          "description": "The last 256 KiB of the standard output of the child."
        },
        "stderr": {
          "type": "string",
          "description": "The last 256 KiB of the standard error of the child."
        },
        "ms": {
          "type": "number",
          "description": "The time in ms from the start of the child to its end."
        }
      },
      "required": [
        "exit",
        "stopped",
        "steps",
        "stdout",
        "stderr",
        "ms"
      ]
    },
    "StopRunOptions": {
      "type": "object",
      "properties": {
        "command": {
          "type": "string",
          "description": "The program, for example `process.execPath`. The harness starts it with no shell."
        },
        "args": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "cwd": {
          "type": "string"
        },
        "env": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The environment of the child. The default is the environment of this process. The harness adds `STOP_ENV`."
        },
        "stop": {
          "$ref": "#/$defs/Stop",
          "description": "The stop of the run. Without a stop, the child operates to its end, and the run counts its stop points."
        },
        "timeoutMs": {
          "type": "number",
          "description": "The time in ms for the run. The default is 60 000. After it, the harness stops the child with `SIGKILL` and rejects."
        }
      },
      "required": [
        "command"
      ]
    },
    "StopTrigger": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ms": {
              "type": "number"
            }
          },
          "required": [
            "ms"
          ]
        },
        {
          "type": "object",
          "properties": {
            "step": {
              "type": "number"
            }
          },
          "required": [
            "step"
          ]
        }
      ]
    }
  },
  "procedures": [
    {
      "name": "countStops",
      "path": [
        "testkit",
        "stop",
        "countStops"
      ],
      "description": "This function starts a program with no stop, and gives the number of its stop points. Give the number to the limit `within: { step }` of a spec of `stopPlan`. The promise rejects when the child does not end with the code 0.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "type": "object",
            "properties": {
              "command": {
                "type": "string",
                "description": "The program, for example `process.execPath`. The harness starts it with no shell."
              },
              "args": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              },
              "cwd": {
                "type": "string"
              },
              "env": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "type": "string"
                },
                "description": "The environment of the child. The default is the environment of this process. The harness adds `STOP_ENV`."
              },
              "timeoutMs": {
                "type": "number",
                "description": "The time in ms for the run. The default is 60 000. After it, the harness stops the child with `SIGKILL` and rejects."
              }
            },
            "required": [
              "command"
            ]
          }
        },
        "required": [
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "number"
      },
      "async": true,
      "effects": {
        "reads": [
          "fs",
          "env"
        ],
        "writes": [
          "process",
          "fs"
        ]
      }
    },
    {
      "name": "parseProgress",
      "path": [
        "testkit",
        "stop",
        "parseProgress"
      ],
      "description": "This function gives the lines of the text of a progress file, in their sequence. It ignores a line that is not JSON: the last line of a child that stopped in its write. It also ignores a value that is not a progress line.",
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
        "type": "array",
        "items": {
          "$ref": "#/$defs/ProgressLine"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "runToStop",
      "path": [
        "testkit",
        "stop",
        "runToStop"
      ],
      "description": "This function starts a program in a child process with a stop, and gives the record of the run after the end of the child. A stop at a step comes from `stopPoint` in the child. The harness sends the signal of a stop at a time.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/StopRunOptions"
          }
        },
        "required": [
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/StopRun"
      },
      "async": true,
      "effects": {
        "reads": [
          "fs",
          "env",
          "clock"
        ],
        "writes": [
          "process",
          "fs"
        ]
      }
    },
    {
      "name": "stopOccurred",
      "path": [
        "testkit",
        "stop",
        "stopOccurred"
      ],
      "description": "This function tells if the stop of a run occurred. For a step, the child wrote the line of the stop. For a time, the harness sent the signal, and the exit code of the child is not 0.",
      "params": [
        "evidence"
      ],
      "input": {
        "type": "object",
        "properties": {
          "evidence": {
            "$ref": "#/$defs/StopEvidence"
          }
        },
        "required": [
          "evidence"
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
      "name": "stopOrderOf",
      "path": [
        "testkit",
        "stop",
        "stopOrderOf"
      ],
      "description": "This function gives the order of a stop for `STOP_ENV`, with the path of the progress file in the child. A stop at a step goes into the order, and the child stops itself. A stop at a time does not: the parent sends its signal. Without a stop, the child records each point and does not stop. This function throws a `RangeError` for a stop with problems.",
      "params": [
        "stop",
        "progress"
      ],
      "input": {
        "type": "object",
        "properties": {
          "stop": {
            "$ref": "#/$defs/Stop"
          },
          "progress": {
            "type": "string"
          }
        },
        "required": [
          "stop",
          "progress"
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
    }
  ],
  "exempt": [
    {
      "name": "stopPoint",
      "reason": "overlay",
      "detail": "It stops its own process with a signal, at a step of the program of a test."
    }
  ],
  "others": {
    "classes": [],
    "values": 1,
    "types": 5
  }
};
