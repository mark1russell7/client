// The manifest of @mark1russell7/rigor-chaos 0.5.1, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/rigor-chaos",
  "version": "0.5.1",
  "entry": ".",
  "namespace": [
    "chaos"
  ],
  "$defs": {
    "AnswerFault": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "answer"
        },
        "status": {
          "type": "number",
          "description": "The status of the response, from 200 to 599."
        },
        "fields": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The fields of the response, for example `retry-after` or `etag`. The names of `ANSWER_RESERVED_FIELDS` are not fields."
        },
        "body": {
          "type": "string",
          "description": "The body of the response, as text. The proxy writes it in UTF-8."
        }
      },
      "required": [
        "kind",
        "status"
      ]
    },
    "Arrivals": {
      "enum": [
        "poisson",
        "uniform"
      ]
    },
    "ClosedLoopOptions": {
      "type": "object",
      "properties": {
        "interval": {
          "type": "number",
          "description": "This time is the planned gap between two sends."
        },
        "end": {
          "type": "number",
          "description": "This time is the end of the run, from the start of the run."
        },
        "tolerance": {
          "type": "number",
          "description": "A send later than its expected time by more than this tolerance is a driver gap."
        },
        "pause": {
          "type": "number",
          "description": "This time is the wait of the driver after each reply, before its next send. The default is 0. A driver with a think time sends at `done + pause`, thus that send is not a driver gap. Such a driver gives `interval` and `pause` the same value: a stall then hides the sends at `sent + j × interval`."
        }
      },
      "required": [
        "interval",
        "end",
        "tolerance"
      ]
    },
    "ClosedLoopRun": {
      "type": "object",
      "properties": {
        "plan": {
          "$ref": "#/$defs/Schedule",
          "description": "This plan has each real send and each hidden send, in order. Its profile is the rate of the interval."
        },
        "completions": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Completion"
          },
          "description": "These completions are those of the real sends and of the hidden sends that a reply ended. A hidden send of a stall has the reply of the stall as its send. Thus its lag is its wait, and its service is 0. A hidden send of a driver gap has the real send that ended the gap as its send. A hidden send before a request with no reply, or after it, has no completion: `measureLoad` gives it as not sent."
        },
        "hidden": {
          "type": "number",
          "description": "This count is the number of hidden sends that the function put back, for stalls and driver gaps."
        },
        "driverGaps": {
          "type": "number",
          "description": "This count is the number of sends later than their expected time by more than the tolerance."
        },
        "driverGapTotal": {
          "type": "number",
          "description": "This time is the sum of those delays past the expected time, in ms."
        }
      },
      "required": [
        "plan",
        "completions",
        "hidden",
        "driverGaps",
        "driverGapTotal"
      ]
    },
    "Completion": {
      "type": "object",
      "properties": {
        "index": {
          "type": "number",
          "description": "This number is the position of the arrival in the schedule."
        },
        "sent": {
          "type": "number"
        },
        "done": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "This time is null for an arrival with no reply."
        }
      },
      "required": [
        "index",
        "sent",
        "done"
      ]
    },
    "Direction": {
      "enum": [
        "down",
        "up"
      ]
    },
    "DiskFault": {
      "anyOf": [
        {
          "$ref": "#/$defs/DiskFullFault"
        },
        {
          "$ref": "#/$defs/FsyncErrorFault"
        },
        {
          "$ref": "#/$defs/LoseUnsyncedFault"
        },
        {
          "$ref": "#/$defs/SlowDiskFault"
        },
        {
          "$ref": "#/$defs/TornWriteFault"
        }
      ]
    },
    "DiskFullFault": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "full"
        },
        "at": {
          "$ref": "#/$defs/StopTrigger"
        }
      },
      "required": [
        "kind",
        "at"
      ]
    },
    "DiskPlan": {
      "type": "object",
      "properties": {
        "format": {
          "const": "rigor-disk/1",
          "description": "The name and the version of the format."
        },
        "seed": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            },
            {
              "type": "number"
            }
          ],
          "description": "The seed of a plan from a spec, or `null` for a plan that a person wrote."
        },
        "faults": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/DiskFault"
          },
          "description": "The faults, one for each run. In a plan from a spec, the faults are in the order of their points, then of their kinds."
        }
      },
      "required": [
        "format",
        "seed",
        "faults"
      ]
    },
    "DiskSpec": {
      "type": "object",
      "properties": {
        "within": {
          "$ref": "#/$defs/StopTrigger",
          "description": "Each point is a whole number from 0 to less than this limit, in the measure of the limit. For steps, the limit is the number of the stop points of a complete run, for example from `countStops` of `@mark1russell7/rigor-testkit`."
        },
        "draws": {
          "type": "number",
          "description": "The number of the seeded points between the edges."
        },
        "kinds": {
          "type": "array",
          "items": {
            "enum": [
              "fsync-error",
              "full",
              "lose-unsynced",
              "slow",
              "torn-write"
            ]
          },
          "description": "The kinds of each point. The default is `[\"lose-unsynced\"]`."
        },
        "slowMs": {
          "type": "number",
          "description": "The added time of a `slow` fault. The default is 100 ms."
        }
      },
      "required": [
        "within",
        "draws"
      ]
    },
    "FailureOptions": {
      "type": "object",
      "properties": {
        "action": {
          "$ref": "#/$defs/FaultAction",
          "description": "The fault of each failure. A `reset` or a `cut` makes an outage, a `stall` makes a hang, and an `answer` makes an error reply."
        },
        "widthMs": {
          "type": "number",
          "description": "The length of each failure, in ms. Two failures that overlap make one window."
        },
        "seed": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "number"
            }
          ],
          "description": "The seed of the Poisson times of the failures."
        },
        "direction": {
          "enum": [
            "down",
            "up"
          ],
          "description": "The direction of the fault. The default is `up`."
        },
        "at": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "byte": {
                  "type": "number"
                }
              },
              "required": [
                "byte"
              ]
            },
            {
              "type": "object",
              "properties": {
                "frame": {
                  "type": "number"
                }
              },
              "required": [
                "frame"
              ]
            },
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
            }
          ],
          "description": "The point of the fault in each connection. The default `{ ms: 0 }` stops each connection of a failure at once."
        }
      },
      "required": [
        "action",
        "widthMs",
        "seed"
      ]
    },
    "Fault": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "connection": {
              "type": "number"
            },
            "direction": {
              "$ref": "#/$defs/Direction"
            },
            "at": {
              "$ref": "#/$defs/Trigger"
            },
            "kind": {
              "const": "answer"
            },
            "status": {
              "type": "number",
              "description": "The status of the response, from 200 to 599."
            },
            "fields": {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "type": "string"
              },
              "description": "The fields of the response, for example `retry-after` or `etag`. The names of `ANSWER_RESERVED_FIELDS` are not fields."
            },
            "body": {
              "type": "string",
              "description": "The body of the response, as text. The proxy writes it in UTF-8."
            }
          },
          "required": [
            "connection",
            "direction",
            "at",
            "kind",
            "status"
          ]
        },
        {
          "type": "object",
          "properties": {
            "connection": {
              "type": "number"
            },
            "direction": {
              "$ref": "#/$defs/Direction"
            },
            "at": {
              "$ref": "#/$defs/Trigger"
            },
            "kind": {
              "const": "cut"
            }
          },
          "required": [
            "connection",
            "direction",
            "at",
            "kind"
          ]
        },
        {
          "type": "object",
          "properties": {
            "connection": {
              "type": "number"
            },
            "direction": {
              "$ref": "#/$defs/Direction"
            },
            "at": {
              "$ref": "#/$defs/Trigger"
            },
            "kind": {
              "const": "delay"
            },
            "ms": {
              "type": "number"
            },
            "forMs": {
              "type": "number"
            }
          },
          "required": [
            "connection",
            "direction",
            "at",
            "kind",
            "ms",
            "forMs"
          ]
        },
        {
          "type": "object",
          "properties": {
            "connection": {
              "type": "number"
            },
            "direction": {
              "$ref": "#/$defs/Direction"
            },
            "at": {
              "$ref": "#/$defs/Trigger"
            },
            "kind": {
              "const": "drop"
            },
            "count": {
              "type": "number"
            }
          },
          "required": [
            "connection",
            "direction",
            "at",
            "kind",
            "count"
          ]
        },
        {
          "type": "object",
          "properties": {
            "connection": {
              "type": "number"
            },
            "direction": {
              "$ref": "#/$defs/Direction"
            },
            "at": {
              "$ref": "#/$defs/Trigger"
            },
            "kind": {
              "const": "duplicate"
            },
            "copies": {
              "type": "number"
            }
          },
          "required": [
            "connection",
            "direction",
            "at",
            "kind",
            "copies"
          ]
        },
        {
          "type": "object",
          "properties": {
            "connection": {
              "type": "number"
            },
            "direction": {
              "$ref": "#/$defs/Direction"
            },
            "at": {
              "$ref": "#/$defs/Trigger"
            },
            "kind": {
              "const": "reorder"
            },
            "count": {
              "type": "number"
            },
            "holdMs": {
              "type": "number"
            }
          },
          "required": [
            "connection",
            "direction",
            "at",
            "kind",
            "count",
            "holdMs"
          ]
        },
        {
          "type": "object",
          "properties": {
            "connection": {
              "type": "number"
            },
            "direction": {
              "$ref": "#/$defs/Direction"
            },
            "at": {
              "$ref": "#/$defs/Trigger"
            },
            "kind": {
              "const": "reset"
            }
          },
          "required": [
            "connection",
            "direction",
            "at",
            "kind"
          ]
        },
        {
          "type": "object",
          "properties": {
            "connection": {
              "type": "number"
            },
            "direction": {
              "$ref": "#/$defs/Direction"
            },
            "at": {
              "$ref": "#/$defs/Trigger"
            },
            "kind": {
              "const": "split"
            },
            "pieces": {
              "type": "number"
            },
            "gapMs": {
              "type": "number"
            }
          },
          "required": [
            "connection",
            "direction",
            "at",
            "kind",
            "pieces",
            "gapMs"
          ]
        },
        {
          "type": "object",
          "properties": {
            "connection": {
              "type": "number"
            },
            "direction": {
              "$ref": "#/$defs/Direction"
            },
            "at": {
              "$ref": "#/$defs/Trigger"
            },
            "kind": {
              "const": "stall"
            },
            "ms": {
              "type": "number"
            }
          },
          "required": [
            "connection",
            "direction",
            "at",
            "kind",
            "ms"
          ]
        }
      ]
    },
    "FaultAction": {
      "anyOf": [
        {
          "$ref": "#/$defs/AnswerFault"
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "cut"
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
              "const": "delay"
            },
            "ms": {
              "type": "number"
            },
            "forMs": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "ms",
            "forMs"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "drop"
            },
            "count": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "count"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "duplicate"
            },
            "copies": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "copies"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "reorder"
            },
            "count": {
              "type": "number"
            },
            "holdMs": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "count",
            "holdMs"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "reset"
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
              "const": "split"
            },
            "pieces": {
              "type": "number"
            },
            "gapMs": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "pieces",
            "gapMs"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "stall"
            },
            "ms": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "ms"
          ]
        }
      ]
    },
    "FaultPlan": {
      "type": "object",
      "properties": {
        "format": {
          "$ref": "#/$defs/FaultPlanFormat",
          "description": "The format is `rigor-faults/2` when the plan has windows, and `rigor-faults/1` when it does not."
        },
        "seed": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            },
            {
              "type": "number"
            }
          ],
          "description": "The seed of a plan from a spec, or `null` for a plan that a person wrote."
        },
        "faults": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Fault"
          },
          "description": "The faults, in the order of their connections. In a plan from a spec, the faults of a connection are in the order of their points."
        },
        "windows": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/WindowFault"
          },
          "description": "The faults of windows, in the order that a person wrote them. Only a plan of the format `rigor-faults/2` has them."
        }
      },
      "required": [
        "format",
        "seed",
        "faults"
      ]
    },
    "FaultPlanFormat": {
      "enum": [
        "rigor-faults/1",
        "rigor-faults/2"
      ]
    },
    "FaultSpec": {
      "type": "object",
      "properties": {
        "connections": {
          "type": "number",
          "description": "The number of connections that the plan covers."
        },
        "perConnection": {
          "type": "number",
          "description": "The number of faults of each connection."
        },
        "kinds": {
          "type": "object",
          "properties": {
            "delay": {
              "type": "number"
            },
            "stall": {
              "type": "number"
            },
            "cut": {
              "type": "number"
            },
            "reset": {
              "type": "number"
            },
            "split": {
              "type": "number"
            },
            "reorder": {
              "type": "number"
            },
            "duplicate": {
              "type": "number"
            },
            "drop": {
              "type": "number"
            }
          },
          "description": "The weight of each kind. A kind without a weight, or with the weight 0, does not occur."
        },
        "within": {
          "$ref": "#/$defs/Trigger",
          "description": "Each point is a whole number from 0 to less than this limit, in the measure of the limit."
        },
        "directions": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Direction"
          },
          "description": "The directions to draw from. The default is both directions."
        },
        "ranges": {
          "type": "object",
          "properties": {
            "delayMs": {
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
            "delayForMs": {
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
            "stallMs": {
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
            "splitPieces": {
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
            "splitGapMs": {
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
            "reorderCount": {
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
            "reorderHoldMs": {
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
            "duplicateCopies": {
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
            "dropCount": {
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
              "maxItems": 2,
              "description": "The burst length of a `drop`: the count of the frames that do not go out."
            }
          },
          "description": "The intervals of the parameters. Each interval that the spec does not give comes from `DEFAULT_FAULT_RANGES`."
        }
      },
      "required": [
        "connections",
        "perConnection",
        "kinds",
        "within"
      ]
    },
    "FaultWindow": {
      "type": "object",
      "properties": {
        "from": {
          "type": "number"
        },
        "to": {
          "type": "number"
        }
      },
      "required": [
        "from",
        "to"
      ]
    },
    "FsyncErrorFault": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "fsync-error"
        },
        "keepDirty": {
          "type": "boolean",
          "description": "With true, the disk keeps the writes of the file after the error. The default is false: the disk drops them, as Linux does."
        },
        "at": {
          "$ref": "#/$defs/StopTrigger"
        }
      },
      "required": [
        "kind",
        "at"
      ]
    },
    "HealthSample": {
      "type": "object",
      "properties": {
        "at": {
          "type": "number"
        },
        "up": {
          "type": "boolean"
        }
      },
      "required": [
        "at",
        "up"
      ]
    },
    "LatencyOptions": {
      "type": "object",
      "properties": {
        "stepMs": {
          "type": "number",
          "description": "The length of each step, in ms. Each step gets the mean delay of the profile over the step."
        },
        "direction": {
          "enum": [
            "down",
            "up"
          ],
          "description": "The direction of the delay. The default is `down`, the replies of the server."
        }
      },
      "required": [
        "stepMs"
      ]
    },
    "LoadMeasure": {
      "type": "object",
      "properties": {
        "planned": {
          "type": "number",
          "description": "This count is the number of arrivals in the schedule."
        },
        "unsent": {
          "type": "number",
          "description": "This count is the number of arrivals that the driver did not send."
        },
        "unfinished": {
          "type": "number",
          "description": "This count is the number of arrivals that had no reply at the end of the run."
        },
        "latency": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "These times are the reply less the planned time: what a user waited."
        },
        "service": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "These times are the reply less the send: the measure of a closed-loop driver."
        },
        "lag": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "These times are the send less the planned time, for each arrival that the driver sent."
        },
        "censored": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "These times are the age at the end of each arrival with no reply. Each one is a lower bound of a latency."
        },
        "seconds": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SecondSample"
          },
          "description": "These samples are the seconds that the driver read, in order of time. A run with no list of samples has no such field."
        }
      },
      "required": [
        "planned",
        "unsent",
        "unfinished",
        "latency",
        "service",
        "lag",
        "censored"
      ]
    },
    "LoopRequest": {
      "type": "object",
      "properties": {
        "sent": {
          "type": "number"
        },
        "done": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "This time is null for a request with no reply at the end of the run. Only the last request has it."
        }
      },
      "required": [
        "sent",
        "done"
      ]
    },
    "LoseUnsyncedFault": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "lose-unsynced"
        },
        "at": {
          "$ref": "#/$defs/StopTrigger"
        }
      },
      "required": [
        "kind",
        "at"
      ]
    },
    "Phase": {
      "type": "object",
      "properties": {
        "ms": {
          "type": "number"
        },
        "from": {
          "type": "number"
        },
        "to": {
          "type": "number"
        }
      },
      "required": [
        "ms",
        "from",
        "to"
      ]
    },
    "Schedule": {
      "type": "object",
      "properties": {
        "format": {
          "const": "rigor-schedule/1",
          "description": "The name and the version of the format."
        },
        "arrivals": {
          "$ref": "#/$defs/Arrivals",
          "description": "This word names the arrival process."
        },
        "seed": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            },
            {
              "type": "number"
            }
          ],
          "description": "The seed of the gaps, or `null` for a schedule with no seed."
        },
        "profile": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Phase"
          },
          "description": "The phases of the load, in order."
        },
        "times": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "These are the planned times, in ms from the start, in order."
        }
      },
      "required": [
        "format",
        "arrivals",
        "seed",
        "profile",
        "times"
      ]
    },
    "ScheduleCheck": {
      "type": "object",
      "properties": {
        "held": {
          "type": "boolean",
          "description": "This flag is true when the driver sent each arrival within the limit."
        },
        "worst": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "This time is the largest size of a lag, or null with no send."
        },
        "late": {
          "type": "number",
          "description": "This count is the number of sends past the limit."
        },
        "reason": {
          "type": "string",
          "description": "This sentence gives the result with its counts."
        }
      },
      "required": [
        "held",
        "worst",
        "late",
        "reason"
      ]
    },
    "ScheduleOptions": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "arrivals": {
              "const": "poisson"
            },
            "seed": {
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
          "required": [
            "arrivals",
            "seed"
          ]
        },
        {
          "type": "object",
          "properties": {
            "arrivals": {
              "const": "uniform"
            }
          },
          "required": [
            "arrivals"
          ]
        }
      ]
    },
    "SecondSample": {
      "type": "object",
      "properties": {
        "at": {
          "type": "number",
          "description": "This time is the start of the second, in ms from the start of the schedule."
        },
        "cpu": {
          "type": "number",
          "description": "This share is the processor time of the process over the time of the sample. One full core reads 1."
        },
        "loopP99": {
          "type": "number",
          "description": "This time is the p99 of the delay of the event loop in this second, in ms."
        },
        "loopMax": {
          "type": "number",
          "description": "This time is the largest delay of the event loop in this second, in ms."
        }
      },
      "required": [
        "at"
      ]
    },
    "SlowDiskFault": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "slow"
        },
        "ms": {
          "type": "number",
          "description": "The added time of each write and each fsync, a whole number of ms from 1."
        },
        "at": {
          "$ref": "#/$defs/StopTrigger"
        }
      },
      "required": [
        "kind",
        "ms",
        "at"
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
    "StopPlan": {
      "type": "object",
      "properties": {
        "format": {
          "const": "rigor-stops/1",
          "description": "The name and the version of the format."
        },
        "seed": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            },
            {
              "type": "number"
            }
          ],
          "description": "The seed of a plan from a spec, or `null` for a plan that a person wrote."
        },
        "stops": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Stop"
          },
          "description": "The stops, one for each run. In a plan from a spec, the stops are in the order of their points, then of their signals."
        }
      },
      "required": [
        "format",
        "seed",
        "stops"
      ]
    },
    "StopSpec": {
      "type": "object",
      "properties": {
        "within": {
          "$ref": "#/$defs/StopTrigger",
          "description": "Each point is a whole number from 0 to less than this limit, in the measure of the limit. For steps, the limit is the number of the stop points of a complete run, for example from `countStops` of `@mark1russell7/rigor-testkit`."
        },
        "draws": {
          "type": "number",
          "description": "The number of the seeded points between the edges."
        },
        "signals": {
          "type": "array",
          "items": {
            "enum": [
              "SIGKILL",
              "SIGTERM"
            ]
          },
          "description": "The signals of each point. The default is `[\"SIGKILL\"]`."
        }
      },
      "required": [
        "within",
        "draws"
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
    },
    "TornWriteFault": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "torn-write"
        },
        "keep": {
          "type": "number",
          "description": "The part of the bytes of the write that the disk keeps, from 0 to less than 1. A harness rounds it down to whole sectors."
        },
        "at": {
          "$ref": "#/$defs/StopTrigger"
        }
      },
      "required": [
        "kind",
        "keep",
        "at"
      ]
    },
    "Trigger": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "byte": {
              "type": "number"
            }
          },
          "required": [
            "byte"
          ]
        },
        {
          "type": "object",
          "properties": {
            "frame": {
              "type": "number"
            }
          },
          "required": [
            "frame"
          ]
        },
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
        }
      ]
    },
    "WindowFault": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "window": {
              "$ref": "#/$defs/FaultWindow"
            },
            "direction": {
              "$ref": "#/$defs/Direction"
            },
            "at": {
              "$ref": "#/$defs/Trigger"
            },
            "kind": {
              "const": "answer"
            },
            "status": {
              "type": "number",
              "description": "The status of the response, from 200 to 599."
            },
            "fields": {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "type": "string"
              },
              "description": "The fields of the response, for example `retry-after` or `etag`. The names of `ANSWER_RESERVED_FIELDS` are not fields."
            },
            "body": {
              "type": "string",
              "description": "The body of the response, as text. The proxy writes it in UTF-8."
            }
          },
          "required": [
            "window",
            "direction",
            "at",
            "kind",
            "status"
          ]
        },
        {
          "type": "object",
          "properties": {
            "window": {
              "$ref": "#/$defs/FaultWindow"
            },
            "direction": {
              "$ref": "#/$defs/Direction"
            },
            "at": {
              "$ref": "#/$defs/Trigger"
            },
            "kind": {
              "const": "cut"
            }
          },
          "required": [
            "window",
            "direction",
            "at",
            "kind"
          ]
        },
        {
          "type": "object",
          "properties": {
            "window": {
              "$ref": "#/$defs/FaultWindow"
            },
            "direction": {
              "$ref": "#/$defs/Direction"
            },
            "at": {
              "$ref": "#/$defs/Trigger"
            },
            "kind": {
              "const": "delay"
            },
            "ms": {
              "type": "number"
            },
            "forMs": {
              "type": "number"
            }
          },
          "required": [
            "window",
            "direction",
            "at",
            "kind",
            "ms",
            "forMs"
          ]
        },
        {
          "type": "object",
          "properties": {
            "window": {
              "$ref": "#/$defs/FaultWindow"
            },
            "direction": {
              "$ref": "#/$defs/Direction"
            },
            "at": {
              "$ref": "#/$defs/Trigger"
            },
            "kind": {
              "const": "drop"
            },
            "count": {
              "type": "number"
            }
          },
          "required": [
            "window",
            "direction",
            "at",
            "kind",
            "count"
          ]
        },
        {
          "type": "object",
          "properties": {
            "window": {
              "$ref": "#/$defs/FaultWindow"
            },
            "direction": {
              "$ref": "#/$defs/Direction"
            },
            "at": {
              "$ref": "#/$defs/Trigger"
            },
            "kind": {
              "const": "duplicate"
            },
            "copies": {
              "type": "number"
            }
          },
          "required": [
            "window",
            "direction",
            "at",
            "kind",
            "copies"
          ]
        },
        {
          "type": "object",
          "properties": {
            "window": {
              "$ref": "#/$defs/FaultWindow"
            },
            "direction": {
              "$ref": "#/$defs/Direction"
            },
            "at": {
              "$ref": "#/$defs/Trigger"
            },
            "kind": {
              "const": "reorder"
            },
            "count": {
              "type": "number"
            },
            "holdMs": {
              "type": "number"
            }
          },
          "required": [
            "window",
            "direction",
            "at",
            "kind",
            "count",
            "holdMs"
          ]
        },
        {
          "type": "object",
          "properties": {
            "window": {
              "$ref": "#/$defs/FaultWindow"
            },
            "direction": {
              "$ref": "#/$defs/Direction"
            },
            "at": {
              "$ref": "#/$defs/Trigger"
            },
            "kind": {
              "const": "reset"
            }
          },
          "required": [
            "window",
            "direction",
            "at",
            "kind"
          ]
        },
        {
          "type": "object",
          "properties": {
            "window": {
              "$ref": "#/$defs/FaultWindow"
            },
            "direction": {
              "$ref": "#/$defs/Direction"
            },
            "at": {
              "$ref": "#/$defs/Trigger"
            },
            "kind": {
              "const": "split"
            },
            "pieces": {
              "type": "number"
            },
            "gapMs": {
              "type": "number"
            }
          },
          "required": [
            "window",
            "direction",
            "at",
            "kind",
            "pieces",
            "gapMs"
          ]
        },
        {
          "type": "object",
          "properties": {
            "window": {
              "$ref": "#/$defs/FaultWindow"
            },
            "direction": {
              "$ref": "#/$defs/Direction"
            },
            "at": {
              "$ref": "#/$defs/Trigger"
            },
            "kind": {
              "const": "stall"
            },
            "ms": {
              "type": "number"
            }
          },
          "required": [
            "window",
            "direction",
            "at",
            "kind",
            "ms"
          ]
        }
      ]
    },
    "WindowLimits": {
      "type": "object",
      "properties": {
        "detectMs": {
          "type": "number",
          "description": "The signal goes down in this time after the start of the window."
        },
        "recoverMs": {
          "type": "number",
          "description": "The signal comes up in this time after the end of the window, or after the detection when it comes later."
        }
      },
      "required": [
        "detectMs",
        "recoverMs"
      ]
    },
    "WindowResponse": {
      "type": "object",
      "properties": {
        "detectMs": {
          "type": "number",
          "description": "The time from the start of the window to the first sample down at or after it. It is absent when no sample is down."
        },
        "recoverMs": {
          "type": "number",
          "description": "The time from the end of the window to the first sample up at or after it. When the detection comes after the end of the window, the time counts from the detection. It is absent when no such sample is up."
        },
        "detected": {
          "$ref": "#/$defs/WindowVerdict",
          "description": "The verdict of the detection time."
        },
        "recovered": {
          "$ref": "#/$defs/WindowVerdict",
          "description": "The verdict of the recovery time."
        },
        "problems": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The reasons of each verdict that is not a pass."
        }
      },
      "required": [
        "detected",
        "recovered",
        "problems"
      ]
    },
    "WindowVerdict": {
      "enum": [
        "fail",
        "no read",
        "pass"
      ]
    }
  },
  "procedures": [
    {
      "name": "checkDiskFault",
      "path": [
        "chaos",
        "checkDiskFault"
      ],
      "description": "This function gives each problem of a disk fault. An empty list means that the fault is valid.",
      "params": [
        "fault"
      ],
      "input": {
        "type": "object",
        "properties": {
          "fault": {
            "$ref": "#/$defs/DiskFault"
          }
        },
        "required": [
          "fault"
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
      "name": "checkDiskPlan",
      "path": [
        "chaos",
        "checkDiskPlan"
      ],
      "description": "This function gives each problem of a disk plan. An empty list means that the plan is valid.",
      "params": [
        "plan"
      ],
      "input": {
        "type": "object",
        "properties": {
          "plan": {
            "$ref": "#/$defs/DiskPlan"
          }
        },
        "required": [
          "plan"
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
      "name": "checkDiskSpec",
      "path": [
        "chaos",
        "checkDiskSpec"
      ],
      "description": "This function gives each problem of a disk spec. An empty list means that the spec is valid.",
      "params": [
        "spec"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/DiskSpec"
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
      "name": "checkFault",
      "path": [
        "chaos",
        "checkFault"
      ],
      "description": "This function gives each problem of one fault. An empty list means that the fault is valid.",
      "params": [
        "fault"
      ],
      "input": {
        "type": "object",
        "properties": {
          "fault": {
            "$ref": "#/$defs/Fault"
          }
        },
        "required": [
          "fault"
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
      "name": "checkFaultPlan",
      "path": [
        "chaos",
        "checkFaultPlan"
      ],
      "description": "This function gives each problem of a plan. An empty list means that the plan is valid.",
      "params": [
        "plan"
      ],
      "input": {
        "type": "object",
        "properties": {
          "plan": {
            "$ref": "#/$defs/FaultPlan"
          }
        },
        "required": [
          "plan"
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
      "name": "checkFaultSpec",
      "path": [
        "chaos",
        "checkFaultSpec"
      ],
      "description": "This function gives each problem of a spec. An empty list means that the spec is valid.",
      "params": [
        "spec"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/FaultSpec"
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
      "name": "checkProfile",
      "path": [
        "chaos",
        "checkProfile"
      ],
      "description": "This function gives each problem of a profile. An empty list means that the profile is valid.",
      "params": [
        "profile"
      ],
      "input": {
        "type": "object",
        "properties": {
          "profile": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Phase"
            }
          }
        },
        "required": [
          "profile"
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
      "name": "checkStop",
      "path": [
        "chaos",
        "checkStop"
      ],
      "description": "This function gives each problem of a stop. An empty list means that the stop is valid.",
      "params": [
        "stop"
      ],
      "input": {
        "type": "object",
        "properties": {
          "stop": {
            "$ref": "#/$defs/Stop"
          }
        },
        "required": [
          "stop"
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
      "name": "checkStopPlan",
      "path": [
        "chaos",
        "checkStopPlan"
      ],
      "description": "This function gives each problem of a plan. An empty list means that the plan is valid.",
      "params": [
        "plan"
      ],
      "input": {
        "type": "object",
        "properties": {
          "plan": {
            "$ref": "#/$defs/StopPlan"
          }
        },
        "required": [
          "plan"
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
      "name": "checkStopSpec",
      "path": [
        "chaos",
        "checkStopSpec"
      ],
      "description": "This function gives each problem of a spec. An empty list means that the spec is valid.",
      "params": [
        "spec"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/StopSpec"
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
      "name": "checkWindowFault",
      "path": [
        "chaos",
        "checkWindowFault"
      ],
      "description": "This function gives each problem of one fault of a window. An empty list means that the fault is valid.",
      "params": [
        "fault"
      ],
      "input": {
        "type": "object",
        "properties": {
          "fault": {
            "$ref": "#/$defs/WindowFault"
          }
        },
        "required": [
          "fault"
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
      "name": "closedLoopPlan",
      "path": [
        "chaos",
        "closedLoopPlan"
      ],
      "description": "This function gives the plan and the completions of a closed-loop run, for `measureLoad`. The requests are in the order of their sends. The function throws a `RangeError` for a send before the reply of the request before it. It throws the same error for a missing reply before the last request. A time past the end and a bad option also give this error.",
      "params": [
        "requests",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "requests": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/LoopRequest"
            }
          },
          "options": {
            "$ref": "#/$defs/ClosedLoopOptions"
          }
        },
        "required": [
          "requests",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ClosedLoopRun"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "constant",
      "path": [
        "chaos",
        "constant"
      ],
      "description": "This function gives one phase with a fixed rate.",
      "params": [
        "rate",
        "ms"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rate": {
            "type": "number"
          },
          "ms": {
            "type": "number"
          }
        },
        "required": [
          "rate",
          "ms"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Phase"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "diskPlan",
      "path": [
        "chaos",
        "diskPlan"
      ],
      "description": "This function draws a disk plan from a spec and a seed. The points are those of `stopPlan`: the edges 0, 1 and the limit less 1, and `draws` distinct seeded points between them. Each point has one fault for each kind of the spec. The part of a `torn-write` is a seeded eighth from 0 to 7/8. Its draws do not change the points. This function throws a `RangeError` for a spec with problems.",
      "params": [
        "spec",
        "seed"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/DiskSpec"
          },
          "seed": {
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
        "required": [
          "spec",
          "seed"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/DiskPlan"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "diskPlanOf",
      "path": [
        "chaos",
        "diskPlanOf"
      ],
      "description": "This function makes a plan from faults that a person wrote. The faults keep their order. This function throws a `RangeError` for a fault with problems.",
      "params": [
        "faults"
      ],
      "input": {
        "type": "object",
        "properties": {
          "faults": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/DiskFault"
            }
          }
        },
        "required": [
          "faults"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/DiskPlan"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "expectedArrivals",
      "path": [
        "chaos",
        "expectedArrivals"
      ],
      "description": "This function gives the number of arrivals of a profile on average: the area under its rate.",
      "params": [
        "profile"
      ],
      "input": {
        "type": "object",
        "properties": {
          "profile": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Phase"
            }
          }
        },
        "required": [
          "profile"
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
      "name": "failureWindows",
      "path": [
        "chaos",
        "failureWindows"
      ],
      "description": "This function gives the failure windows of a profile. Here the value of each phase is a rate of failures each second. The failures start at the times of `schedule` with Poisson arrivals and the seed. Each failure lasts `widthMs`. Two failures that overlap or touch make one window. The same profile and the same seed give the same windows on one platform. This function throws a `RangeError` for a bad profile, a bad width or a bad fault.",
      "params": [
        "profile",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "profile": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Phase"
            }
          },
          "options": {
            "$ref": "#/$defs/FailureOptions"
          }
        },
        "required": [
          "profile",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/WindowFault"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "faultPlan",
      "path": [
        "chaos",
        "faultPlan"
      ],
      "description": "This function draws a fault plan from a spec and a seed. Each connection draws from its own stream, `fork` of the seed. Thus a spec with more connections keeps the faults of the first connections. The faults of a connection are in the order of their points. This function throws a `RangeError` for a spec with problems.",
      "params": [
        "spec",
        "seed"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/FaultSpec"
          },
          "seed": {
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
        "required": [
          "spec",
          "seed"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/FaultPlan"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "faultPlanOf",
      "path": [
        "chaos",
        "faultPlanOf"
      ],
      "description": "This function makes a plan from faults that a person wrote. The faults go into the order of their connections, and the faults of one connection keep their order. The faults of windows keep their order. With one window fault or more, the plan has the format `rigor-faults/2`. This function throws a `RangeError` for a fault with problems.",
      "params": [
        "faults",
        "windows"
      ],
      "input": {
        "type": "object",
        "properties": {
          "faults": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Fault"
            }
          },
          "windows": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/WindowFault"
            }
          }
        },
        "required": [
          "faults"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/FaultPlan"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "faultsOf",
      "path": [
        "chaos",
        "faultsOf"
      ],
      "description": "This function gives the faults of one connection, in the order of the plan.",
      "params": [
        "plan",
        "connection"
      ],
      "input": {
        "type": "object",
        "properties": {
          "plan": {
            "$ref": "#/$defs/FaultPlan"
          },
          "connection": {
            "type": "number"
          }
        },
        "required": [
          "plan",
          "connection"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Fault"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "latencyQuantile",
      "path": [
        "chaos",
        "latencyQuantile"
      ],
      "description": "This function gives a quantile of the latency, with each arrival with no reply at its lower bound. With a censored value, the result is a lower bound of the true quantile. It uses the nearest rank, thus the result is a measured value. It throws a `RangeError` for a run with no arrivals.",
      "params": [
        "measure",
        "p"
      ],
      "input": {
        "type": "object",
        "properties": {
          "measure": {
            "$ref": "#/$defs/LoadMeasure"
          },
          "p": {
            "type": "number"
          }
        },
        "required": [
          "measure",
          "p"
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
      "name": "latencyWindows",
      "path": [
        "chaos",
        "latencyWindows"
      ],
      "description": "This function gives the delay windows of a profile. Here the value of each phase is a delay in ms, not a rate. Each step of `stepMs` gets one `delay` window with the mean delay of the profile over the step. A step with no delay gets no window. Each step has its own window, also when two steps have one delay. A merged window has a longer `forMs`, thus a connection that opens late in it keeps the delay too long after its end.",
      "params": [
        "profile",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "profile": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Phase"
            }
          },
          "options": {
            "$ref": "#/$defs/LatencyOptions"
          }
        },
        "required": [
          "profile",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/WindowFault"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "measureLoad",
      "path": [
        "chaos",
        "measureLoad"
      ],
      "description": "This function gives the measure of a run. `end` is the end of the run, in ms from the start of the schedule. It throws a `RangeError` for an index outside the schedule and for two completions of one index. It throws the same error for a reply before its send and for a time past `end`.",
      "params": [
        "plan",
        "completions",
        "end",
        "seconds"
      ],
      "input": {
        "type": "object",
        "properties": {
          "plan": {
            "$ref": "#/$defs/Schedule"
          },
          "completions": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Completion"
            }
          },
          "end": {
            "type": "number"
          },
          "seconds": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/SecondSample"
            }
          }
        },
        "required": [
          "plan",
          "completions",
          "end"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LoadMeasure"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "ramp",
      "path": [
        "chaos",
        "ramp"
      ],
      "description": "This function gives one phase with a rate that moves in a line.",
      "params": [
        "from",
        "to",
        "ms"
      ],
      "input": {
        "type": "object",
        "properties": {
          "from": {
            "type": "number"
          },
          "to": {
            "type": "number"
          },
          "ms": {
            "type": "number"
          }
        },
        "required": [
          "from",
          "to",
          "ms"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Phase"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "schedule",
      "path": [
        "chaos",
        "schedule"
      ],
      "description": "This function gives the schedule of a profile. The same profile and the same options give the same times on one platform. A `poisson` schedule uses `Math.log`, thus a record keeps its times, and a later run reads them from the record. This function throws a `RangeError` for a profile with problems.",
      "params": [
        "profile",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "profile": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Phase"
            }
          },
          "options": {
            "$ref": "#/$defs/ScheduleOptions"
          }
        },
        "required": [
          "profile",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Schedule"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "scheduleHeld",
      "path": [
        "chaos",
        "scheduleHeld"
      ],
      "description": "This function tells if a driver kept the schedule: it sent each arrival, each within `limit` ms of its planned time. A run that fails this check measures its driver, not the target, thus an A/A run with no fault reads it first.",
      "params": [
        "measure",
        "limit"
      ],
      "input": {
        "type": "object",
        "properties": {
          "measure": {
            "$ref": "#/$defs/LoadMeasure"
          },
          "limit": {
            "type": "number"
          }
        },
        "required": [
          "measure",
          "limit"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ScheduleCheck"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "spike",
      "path": [
        "chaos",
        "spike"
      ],
      "description": "This function gives a fixed rate with one interval at a higher rate.",
      "params": [
        "base",
        "peak",
        "shape"
      ],
      "input": {
        "type": "object",
        "properties": {
          "base": {
            "type": "number"
          },
          "peak": {
            "type": "number"
          },
          "shape": {
            "type": "object",
            "properties": {
              "before": {
                "type": "number"
              },
              "width": {
                "type": "number"
              },
              "after": {
                "type": "number"
              }
            },
            "required": [
              "before",
              "width",
              "after"
            ]
          }
        },
        "required": [
          "base",
          "peak",
          "shape"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Phase"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "steps",
      "path": [
        "chaos",
        "steps"
      ],
      "description": "This function gives one fixed phase for each rate, each with the length `ms`.",
      "params": [
        "rates",
        "ms"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rates": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "ms": {
            "type": "number"
          }
        },
        "required": [
          "rates",
          "ms"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Phase"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "stopPlan",
      "path": [
        "chaos",
        "stopPlan"
      ],
      "description": "This function draws a stop plan from a spec and a seed. The points are those of `sweepPoints`: the edges 0, 1 and the limit less 1, and `draws` distinct seeded points between them. When the limit has fewer points than `draws + 3`, the plan has each point from 0 to the limit less 1. Each point has one stop for each signal of the spec. This function throws a `RangeError` for a spec with problems.",
      "params": [
        "spec",
        "seed"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/StopSpec"
          },
          "seed": {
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
        "required": [
          "spec",
          "seed"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/StopPlan"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "stopPlanOf",
      "path": [
        "chaos",
        "stopPlanOf"
      ],
      "description": "This function makes a plan from stops that a person wrote. The stops keep their order. This function throws a `RangeError` for a stop with problems.",
      "params": [
        "stops"
      ],
      "input": {
        "type": "object",
        "properties": {
          "stops": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Stop"
            }
          }
        },
        "required": [
          "stops"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/StopPlan"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "stopTriggerOf",
      "path": [
        "chaos",
        "stopTriggerOf"
      ],
      "description": "This function gives the measure and the value of a point of a stop, or `undefined` when the point is not valid.",
      "params": [
        "at"
      ],
      "input": {
        "type": "object",
        "properties": {
          "at": {
            "$ref": "#/$defs/StopTrigger"
          }
        },
        "required": [
          "at"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "measure": {
                "enum": [
                  "ms",
                  "step"
                ]
              },
              "value": {
                "type": "number"
              }
            },
            "required": [
              "measure",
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
      "name": "sweepPoints",
      "path": [
        "chaos",
        "sweepPoints"
      ],
      "description": "This function gives the points of a sweep of one fault over a stream of `length` units, in order. The points are the edges 0, 1 and `length - 1`, and `draws` distinct seeded points from 2 to `length - 2`. A sweep puts the fault at one point in each run. The unit is the measure of the point: bytes, frames or ms. This function throws a `RangeError` when `length` is less than `draws + 3`.",
      "params": [
        "length",
        "draws",
        "seed"
      ],
      "input": {
        "type": "object",
        "properties": {
          "length": {
            "type": "number"
          },
          "draws": {
            "type": "number"
          },
          "seed": {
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
        "required": [
          "length",
          "draws",
          "seed"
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
      "name": "triggerOf",
      "path": [
        "chaos",
        "triggerOf"
      ],
      "description": "This function gives the measure and the value of a point, or `undefined` when the point is not valid.",
      "params": [
        "at"
      ],
      "input": {
        "type": "object",
        "properties": {
          "at": {
            "$ref": "#/$defs/Trigger"
          }
        },
        "required": [
          "at"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "measure": {
                "enum": [
                  "byte",
                  "frame",
                  "ms"
                ]
              },
              "value": {
                "type": "number"
              }
            },
            "required": [
              "measure",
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
      "name": "windowResponse",
      "path": [
        "chaos",
        "windowResponse"
      ],
      "description": "This function gives the response of a health signal to a window, and the verdicts of the gates `detected` and `recovered`. A gate has no read in these cases:",
      "params": [
        "window",
        "samples",
        "limits"
      ],
      "input": {
        "type": "object",
        "properties": {
          "window": {
            "$ref": "#/$defs/FaultWindow"
          },
          "samples": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/HealthSample"
            }
          },
          "limits": {
            "$ref": "#/$defs/WindowLimits"
          }
        },
        "required": [
          "window",
          "samples",
          "limits"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/WindowResponse"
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
    "values": 11,
    "types": 47
  }
};
