// The manifest of @mark1russell7/service 0.15.8, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/service",
  "version": "0.15.8",
  "entry": "./host",
  "namespace": [
    "service",
    "host"
  ],
  "$defs": {
    "AliveSpec": {
      "type": "object",
      "properties": {
        "probe": {
          "$ref": "#/$defs/ReadyProbe"
        },
        "interval": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the pause between two uses of the probe. The first use is one interval after the program is ready."
        },
        "timeout": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the most that one use of the probe can take."
        },
        "failures": {
          "type": "number",
          "description": "This count of failures in sequence stops the program: a whole number of 1 or more. A pass sets the count to 0."
        },
        "stall": {
          "$ref": "#/$defs/AliveStall",
          "description": "This excuse lets a failure in a full stall of the host not count. Without it, each failure counts."
        }
      },
      "required": [
        "probe",
        "interval",
        "timeout",
        "failures"
      ]
    },
    "AliveStall": {
      "type": "object",
      "properties": {
        "share": {
          "type": "number",
          "description": "This share of the span of a failure in a full stall excuses the failure: a number above 0 and not above 1."
        },
        "most": {
          "type": "number",
          "description": "This count is the most excused failures in sequence: a whole number of 1 or more. A pass sets the count to 0."
        }
      },
      "required": [
        "share",
        "most"
      ]
    },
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
    "CommandRecord": {
      "type": "object",
      "properties": {
        "file": {
          "type": "string"
        },
        "args": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "code": {
          "type": "number"
        },
        "out": {
          "type": "string"
        }
      },
      "required": [
        "file",
        "args",
        "code",
        "out"
      ]
    },
    "Discovery": {
      "type": "object",
      "properties": {
        "pid": {
          "type": "number",
          "description": "This number is the process ID of the instance."
        },
        "startedAt": {
          "type": "string",
          "description": "This text is the start time of the process, as an ISO 8601 time."
        },
        "port": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "This number is the port that the instance listens on, or null."
        },
        "url": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This text is the address of the instance, for example `http://127.0.0.1:8080/`, or null."
        },
        "extra": {
          "type": "object",
          "properties": {},
          "additionalProperties": {},
          "description": "These fields are more data of the instance, for example its version."
        }
      },
      "required": [
        "pid",
        "startedAt",
        "port",
        "url"
      ]
    },
    "DiscoveryFields": {
      "type": "object",
      "properties": {
        "port": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ]
        },
        "url": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "extra": {
          "type": "object",
          "properties": {},
          "additionalProperties": {}
        }
      }
    },
    "DiscoveryRead": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "absent"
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
              "const": "malformed"
            },
            "problem": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "problem"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "running"
            },
            "record": {
              "$ref": "#/$defs/Discovery"
            }
          },
          "required": [
            "kind",
            "record"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "stale"
            },
            "record": {
              "$ref": "#/$defs/Discovery"
            },
            "why": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "record",
            "why"
          ]
        }
      ]
    },
    "EnvFile": {
      "type": "object",
      "properties": {
        "env": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          }
        },
        "problems": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "required": [
        "env",
        "problems"
      ]
    },
    "FreshnessBound": {
      "type": "object",
      "properties": {
        "pointer": {
          "type": "string",
          "description": "This JSON Pointer (RFC 6901) names the time in the answer, for example `/delivery/lastTestSendAt`."
        },
        "within": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the largest age that passes."
        }
      },
      "required": [
        "pointer",
        "within"
      ]
    },
    "GroupSpec": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "stateDir": {
          "type": "string",
          "description": "This folder keeps the lock, the discovery file and the log of each program."
        },
        "programs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ProgramSpec"
          }
        }
      },
      "required": [
        "name",
        "stateDir",
        "programs"
      ]
    },
    "InstallOptions": {
      "type": "object",
      "properties": {
        "start": {
          "type": "boolean",
          "description": "True starts the service after the install. The default is true."
        }
      }
    },
    "LockOwner": {
      "type": "object",
      "properties": {
        "child": {
          "$ref": "#/$defs/ProcessMark"
        },
        "pid": {
          "type": "number"
        },
        "startedAt": {
          "type": "number"
        }
      },
      "required": [
        "pid",
        "startedAt"
      ]
    },
    "LockState": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "free"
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
              "const": "held"
            },
            "owner": {
              "$ref": "#/$defs/LockOwner"
            }
          },
          "required": [
            "kind",
            "owner"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "malformed"
            },
            "problem": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "problem"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "stale"
            },
            "owner": {
              "$ref": "#/$defs/LockOwner"
            },
            "why": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "owner",
            "why"
          ]
        }
      ]
    },
    "LogSpec": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string",
          "description": "This path is the log file."
        },
        "maxSize": {
          "$ref": "#/$defs/Quantity",
          "description": "This size is the most that the file gets before it rotates, for example `{ value: 10, unit: \"MB\" }`."
        },
        "keep": {
          "type": "number",
          "description": "This count is the number of old files that stay: `<path>.1` is the newest. 0 keeps no old file."
        }
      },
      "required": [
        "path",
        "maxSize",
        "keep"
      ]
    },
    "MessageShape": {
      "anyOf": [
        {
          "type": "boolean"
        },
        {
          "type": "null"
        },
        {
          "type": "string"
        },
        {
          "type": "number"
        },
        {
          "type": "array",
          "items": {
            "$ref": "#/$defs/MessageShape"
          }
        },
        {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/MessageShape"
          }
        }
      ]
    },
    "ProbeResult": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "why": {
              "type": "string"
            }
          },
          "required": [
            "ok",
            "why"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            }
          },
          "required": [
            "ok"
          ]
        }
      ]
    },
    "ProcessMark": {
      "type": "object",
      "properties": {
        "pid": {
          "type": "number"
        },
        "startedAt": {
          "type": "number"
        }
      },
      "required": [
        "pid",
        "startedAt"
      ]
    },
    "ProgramRestart": {
      "type": "object",
      "properties": {
        "backoff": {
          "$ref": "#/$defs/Backoff",
          "description": "This backoff gives the wait before each start again, in milliseconds, as `retrier` uses it."
        },
        "resetAfter": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is how long a program is ready before its count of tries goes back to 0."
        }
      },
      "required": [
        "backoff",
        "resetAfter"
      ]
    },
    "ProgramSpec": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "This name is the name of the program in the group: letters, digits, `.`, `_` and `-`."
        },
        "program": {
          "type": "string"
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
          "description": "These variables go to the program. They replace the variables of the env file and of the host."
        },
        "envFile": {
          "type": "string",
          "description": "This file gives variables to the program at each start (`parseEnvFile`). They replace the variables of the host."
        },
        "after": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "These are the programs that must be ready before this program starts."
        },
        "ready": {
          "$ref": "#/$defs/ReadySpec",
          "description": "This spec tells when the program is ready. Without it, the program is ready when it starts."
        },
        "alive": {
          "$ref": "#/$defs/AliveSpec",
          "description": "This spec tells how the supervisor finds that the ready program still works. Without it, only an exit starts the program again."
        },
        "restart": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/ProgramRestart"
            }
          ],
          "description": "This policy starts the program again after it stops. The default is `DEFAULT_RESTART`. Null does not start it again."
        },
        "log": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/LogSpec"
            }
          ],
          "description": "This spec tells the log file. The default is `<stateDir>/logs/<name>.log`, 10 MB, with 3 old files. Null keeps no log."
        },
        "ipc": {
          "type": "boolean",
          "description": "True gives the child an IPC channel, for the staged stop of a Node program. The default is false."
        },
        "stop": {
          "$ref": "#/$defs/StopSpec",
          "description": "This spec tells the stop. The default is a grace of 10 s."
        },
        "listen": {
          "type": "object",
          "properties": {
            "port": {
              "anyOf": [
                {
                  "type": "null"
                },
                {
                  "type": "number"
                }
              ]
            },
            "url": {
              "anyOf": [
                {
                  "type": "null"
                },
                {
                  "type": "string"
                }
              ]
            }
          },
          "description": "These fields go in the discovery file of the program, `<stateDir>/<name>.json`."
        }
      },
      "required": [
        "name",
        "program"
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
    "ReadDiscoveryOptions": {
      "type": "object",
      "properties": {
        "clean": {
          "type": "boolean",
          "description": "True removes a stale or malformed file. The default is false."
        }
      }
    },
    "ReadyGrowth": {
      "type": "object",
      "properties": {
        "factor": {
          "type": "number",
          "description": "This number multiplies the window after each start that is not ready in it: a finite number above 1."
        },
        "cap": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the longest window. It is not shorter than `within`."
        }
      },
      "required": [
        "factor",
        "cap"
      ]
    },
    "ReadyMeasure": {
      "type": "object",
      "properties": {
        "after": {
          "type": "number",
          "description": "This count of ready times gives the first measured window: a whole number of 1 or more."
        },
        "keep": {
          "type": "number",
          "description": "This count is the most ready times that the window uses: a whole number of `after` or more."
        },
        "floor": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the shortest window."
        },
        "cap": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the longest window. It is not shorter than `floor` or `within`."
        }
      },
      "required": [
        "after",
        "keep",
        "floor",
        "cap"
      ]
    },
    "ReadyProbe": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "command"
            },
            "program": {
              "type": "string"
            },
            "args": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "cwd": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "program",
            "args"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "http"
            },
            "url": {
              "type": "string"
            },
            "status": {
              "type": "number"
            },
            "fresh": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/FreshnessBound"
              }
            },
            "now": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "url"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "tcp"
            },
            "port": {
              "type": "number"
            },
            "host": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "port"
          ]
        }
      ]
    },
    "ReadySpec": {
      "type": "object",
      "properties": {
        "probe": {
          "$ref": "#/$defs/ReadyProbe"
        },
        "interval": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the pause between two uses of the probe."
        },
        "timeout": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the most that one use of the probe can take."
        },
        "within": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the most that the program can take to be ready. After it, the supervisor stops the program and starts it again. With `measured`, it is the window of the starts before the program has measured ready times."
        },
        "grow": {
          "$ref": "#/$defs/ReadyGrowth",
          "description": "This growth makes the window longer after each start that is not ready in its window. Without it, each start has the window `within`. A slow host can need more time than `within`. Then each start stops at the same time, and the program does not get ready."
        },
        "measured": {
          "$ref": "#/$defs/ReadyMeasure",
          "description": "This measure gives the window of each start from the ready times of the starts before it, on this host. A ready spec has `grow` or `measured`, not the two."
        }
      },
      "required": [
        "probe",
        "interval",
        "timeout",
        "within"
      ]
    },
    "ReadyWindow": {
      "type": "object",
      "properties": {
        "ms": {
          "type": "number",
          "description": "This number is the window in milliseconds."
        },
        "measured": {
          "type": "number",
          "description": "This count is the ready times that the window uses. It is 0 without a measure."
        },
        "missed": {
          "type": "number",
          "description": "This count is the missed starts after the last ready start. It is 0 without a measure."
        },
        "problem": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This text tells why the supervisor cannot use the file of the ready times, or it is null."
        }
      },
      "required": [
        "ms",
        "measured",
        "missed",
        "problem"
      ]
    },
    "RestartPolicy": {
      "type": "object",
      "properties": {
        "after": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the wait before the next start. On Windows, the task starts again at whole minutes, 1 minute or more."
        },
        "on": {
          "enum": [
            "failure",
            "stop"
          ],
          "description": "This text tells after which stops the system starts the program again. - `stop`: each stop, also an exit with the code 0. It is the default. - `failure`: an exit with a different code, a signal or a time limit. Then an exit with the code 0 is the end. On Linux, it is `Restart=always` or `Restart=on-failure`. On Windows, it changes nothing: the task starts after each stop."
        }
      },
      "required": [
        "after"
      ]
    },
    "ServiceOutcome": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "done"
            },
            "commands": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/CommandRecord"
              }
            },
            "files": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "kind",
            "commands",
            "files"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "failed"
            },
            "commands": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/CommandRecord"
              }
            },
            "problem": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "commands",
            "problem"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "refused"
            },
            "problems": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "kind",
            "problems"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "unsupported"
            },
            "platform": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "platform"
          ]
        }
      ]
    },
    "ServicePaths": {
      "type": "object",
      "properties": {
        "unit": {
          "type": "string",
          "description": "This path is the task file on Windows, or the unit on Linux."
        },
        "timer": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This path is the timer of a daily job on Linux, or null."
        }
      },
      "required": [
        "unit",
        "timer"
      ]
    },
    "ServiceSpec": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "This name is the name of the Windows task and of the systemd unit: letters, digits, `.`, `_` and `-`."
        },
        "description": {
          "type": "string"
        },
        "program": {
          "type": "string",
          "description": "This path is the full path of the program, for example the path of Node."
        },
        "args": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "cwd": {
          "type": "string",
          "description": "This folder is the working folder of the program."
        },
        "start": {
          "$ref": "#/$defs/ServiceStart"
        },
        "restart": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/RestartPolicy"
            }
          ],
          "description": "This policy starts a program at logon or at boot again after it stops, by default also after an exit with the code 0. A stop of `stopService` keeps the program stopped. Null starts it only at its start. A daily job has no restart."
        },
        "background": {
          "type": "boolean",
          "description": "True runs the program when the user is not logged on. On Windows, the task gets an S4U logon, and Task Scheduler then refuses the task from a shell that is not elevated. On Linux, the install sets the linger of the user (`loginctl enable-linger`), thus the user manager of systemd starts at boot and stays after the logout. The default is true for a boot start, and false for the other starts."
        },
        "stateDir": {
          "type": "string",
          "description": "This folder keeps the files of the host, for example the task file of Windows."
        },
        "console": {
          "enum": [
            "hidden",
            "visible"
          ],
          "description": "On Windows, `hidden` starts the program through `conhost --headless`, thus no window opens. The default is `hidden`."
        },
        "timeLimit": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the most that one run can take. The default is no limit."
        },
        "stopGrace": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the most that the stop of the program can take. After it, the system stops each process of the service with `SIGKILL`. On Linux, it is `TimeoutStopSec`, and the default is the default of systemd (90 s). On Windows, it changes nothing."
        },
        "stopsChildren": {
          "type": "boolean",
          "description": "True tells that the program stops its own children at a stop, as a supervisor does. Then only the program gets the stop signal. Each process that stays after the program ends, or after `stopGrace`, gets `SIGKILL`. The default is false: each process of the service gets the stop signal at once. On Linux, true is `KillMode=mixed`. On Windows, it changes nothing."
        },
        "keepsChildren": {
          "type": "boolean",
          "description": "True keeps the children of the program at a stop, for example the jobs of a broker that live across its restart. Then only the program gets the stop signal, and no other process of the service gets `SIGKILL`. The default is false. A spec has this flag or `stopsChildren`, not the two. On Linux, true is `KillMode=process`. On Windows, it changes nothing."
        }
      },
      "required": [
        "name",
        "description",
        "program",
        "args",
        "start",
        "restart",
        "stateDir"
      ]
    },
    "ServiceStart": {
      "anyOf": [
        {
          "const": "boot"
        },
        {
          "const": "logon"
        },
        {
          "type": "object",
          "properties": {
            "daily": {
              "type": "string"
            }
          },
          "required": [
            "daily"
          ]
        }
      ]
    },
    "ServiceStatus": {
      "type": "object",
      "properties": {
        "installed": {
          "type": "boolean",
          "description": "This flag tells if the system has the task or the unit."
        },
        "state": {
          "type": "string",
          "description": "This text is the state that the system gives, for example `Running` or `Ready` from `schtasks`, or `active` or `inactive` from `systemctl`. It is `unknown` when the system gives no state."
        },
        "instance": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "absent"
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
                  "const": "malformed"
                },
                "problem": {
                  "type": "string"
                }
              },
              "required": [
                "kind",
                "problem"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "running"
                },
                "record": {
                  "$ref": "#/$defs/Discovery"
                }
              },
              "required": [
                "kind",
                "record"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "stale"
                },
                "record": {
                  "$ref": "#/$defs/Discovery"
                },
                "why": {
                  "type": "string"
                }
              },
              "required": [
                "kind",
                "record",
                "why"
              ]
            }
          ],
          "description": "This is the read of the discovery file, or null without a discovery path."
        },
        "commands": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/CommandRecord"
          },
          "description": "These are the commands that the status started."
        }
      },
      "required": [
        "installed",
        "state",
        "instance",
        "commands"
      ]
    },
    "StopSpec": {
      "type": "object",
      "properties": {
        "grace": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the wait for the staged stop, before the supervisor stops the process tree."
        },
        "message": {
          "$ref": "#/$defs/MessageShape",
          "description": "This message goes on the IPC channel of a child that has one. The default is `\"shutdown\"`, which `run()` can match."
        },
        "signal": {
          "enum": [
            "SIGINT",
            "SIGTERM"
          ],
          "description": "This signal goes to a child without an IPC channel on Linux. The default is `SIGTERM`."
        }
      },
      "required": [
        "grace"
      ]
    },
    "TaskContext": {
      "type": "object",
      "properties": {
        "user": {
          "type": "string",
          "description": "This text is the user of the task, for example `HOST\\name`."
        },
        "conhost": {
          "type": "string",
          "description": "This path is the path of `conhost.exe`, for a hidden console."
        }
      },
      "required": [
        "user",
        "conhost"
      ]
    },
    "TreeStopOutcome": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "absent"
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
              "const": "failed"
            },
            "problem": {
              "type": "string"
            }
          },
          "required": [
            "kind",
            "problem"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "stopped"
            }
          },
          "required": [
            "kind"
          ]
        }
      ]
    },
    "WatchSpec": {
      "type": "object",
      "properties": {
        "targets": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/WatchTarget"
          }
        }
      },
      "required": [
        "targets"
      ]
    },
    "WatchTarget": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "This name is unique in the spec. A change names its target with it."
        },
        "probe": {
          "$ref": "#/$defs/ReadyProbe"
        },
        "interval": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is between the starts of two polls."
        },
        "timeout": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the most that one poll waits. It is not above the interval."
        },
        "jitter": {
          "type": "number",
          "description": "This fraction moves each interval by up to ± its part, thus two watchers do not poll in step. The default is 0.1."
        },
        "verdict": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "type": {
                  "const": "debounce"
                },
                "failAfter": {
                  "type": "number"
                },
                "recoverAfter": {
                  "type": "number"
                }
              },
              "required": [
                "type",
                "failAfter",
                "recoverAfter"
              ]
            },
            {
              "type": "object",
              "properties": {
                "type": {
                  "const": "window"
                },
                "failAfter": {
                  "$ref": "#/$defs/Quantity"
                },
                "recoverAfter": {
                  "$ref": "#/$defs/Quantity"
                }
              },
              "required": [
                "type",
                "failAfter"
              ]
            }
          ],
          "description": "The default is a debounce: 3 failures make it down, and 2 passes make it up."
        }
      },
      "required": [
        "name",
        "probe",
        "interval",
        "timeout"
      ]
    },
    "WriteOptions": {
      "type": "object",
      "properties": {
        "private": {
          "type": "boolean",
          "description": "True gives the file the mode `0600`, thus only the user of the host can read it. The file has the mode before it has its path. On Windows, it changes nothing: a file has the access rules of its folder. The default is false."
        }
      }
    }
  },
  "procedures": [
    {
      "name": "discoveryOf",
      "path": [
        "service",
        "host",
        "discoveryOf"
      ],
      "description": "This function gives the discovery record of the process of the host, with its start time.",
      "params": [
        "fields",
        "ports"
      ],
      "input": {
        "type": "object",
        "properties": {
          "fields": {
            "$ref": "#/$defs/DiscoveryFields"
          },
          "ports": {
            "type": "object",
            "properties": {},
            "additionalProperties": false,
            "description": "The input of nodeHostPorts: the procedure makes the HostPorts with nodeHostPorts() before the call. It does not take nodeHostPorts.options.",
            "x-procedures-construct": {
              "function": "nodeHostPorts",
              "params": []
            }
          }
        },
        "required": [
          "fields",
          "ports"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Discovery"
      },
      "omitted": [
        "ports.options"
      ],
      "effects": {
        "reads": [
          "process"
        ],
        "writes": []
      }
    },
    {
      "name": "groupProblems",
      "path": [
        "service",
        "host",
        "groupProblems"
      ],
      "description": "This function gives the problems of a group spec: each value that the supervisor cannot use.",
      "params": [
        "spec"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/GroupSpec"
          }
        },
        "required": [
          "spec"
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
      "name": "inspectInstanceLock",
      "path": [
        "service",
        "host",
        "inspectInstanceLock"
      ],
      "description": "This function examines a lock file. It does not throw.",
      "params": [
        "path",
        "ports"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string"
          },
          "ports": {
            "type": "object",
            "properties": {},
            "additionalProperties": false,
            "description": "The input of nodeHostPorts: the procedure makes the HostPorts with nodeHostPorts() before the call. It does not take nodeHostPorts.options.",
            "x-procedures-construct": {
              "function": "nodeHostPorts",
              "params": []
            }
          }
        },
        "required": [
          "path",
          "ports"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LockState"
      },
      "async": true,
      "omitted": [
        "ports.options"
      ],
      "effects": {
        "reads": [
          "fs",
          "process"
        ],
        "writes": []
      }
    },
    {
      "name": "installService",
      "path": [
        "service",
        "host",
        "installService"
      ],
      "description": "This function installs a service of the user, and by default starts it. It does not throw. - On Windows, it writes the task file in UTF-16 to `stateDir`, and starts `schtasks /Create /XML <file> /F`, then `schtasks /Run`. - On Linux, it writes the unit (and the timer of a daily job), then starts `systemctl --user daemon-reload` and `enable`. For a spec in the background, it first starts `loginctl enable-linger` for the user. A second install replaces the first. Give it the ports of a test, thus no test installs a real task. On Windows, Task Scheduler refuses a spec in the background from a shell that is not elevated: the problem then tells so.",
      "params": [
        "spec",
        "ports",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/ServiceSpec"
          },
          "ports": {
            "type": "object",
            "properties": {},
            "additionalProperties": false,
            "description": "The input of nodeHostPorts: the procedure makes the HostPorts with nodeHostPorts() before the call. It does not take nodeHostPorts.options.",
            "x-procedures-construct": {
              "function": "nodeHostPorts",
              "params": []
            }
          },
          "options": {
            "$ref": "#/$defs/InstallOptions"
          }
        },
        "required": [
          "spec",
          "ports"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ServiceOutcome"
      },
      "async": true,
      "omitted": [
        "ports.options"
      ],
      "effects": {
        "reads": [
          "fs",
          "process",
          "env"
        ],
        "writes": [
          "fs",
          "process"
        ]
      }
    },
    {
      "name": "joinPath",
      "path": [
        "service",
        "host",
        "joinPath"
      ],
      "description": "This function joins the parts of a path with the separator of the platform.",
      "params": [
        "platform"
      ],
      "rest": "parts",
      "input": {
        "type": "object",
        "properties": {
          "platform": {
            "type": "string"
          },
          "parts": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "platform"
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
      "name": "lockText",
      "path": [
        "service",
        "host",
        "lockText"
      ],
      "description": "This function gives the text of a lock file for an owner.",
      "params": [
        "owner"
      ],
      "input": {
        "type": "object",
        "properties": {
          "owner": {
            "$ref": "#/$defs/LockOwner"
          }
        },
        "required": [
          "owner"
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
      "name": "nextReadyWindow",
      "path": [
        "service",
        "host",
        "nextReadyWindow"
      ],
      "description": "This function gives the window of the next start of a program. It gets the ready spec and the text of the file of the ready times, or null when the file does not exist. A spec without a measure gives `within`. An app can use it to tell how long the next start can take.",
      "params": [
        "ready",
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ready": {
            "$ref": "#/$defs/ReadySpec"
          },
          "text": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "type": "string"
              }
            ]
          }
        },
        "required": [
          "ready",
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ReadyWindow"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseDiscovery",
      "path": [
        "service",
        "host",
        "parseDiscovery"
      ],
      "description": "This function reads a discovery record from a text. It gives the record, or the problem as a text.",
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
        "anyOf": [
          {
            "type": "string"
          },
          {
            "$ref": "#/$defs/Discovery"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseEnvFile",
      "path": [
        "service",
        "host",
        "parseEnvFile"
      ],
      "description": "This function reads a file of environment variables, one `KEY=value` on each line. It is a pure function. It does not throw: it skips a bad line and gives its problem. - A blank line and a line that starts with `#` are skipped. A line can start with `export `. - A value in single quotes is literal. A value in double quotes has the escapes `\\n`, `\\t`, `\\\"` and `\\\\`. - A value without quotes ends at ` #`, and its spaces at the two ends go. - A key that comes again replaces its value.",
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
        "$ref": "#/$defs/EnvFile"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseLockOwner",
      "path": [
        "service",
        "host",
        "parseLockOwner"
      ],
      "description": "This function reads a lock owner from the text of a lock file, or gives null for a text that is not a record.",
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
        "anyOf": [
          {
            "type": "null"
          },
          {
            "$ref": "#/$defs/LockOwner"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "probeOnce",
      "path": [
        "service",
        "host",
        "probeOnce"
      ],
      "description": "This function uses a probe one time, in a timeout of milliseconds. It does not throw.",
      "params": [
        "probe",
        "timeout",
        "ports"
      ],
      "input": {
        "type": "object",
        "properties": {
          "probe": {
            "$ref": "#/$defs/ReadyProbe"
          },
          "timeout": {
            "type": "number"
          },
          "ports": {
            "type": "object",
            "properties": {},
            "additionalProperties": false,
            "description": "The input of nodeHostPorts: the procedure makes the HostPorts with nodeHostPorts() before the call. It does not take nodeHostPorts.options.",
            "x-procedures-construct": {
              "function": "nodeHostPorts",
              "params": []
            }
          }
        },
        "required": [
          "probe",
          "timeout",
          "ports"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ProbeResult"
      },
      "async": true,
      "omitted": [
        "ports.options"
      ],
      "effects": {
        "reads": [
          "network",
          "fs",
          "process"
        ],
        "writes": []
      }
    },
    {
      "name": "probeProblems",
      "path": [
        "service",
        "host",
        "probeProblems"
      ],
      "description": "This function gives the problems of a probe: each value that a probe cannot use.",
      "params": [
        "probe"
      ],
      "input": {
        "type": "object",
        "properties": {
          "probe": {
            "$ref": "#/$defs/ReadyProbe"
          }
        },
        "required": [
          "probe"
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
      "name": "readDiscovery",
      "path": [
        "service",
        "host",
        "readDiscovery"
      ],
      "description": "This function reads a discovery file and examines its process. It does not throw: a file that is not a record, or a failed read, gives `malformed`. With `clean`, it removes a stale or malformed file.",
      "params": [
        "path",
        "ports",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string"
          },
          "ports": {
            "type": "object",
            "properties": {},
            "additionalProperties": false,
            "description": "The input of nodeHostPorts: the procedure makes the HostPorts with nodeHostPorts() before the call. It does not take nodeHostPorts.options.",
            "x-procedures-construct": {
              "function": "nodeHostPorts",
              "params": []
            }
          },
          "options": {
            "$ref": "#/$defs/ReadDiscoveryOptions"
          }
        },
        "required": [
          "path",
          "ports"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/DiscoveryRead"
      },
      "async": true,
      "omitted": [
        "ports.options"
      ],
      "effects": {
        "reads": [
          "fs",
          "process"
        ],
        "writes": [
          "fs"
        ]
      }
    },
    {
      "name": "readyTimesPath",
      "path": [
        "service",
        "host",
        "readyTimesPath"
      ],
      "description": "This function gives the path of the file of the ready times of a program: `<stateDir>/<name>.ready.json`.",
      "params": [
        "platform",
        "stateDir",
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "platform": {
            "type": "string"
          },
          "stateDir": {
            "type": "string"
          },
          "name": {
            "type": "string"
          }
        },
        "required": [
          "platform",
          "stateDir",
          "name"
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
      "name": "removeDiscovery",
      "path": [
        "service",
        "host",
        "removeDiscovery"
      ],
      "description": "This function removes a discovery file when it names the process `pid`, by default the process of the host. It tells if it removed the file.",
      "params": [
        "path",
        "ports",
        "pid"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string"
          },
          "ports": {
            "type": "object",
            "properties": {},
            "additionalProperties": false,
            "description": "The input of nodeHostPorts: the procedure makes the HostPorts with nodeHostPorts() before the call. It does not take nodeHostPorts.options.",
            "x-procedures-construct": {
              "function": "nodeHostPorts",
              "params": []
            }
          },
          "pid": {
            "type": "number"
          }
        },
        "required": [
          "path",
          "ports"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
      },
      "async": true,
      "omitted": [
        "ports.options"
      ],
      "effects": {
        "reads": [
          "fs",
          "process"
        ],
        "writes": [
          "fs"
        ]
      }
    },
    {
      "name": "renderSystemdTimer",
      "path": [
        "service",
        "host",
        "renderSystemdTimer"
      ],
      "description": "This function gives the systemd timer (`<name>.timer`) of a daily spec, or null for a start at logon or at boot. It is a pure function.",
      "params": [
        "spec"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/ServiceSpec"
          }
        },
        "required": [
          "spec"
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
      "name": "renderSystemdUnit",
      "path": [
        "service",
        "host",
        "renderSystemdUnit"
      ],
      "description": "This function gives the systemd user unit of a spec (`<name>.service`), as text. It is a pure function. - A start at logon or at boot is a service of the type `simple`, wanted by `default.target`. With a restart, it has `Restart=always`, or `Restart=on-failure` for a restart only after a failure. The unit is the same for the two starts: the linger of the user (`installService`) starts the user manager at boot. - A daily start is a service of the type `oneshot` with no `[Install]` section. Its timer (`renderSystemdTimer`) starts it. - A spec that stops its children gets `KillMode=mixed`, and a spec that keeps them gets `KillMode=process`. A spec with a stop grace gets `TimeoutStopSec`.",
      "params": [
        "spec"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/ServiceSpec"
          }
        },
        "required": [
          "spec"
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
      "name": "renderTaskXml",
      "path": [
        "service",
        "host",
        "renderTaskXml"
      ],
      "description": "This function gives the task file of Windows for a spec, as text. It is a pure function: the same spec and context give the same text. Each start boundary is in the past, thus the task does not wait for a date. - A start at logon gets a logon trigger, and a start at boot gets a boot trigger. With a restart, a time trigger also starts the task each few minutes. The task ignores a start while its program runs (`IgnoreNew`). - A daily start gets a calendar trigger at its time. A start that the computer missed occurs when it can (`StartWhenAvailable`). - A spec in the background gets an S4U logon: the task runs when the user is not logged on, and Windows keeps no password. Otherwise the task runs only in the session of the user (`InteractiveToken`). Task Scheduler reads the file as UTF-16 with a byte order mark: give the text to `utf16le`.",
      "params": [
        "spec",
        "context"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/ServiceSpec"
          },
          "context": {
            "$ref": "#/$defs/TaskContext"
          }
        },
        "required": [
          "spec",
          "context"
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
      "name": "sameProcess",
      "path": [
        "service",
        "host",
        "sameProcess"
      ],
      "description": "This function tells if the process of a mark is alive and is the same process. Windows and Linux use a process ID again after a process stops. Thus a live process that started after the mark is a different process. A start time that the system does not give proves nothing, and the process counts as the same.",
      "params": [
        "mark",
        "ports"
      ],
      "input": {
        "type": "object",
        "properties": {
          "mark": {
            "$ref": "#/$defs/ProcessMark"
          },
          "ports": {
            "type": "object",
            "properties": {},
            "additionalProperties": false,
            "description": "The input of nodeHostPorts: the procedure makes the HostPorts with nodeHostPorts() before the call. It does not take nodeHostPorts.options.",
            "x-procedures-construct": {
              "function": "nodeHostPorts",
              "params": []
            }
          }
        },
        "required": [
          "mark",
          "ports"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
      },
      "async": true,
      "omitted": [
        "ports.options"
      ],
      "effects": {
        "reads": [
          "process"
        ],
        "writes": []
      }
    },
    {
      "name": "servicePaths",
      "path": [
        "service",
        "host",
        "servicePaths"
      ],
      "description": "This function gives the files of a service on the platform of the ports.",
      "params": [
        "spec",
        "ports"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/ServiceSpec"
          },
          "ports": {
            "type": "object",
            "properties": {},
            "additionalProperties": false,
            "description": "The input of nodeHostPorts: the procedure makes the HostPorts with nodeHostPorts() before the call. It does not take nodeHostPorts.options.",
            "x-procedures-construct": {
              "function": "nodeHostPorts",
              "params": []
            }
          }
        },
        "required": [
          "spec",
          "ports"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ServicePaths"
      },
      "omitted": [
        "ports.options"
      ],
      "effects": {
        "reads": [
          "process",
          "env"
        ],
        "writes": []
      }
    },
    {
      "name": "serviceProblems",
      "path": [
        "service",
        "host",
        "serviceProblems"
      ],
      "description": "This function gives the problems of a service spec: each value that the task or the unit cannot use.",
      "params": [
        "spec"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/ServiceSpec"
          }
        },
        "required": [
          "spec"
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
      "name": "serviceStatus",
      "path": [
        "service",
        "host",
        "serviceStatus"
      ],
      "description": "This function gives the status of a service. It does not throw. A service that the system does not have gives `installed: false`. A malformed or stale discovery file gives its read, and not a throw.",
      "params": [
        "spec",
        "ports",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/ServiceSpec"
          },
          "ports": {
            "type": "object",
            "properties": {},
            "additionalProperties": false,
            "description": "The input of nodeHostPorts: the procedure makes the HostPorts with nodeHostPorts() before the call. It does not take nodeHostPorts.options.",
            "x-procedures-construct": {
              "function": "nodeHostPorts",
              "params": []
            }
          },
          "options": {
            "type": "object",
            "properties": {
              "discovery": {
                "type": "string",
                "description": "This path is the discovery file of the instance. With it, the operation stops the process tree of a live instance."
              }
            },
            "additionalProperties": false,
            "description": "The procedure does not take options.cleanStop: it is not JSON."
          }
        },
        "required": [
          "spec",
          "ports"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ServiceStatus"
      },
      "async": true,
      "omitted": [
        "ports.options",
        "options.cleanStop"
      ],
      "effects": {
        "reads": [
          "fs",
          "process",
          "env"
        ],
        "writes": []
      }
    },
    {
      "name": "startOrder",
      "path": [
        "service",
        "host",
        "startOrder"
      ],
      "description": "This function gives the start sequence of a group, as layers of names. Each program of a layer needs only programs of the layers before it. A program in a cycle, or after an unknown program, is in no layer. `groupProblems` names it.",
      "params": [
        "spec"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/GroupSpec"
          }
        },
        "required": [
          "spec"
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
      "name": "startService",
      "path": [
        "service",
        "host",
        "startService"
      ],
      "description": "This function enables a service and starts it. It does not throw. On Windows, it enables the task and runs it.",
      "params": [
        "spec",
        "ports"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/ServiceSpec"
          },
          "ports": {
            "type": "object",
            "properties": {},
            "additionalProperties": false,
            "description": "The input of nodeHostPorts: the procedure makes the HostPorts with nodeHostPorts() before the call. It does not take nodeHostPorts.options.",
            "x-procedures-construct": {
              "function": "nodeHostPorts",
              "params": []
            }
          }
        },
        "required": [
          "spec",
          "ports"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ServiceOutcome"
      },
      "async": true,
      "omitted": [
        "ports.options"
      ],
      "effects": {
        "reads": [
          "fs",
          "process",
          "env"
        ],
        "writes": [
          "process"
        ]
      }
    },
    {
      "name": "stopService",
      "path": [
        "service",
        "host",
        "stopService"
      ],
      "description": "This function stops a service, and keeps it stopped until `startService`. It does not throw. - On Windows, it disables the task, thus its time trigger does not start it again, and ends the task. With a discovery file, it then stops the process tree of the instance. Windows has no signal that a child can catch. Thus with a clean stop, it asks the instance before the end of the task. - On Linux, it disables the unit of a service at logon or at boot, or the timer of a daily job, and stops it. Thus the next login, the next boot or the next calendar time does not start it again. The stop sends SIGTERM, thus `run()` stops in its stages. A daily job that operates stops too.",
      "params": [
        "spec",
        "ports",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/ServiceSpec"
          },
          "ports": {
            "type": "object",
            "properties": {},
            "additionalProperties": false,
            "description": "The input of nodeHostPorts: the procedure makes the HostPorts with nodeHostPorts() before the call. It does not take nodeHostPorts.options.",
            "x-procedures-construct": {
              "function": "nodeHostPorts",
              "params": []
            }
          },
          "options": {
            "type": "object",
            "properties": {
              "discovery": {
                "type": "string",
                "description": "This path is the discovery file of the instance. With it, the operation stops the process tree of a live instance."
              }
            },
            "additionalProperties": false,
            "description": "The procedure does not take options.cleanStop: it is not JSON."
          }
        },
        "required": [
          "spec",
          "ports"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ServiceOutcome"
      },
      "async": true,
      "omitted": [
        "ports.options",
        "options.cleanStop"
      ],
      "effects": {
        "reads": [
          "fs",
          "process",
          "env"
        ],
        "writes": [
          "process",
          "fs"
        ]
      }
    },
    {
      "name": "stopTree",
      "path": [
        "service",
        "host",
        "stopTree"
      ],
      "description": "This function stops a process and each process under it, by its ID only. It does not find a process by its name or its command line. On Windows, it starts `taskkill /T /F /PID <pid>`. On Linux, it sends SIGKILL to the process group of the ID, or to the process when it leads no group. It does not throw.",
      "params": [
        "pid",
        "ports"
      ],
      "input": {
        "type": "object",
        "properties": {
          "pid": {
            "type": "number"
          },
          "ports": {
            "type": "object",
            "properties": {},
            "additionalProperties": false,
            "description": "The input of nodeHostPorts: the procedure makes the HostPorts with nodeHostPorts() before the call. It does not take nodeHostPorts.options.",
            "x-procedures-construct": {
              "function": "nodeHostPorts",
              "params": []
            }
          }
        },
        "required": [
          "pid",
          "ports"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/TreeStopOutcome"
      },
      "async": true,
      "omitted": [
        "ports.options"
      ],
      "effects": {
        "reads": [
          "process"
        ],
        "writes": [
          "process"
        ]
      }
    },
    {
      "name": "supervisorNote",
      "path": [
        "service",
        "host",
        "supervisorNote"
      ],
      "description": "This function gives one line of the supervisor for the log of a program. The line has the wall time in the format of `Date.prototype.toISOString`, a space and `SUPERVISOR_NOTE`. Then it has the level, a colon and the message.",
      "params": [
        "at",
        "level",
        "message"
      ],
      "input": {
        "type": "object",
        "properties": {
          "at": {
            "type": "number"
          },
          "level": {
            "enum": [
              "debug",
              "error",
              "info",
              "warn"
            ]
          },
          "message": {
            "type": "string"
          }
        },
        "required": [
          "at",
          "level",
          "message"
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
      "name": "systemdArg",
      "path": [
        "service",
        "host",
        "systemdArg"
      ],
      "description": "This function quotes one argument for the `ExecStart` line of a systemd unit. It writes `%` as `%%` and `$` as `$$`, thus systemd expands no specifier and no variable. An argument with a space, a quote, a backslash or a `;` goes in double quotes.",
      "params": [
        "arg"
      ],
      "input": {
        "type": "object",
        "properties": {
          "arg": {
            "type": "string"
          }
        },
        "required": [
          "arg"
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
      "name": "uninstallService",
      "path": [
        "service",
        "host",
        "uninstallService"
      ],
      "description": "This function removes a service. It does not throw. On Windows, it ends the task and deletes it. On Linux, it disables and stops the unit, removes its files and reloads systemd. With a discovery file, it then stops the process tree of an instance that stays. With a clean stop on Windows, it first disables the task and asks the instance.",
      "params": [
        "spec",
        "ports",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/ServiceSpec"
          },
          "ports": {
            "type": "object",
            "properties": {},
            "additionalProperties": false,
            "description": "The input of nodeHostPorts: the procedure makes the HostPorts with nodeHostPorts() before the call. It does not take nodeHostPorts.options.",
            "x-procedures-construct": {
              "function": "nodeHostPorts",
              "params": []
            }
          },
          "options": {
            "type": "object",
            "properties": {
              "discovery": {
                "type": "string",
                "description": "This path is the discovery file of the instance. With it, the operation stops the process tree of a live instance."
              }
            },
            "additionalProperties": false,
            "description": "The procedure does not take options.cleanStop: it is not JSON."
          }
        },
        "required": [
          "spec",
          "ports"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ServiceOutcome"
      },
      "async": true,
      "omitted": [
        "ports.options",
        "options.cleanStop"
      ],
      "effects": {
        "reads": [
          "fs",
          "process",
          "env"
        ],
        "writes": [
          "fs",
          "process"
        ]
      }
    },
    {
      "name": "utf16le",
      "path": [
        "service",
        "host",
        "utf16le"
      ],
      "description": "This function encodes a text as UTF-16, little-endian, with a byte order mark: the encoding that Task Scheduler reads.",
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
      "name": "watchProblems",
      "path": [
        "service",
        "host",
        "watchProblems"
      ],
      "description": "This function gives the problems of a watch spec: each value that the watcher cannot use.",
      "params": [
        "spec"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/WatchSpec"
          }
        },
        "required": [
          "spec"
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
      "name": "windowsArg",
      "path": [
        "service",
        "host",
        "windowsArg"
      ],
      "description": "This function quotes one argument for a command line of Windows, by the rules of `CommandLineToArgvW`. It doubles each backslash before a quote and at the end. One pass keeps the time linear.",
      "params": [
        "arg"
      ],
      "input": {
        "type": "object",
        "properties": {
          "arg": {
            "type": "string"
          }
        },
        "required": [
          "arg"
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
      "name": "writeDiscovery",
      "path": [
        "service",
        "host",
        "writeDiscovery"
      ],
      "description": "This function writes a discovery file. The write replaces the file in one step, thus a reader sees the old record or the new one. Give `private` for a record with a secret in `extra`. Then only the user of the host can read it.",
      "params": [
        "path",
        "record",
        "ports",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string"
          },
          "record": {
            "$ref": "#/$defs/Discovery"
          },
          "ports": {
            "type": "object",
            "properties": {},
            "additionalProperties": false,
            "description": "The input of nodeHostPorts: the procedure makes the HostPorts with nodeHostPorts() before the call. It does not take nodeHostPorts.options.",
            "x-procedures-construct": {
              "function": "nodeHostPorts",
              "params": []
            }
          },
          "options": {
            "$ref": "#/$defs/WriteOptions"
          }
        },
        "required": [
          "path",
          "record",
          "ports"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "null"
      },
      "async": true,
      "omitted": [
        "ports.options"
      ],
      "effects": {
        "reads": [
          "process"
        ],
        "writes": [
          "fs"
        ]
      }
    }
  ],
  "exempt": [
    {
      "name": "acquireInstanceLock",
      "reason": "output-not-json",
      "detail": "lock: an object with the method update"
    },
    {
      "name": "nodeHostPorts",
      "reason": "output-not-json",
      "detail": "commands: an object with the method run"
    },
    {
      "name": "rotatingLog",
      "reason": "input-not-json",
      "detail": "files: an object with the method read"
    },
    {
      "name": "superviseGroup",
      "reason": "output-not-json",
      "detail": "an object with the method start"
    },
    {
      "name": "watchTargets",
      "reason": "function-parameter",
      "detail": "options.onChange: (change: TargetChange) => void"
    }
  ],
  "others": {
    "classes": [],
    "values": 5,
    "types": 65
  }
};
