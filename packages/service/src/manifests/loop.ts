// The manifest of @mark1russell7/service 0.15.2, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/service",
  "version": "0.15.2",
  "entry": "./loop",
  "namespace": [
    "service",
    "loop"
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
    "Budget": {
      "type": "object",
      "properties": {
        "rounds": {
          "type": "number",
          "description": "This whole number from 1 is the most rounds that start in one window."
        },
        "per": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the length of the window. It has a bound and it is above zero."
        }
      },
      "required": [
        "rounds",
        "per"
      ]
    },
    "Extent": {
      "anyOf": [
        {
          "$ref": "#/$defs/Quantity"
        },
        {
          "$ref": "#/$defs/Unbounded"
        }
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
    "Unbounded": {
      "type": "object",
      "properties": {
        "value": {
          "const": "infinite",
          "description": "This word tells that the extent has no limit."
        },
        "unit": {
          "type": "string",
          "description": "This text is the unit that a limit has."
        }
      },
      "required": [
        "value",
        "unit"
      ]
    }
  },
  "procedures": [
    {
      "name": "scheduleProblems",
      "path": [
        "service",
        "loop",
        "scheduleProblems"
      ],
      "description": "This function gives the problems of a schedule. A loop with a schedule that has problems throws when it is made.",
      "params": [
        "schedule"
      ],
      "input": {
        "type": "object",
        "properties": {
          "schedule": {
            "type": "object",
            "properties": {
              "from": {
                "enum": [
                  "end",
                  "start"
                ],
                "description": "`start` plans each round one period after the planned start of the last round. `end` plans it one period after the end."
              },
              "period": {
                "$ref": "#/$defs/Extent",
                "description": "This time is the period between two rounds of a lane. A time without a bound starts a round only at `wake()`."
              },
              "jitter": {
                "type": "number",
                "description": "This fraction below 1 is the jitter of each period: each period is `period × (1 ± jitter)`."
              },
              "first": {
                "$ref": "#/$defs/Extent",
                "description": "This time is the delay of the first round of each lane after the start. A time without a bound waits for `wake()`."
              },
              "timeout": {
                "$ref": "#/$defs/Extent",
                "description": "This time bounds one round. At it, the scope of the round aborts, and the round is a failure."
              },
              "backoff": {
                "anyOf": [
                  {
                    "type": "null"
                  },
                  {
                    "$ref": "#/$defs/Backoff"
                  }
                ],
                "description": "This policy gives the delay after each failure in sequence. `null` keeps the period after a failure."
              },
              "overlap": {
                "enum": [
                  "allow",
                  "fail",
                  "queue",
                  "skip"
                ],
                "description": "This setting acts on a round that is due while its lane has a round in flight. The due round fails at once (`fail`), does not occur (`skip`), or starts beside the other round (`allow`). With `queue`, one due round waits for the end of the other round, and each later one does not occur. Only a schedule from `start` reads it: a lane from `end` has one round at a time."
              },
              "missed": {
                "enum": [
                  "all",
                  "none",
                  "one"
                ],
                "description": "This setting acts when a loop is late, and one or more later planned starts also passed. An example is a computer that was asleep. With `one`, one round starts for all of them. With `all`, each of them gets a round, in sequence, and at most 100 wait. With `none`, no round starts before the next planned start. Only a schedule from `start` reads it. The default is `one`."
              },
              "lanes": {
                "type": "number",
                "description": "This whole number from 1 is the count of lanes. Each lane is one instance of the machine."
              },
              "budget": {
                "anyOf": [
                  {
                    "type": "null"
                  },
                  {
                    "$ref": "#/$defs/Budget"
                  }
                ],
                "description": "This budget bounds the starts of all lanes together. `null` is no bound."
              },
              "hold": {
                "type": "boolean",
                "description": "`true`: the timers of the schedule keep a Node process alive. `false`: only the deadline of a round in flight keeps it alive."
              },
              "stable": {
                "anyOf": [
                  {
                    "type": "null"
                  },
                  {
                    "$ref": "#/$defs/Quantity"
                  },
                  {
                    "$ref": "#/$defs/Unbounded"
                  }
                ],
                "description": "This time is the proof that a lane works. `null`: each pass is the proof, and it sets the count of failures in sequence to zero. A time: a round proves its lane when it uses `reset()` of its context, or when it stays in flight for this time. A round with a proof sets the count to zero before its outcome counts. A round with no proof is a failure, also when it passes. Thus a stream that opens and then drops at once backs off up to its cap."
              }
            },
            "required": [
              "from",
              "period",
              "jitter",
              "first",
              "timeout",
              "backoff",
              "overlap",
              "lanes",
              "budget",
              "hold",
              "stable"
            ],
            "additionalProperties": false,
            "description": "The procedure does not take schedule.calendar: it is not JSON."
          }
        },
        "required": [
          "schedule"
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
        "schedule.calendar"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "loop",
      "reason": "function-parameter",
      "detail": "round: Round"
    },
    {
      "name": "pollSchedule",
      "reason": "output-not-json",
      "detail": "calendar: an object with the method wall"
    },
    {
      "name": "streamSchedule",
      "reason": "output-not-json",
      "detail": "calendar: an object with the method wall"
    },
    {
      "name": "workerSchedule",
      "reason": "output-not-json",
      "detail": "calendar: an object with the method wall"
    }
  ],
  "others": {
    "classes": [],
    "values": 1,
    "types": 19
  }
};
