// The manifest of @mark1russell7/service 0.15.1, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/service",
  "version": "0.15.1",
  "entry": ".",
  "namespace": [
    "service"
  ],
  "$defs": {
    "Allowed": {
      "type": "object",
      "properties": {
        "allowed": {
          "const": true
        },
        "remaining": {
          "type": "number"
        },
        "failure": {
          "type": "string",
          "description": "This text is the failure of a shared store, when `onStoreFailure: \"open\"` lets the take in."
        },
        "lease": {
          "$ref": "#/$defs/Lease",
          "description": "This lease is the held units of a permitted take of an in-flight bound. When the call ends, the caller gives the decision to the release of the limiter. A rate policy gives no lease. A take that `onStoreFailure: \"open\"` lets in gives no lease either."
        }
      },
      "required": [
        "allowed",
        "remaining"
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
    "Binding": {
      "type": "object",
      "properties": {
        "margin": {
          "type": "number"
        },
        "margins": {
          "type": "array",
          "items": {
            "type": "number"
          }
        }
      },
      "additionalProperties": {
        "anyOf": [
          {
            "type": "number"
          },
          {
            "const": "inf"
          },
          {
            "const": "off"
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
    "Bound": {
      "anyOf": [
        {
          "type": "number"
        },
        {
          "const": "inf"
        },
        {
          "const": "off"
        }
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
    "CalendarWindow": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "calendar"
        },
        "unit": {
          "enum": [
            "day",
            "month"
          ]
        },
        "zone": {
          "type": "string",
          "description": "The IANA name of the time zone, for example `America/Chicago` or `UTC`."
        },
        "start": {
          "$ref": "#/$defs/Quantity",
          "description": "This time of day starts each window: from 0 to less than 24 hours, in whole milliseconds."
        }
      },
      "required": [
        "kind",
        "unit",
        "zone",
        "start"
      ]
    },
    "CapacityRefused": {
      "type": "object",
      "properties": {
        "allowed": {
          "const": false
        },
        "cause": {
          "const": "capacity"
        },
        "units": {
          "type": "number"
        },
        "capacity": {
          "type": "number"
        }
      },
      "required": [
        "allowed",
        "cause",
        "units",
        "capacity"
      ]
    },
    "Change": {
      "type": "object",
      "properties": {
        "rule": {
          "type": "string",
          "description": "This text identifies the rule."
        },
        "before": {
          "$ref": "#/$defs/Verdict",
          "description": "This verdict is the verdict at real time."
        },
        "after": {
          "$ref": "#/$defs/Verdict",
          "description": "This verdict is the verdict after the compression."
        }
      },
      "required": [
        "rule",
        "before",
        "after"
      ]
    },
    "Check": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "dependency": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This name is the dependency that it examines, or null when it reads the state of the process."
        },
        "step": {
          "$ref": "#/$defs/Step"
        },
        "ownConnection": {
          "type": "boolean",
          "description": "This flag tells if it uses the connection of the application. A check on its own connection cannot see a failure of that connection."
        },
        "gates": {
          "enum": [
            null,
            "liveness",
            "readiness"
          ],
          "description": "This gate is the policy that it controls, or null for a check that only reports. It has no default."
        },
        "poll": {
          "$ref": "#/$defs/Poll"
        },
        "marks": {
          "$ref": "#/$defs/ProgressMarks",
          "description": "These are the loops that mark the progress of a check of the step `progress`, and its stall time. Without a declaration, the check names no loops, and `lint()` does not compare its stall time."
        }
      },
      "required": [
        "name",
        "dependency",
        "step",
        "ownConnection",
        "gates",
        "poll"
      ]
    },
    "Compressed": {
      "type": "object",
      "properties": {
        "bind": {
          "$ref": "#/$defs/Binding",
          "description": "This binding has each symbol. A symbol with a mark has its compressed value."
        },
        "unmarked": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "These symbols have no mark. They keep their values, thus the compression proves nothing about them."
        }
      },
      "required": [
        "bind",
        "unmarked"
      ]
    },
    "Compression": {
      "type": "object",
      "properties": {
        "changed": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Change"
          },
          "description": "These are the rules whose verdict the compression changes."
        },
        "unmarked": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "These are the symbols of the rules that have no mark. The compression proves nothing about them."
        }
      },
      "required": [
        "changed",
        "unmarked"
      ]
    },
    "Controller": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "requires": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "routes": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Operation"
          }
        },
        "patterns": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RoutePattern"
          },
          "description": "These patterns match the routes that `routes` does not name, in their sequence: the first pattern that matches a route gives its operations. Without a declaration, the controller has no patterns."
        }
      },
      "required": [
        "name",
        "requires",
        "routes"
      ]
    },
    "Coupling": {
      "type": "object",
      "properties": {
        "from": {
          "$ref": "#/$defs/Gate"
        },
        "to": {
          "$ref": "#/$defs/Gate"
        },
        "effect": {
          "const": "fails"
        }
      },
      "required": [
        "from",
        "to",
        "effect"
      ]
    },
    "Decision": {
      "anyOf": [
        {
          "$ref": "#/$defs/Allowed"
        },
        {
          "$ref": "#/$defs/CapacityRefused"
        },
        {
          "$ref": "#/$defs/WaitRefused"
        }
      ]
    },
    "DelayBand": {
      "type": "object",
      "properties": {
        "low": {
          "type": "number",
          "description": "This time is the least delay, in milliseconds."
        },
        "high": {
          "type": "number",
          "description": "This time is the most delay, in milliseconds."
        }
      },
      "required": [
        "low",
        "high"
      ]
    },
    "Dependency": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "system": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "This identifier is the component in the corpus (`systems.component.postgresql`), or null when the corpus does not have it."
        },
        "knobs": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Extent"
          }
        },
        "operations": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Operation"
          },
          "description": "These are the operations that the service does with it, by name (`GET /v1/forecast`, `INCR`). Each operation declares if it can go again. A dependency usually has the two kinds, thus a dependency has no idempotency of its own. An operation without a declaration does not go again."
        }
      },
      "required": [
        "name",
        "system",
        "knobs",
        "operations"
      ]
    },
    "EdgeKind": {
      "enum": [
        "after",
        "hard",
        "soft"
      ]
    },
    "Evaluated": {
      "type": "object",
      "properties": {
        "lhs": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ]
        },
        "rhs": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ]
        },
        "margin": {
          "type": "number"
        },
        "holds": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "type": "null"
            }
          ]
        }
      },
      "required": [
        "lhs",
        "rhs",
        "margin",
        "holds"
      ]
    },
    "Expr": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "const": {
              "type": "number"
            },
            "unit": {
              "type": "string"
            }
          },
          "required": [
            "const",
            "unit"
          ]
        },
        {
          "type": "object",
          "properties": {
            "expr": {
              "type": "string"
            },
            "unit": {
              "type": "string"
            }
          },
          "required": [
            "expr",
            "unit"
          ]
        },
        {
          "type": "object",
          "properties": {
            "knob": {
              "type": "string"
            },
            "unit": {
              "type": "string"
            }
          },
          "required": [
            "knob",
            "unit"
          ]
        },
        {
          "type": "object",
          "properties": {
            "model": {
              "type": "string"
            },
            "knobs": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "unit": {
              "type": "string"
            }
          },
          "required": [
            "model",
            "knobs",
            "unit"
          ]
        }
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
    "Finding": {
      "type": "object",
      "properties": {
        "rule": {
          "type": "string"
        },
        "scope": {
          "type": "string"
        },
        "verdict": {
          "$ref": "#/$defs/Verdict"
        },
        "statement": {
          "type": "string"
        },
        "window": {
          "type": "string"
        },
        "evaluated": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Evaluated"
          }
        },
        "unbound": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "These are the symbols that have no bound. A \"depends\" verdict waits for them."
        },
        "epochs": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "type": "string"
              }
            ]
          },
          "description": "These are the epochs of the symbols of the rule that the scenario binds (E2). Thus a finding is true for these versions."
        }
      },
      "required": [
        "rule",
        "scope",
        "verdict",
        "statement",
        "evaluated",
        "unbound"
      ]
    },
    "Gate": {
      "enum": [
        "liveness",
        "readiness"
      ]
    },
    "Idempotency": {
      "anyOf": [
        {
          "type": "boolean"
        },
        {
          "type": "object",
          "properties": {
            "key": {
              "type": "string"
            },
            "window": {
              "$ref": "#/$defs/Extent"
            }
          },
          "required": [
            "key",
            "window"
          ]
        }
      ]
    },
    "InFlightBound": {
      "type": "object",
      "properties": {
        "type": {
          "const": "in-flight"
        },
        "limit": {
          "$ref": "#/$defs/Quantity",
          "description": "This count is the most units of one key in flight: taken, not released, and in their lease."
        },
        "lease": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the lease of each take: the longest time that a unit stays in flight with no release."
        },
        "retryAfter": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the `retryAfter` of a refusal, at most the lease. A refusal gives less when enough leases end first."
        }
      },
      "required": [
        "type",
        "limit",
        "lease",
        "retryAfter"
      ]
    },
    "Inequality": {
      "type": "object",
      "properties": {
        "lhs": {
          "$ref": "#/$defs/Side"
        },
        "op": {
          "enum": [
            "<",
            "<=",
            ">",
            ">="
          ]
        },
        "rhs": {
          "$ref": "#/$defs/Side"
        },
        "margin": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "number"
            }
          ],
          "description": "The margin is in seconds, or it is words for a margin that no binding gives (\"a factor of several\"). Words count as 0."
        }
      },
      "required": [
        "lhs",
        "op",
        "rhs"
      ]
    },
    "JobAction": {
      "enum": [
        "ack",
        "reject",
        "requeue"
      ]
    },
    "JobFailure_J": {
      "type": "object",
      "properties": {
        "job": {},
        "error": {},
        "delivery": {
          "type": "number"
        }
      },
      "required": [
        "delivery"
      ]
    },
    "KeyState": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "type": {
              "const": "in-flight"
            },
            "starts": {
              "type": "array",
              "items": {
                "type": "number"
              }
            }
          },
          "required": [
            "type",
            "starts"
          ]
        },
        {
          "type": "object",
          "properties": {
            "type": {
              "const": "sliding-window"
            },
            "stamps": {
              "type": "array",
              "items": {
                "type": "number"
              }
            }
          },
          "required": [
            "type",
            "stamps"
          ]
        },
        {
          "type": "object",
          "properties": {
            "type": {
              "const": "token-bucket"
            },
            "full": {
              "type": "number"
            }
          },
          "required": [
            "type",
            "full"
          ]
        }
      ]
    },
    "Lease": {
      "type": "object",
      "properties": {
        "start": {
          "type": "number",
          "description": "This time is the take, in milliseconds on the clock of the store. The release finds the units of the take by it."
        },
        "units": {
          "type": "number"
        }
      },
      "required": [
        "start",
        "units"
      ]
    },
    "LifecycleEvent": {
      "type": "object",
      "properties": {
        "at": {
          "type": "number",
          "description": "This time is when the transition occurred, in milliseconds on the monotonic clock."
        },
        "machine": {
          "$ref": "#/$defs/MachineName"
        },
        "instance": {
          "type": "string",
          "description": "This name identifies one machine among others of its kind: a check, or the service."
        },
        "from": {
          "type": "string"
        },
        "to": {
          "type": "string"
        },
        "on": {
          "type": "string"
        },
        "detail": {
          "type": "string",
          "description": "This text gives more about the event, for example the cause of a failure."
        }
      },
      "required": [
        "at",
        "machine",
        "instance",
        "from",
        "to",
        "on"
      ]
    },
    "LimitPolicy": {
      "anyOf": [
        {
          "$ref": "#/$defs/InFlightBound"
        },
        {
          "$ref": "#/$defs/SlidingWindow"
        },
        {
          "$ref": "#/$defs/TokenBucket"
        }
      ]
    },
    "LimitRule": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "type": {
              "const": "in-flight"
            },
            "limit": {
              "type": "number"
            },
            "lease": {
              "type": "number",
              "description": "This time is the lease of each take, in milliseconds."
            },
            "retryAfter": {
              "type": "number",
              "description": "This time is the declared `retryAfter` of a refusal, in milliseconds."
            }
          },
          "required": [
            "type",
            "limit",
            "lease",
            "retryAfter"
          ]
        },
        {
          "type": "object",
          "properties": {
            "type": {
              "const": "sliding-window"
            },
            "limit": {
              "type": "number"
            },
            "window": {
              "type": "number",
              "description": "This time is the length of the window, in milliseconds."
            }
          },
          "required": [
            "type",
            "limit",
            "window"
          ]
        },
        {
          "type": "object",
          "properties": {
            "type": {
              "const": "token-bucket"
            },
            "interval": {
              "type": "number",
              "description": "This time is the refill of one token, in milliseconds."
            },
            "burst": {
              "type": "number"
            }
          },
          "required": [
            "type",
            "interval",
            "burst"
          ]
        }
      ]
    },
    "Limiter": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "key": {
          "type": "string",
          "description": "This text tells what the key of each take is, for example `tenant` or `principal`. The caller gives each key."
        },
        "policy": {
          "$ref": "#/$defs/LimitPolicy"
        },
        "store": {
          "$ref": "#/$defs/LimiterStoreSpec"
        },
        "evict": {
          "$ref": "#/$defs/LimiterEviction"
        }
      },
      "required": [
        "name",
        "key",
        "policy",
        "store",
        "evict"
      ]
    },
    "LimiterEviction": {
      "type": "object",
      "properties": {
        "maxKeys": {
          "$ref": "#/$defs/Quantity",
          "description": "This count is the most keys that the store holds. At the cap, the store refuses a take of a new key until a held key is idle for its span (`idleSpan`). A held key keeps its count."
        }
      },
      "required": [
        "maxKeys"
      ]
    },
    "LimiterState": {
      "enum": [
        "limited",
        "new",
        "open"
      ]
    },
    "LimiterStoreSpec": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "local"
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
              "const": "shared"
            },
            "dependency": {
              "type": "string"
            },
            "onStoreFailure": {
              "$ref": "#/$defs/StoreFailure"
            }
          },
          "required": [
            "kind",
            "dependency",
            "onStoreFailure"
          ]
        }
      ]
    },
    "Machine": {
      "type": "object",
      "properties": {
        "format": {
          "const": "mark1russell7.machine/1",
          "description": "This text is the name and the version of the format."
        },
        "id": {
          "type": "string",
          "description": "This text identifies the document."
        },
        "title": {
          "type": "string",
          "description": "This text is the name of the machine for a person."
        },
        "layer": {
          "$ref": "#/$defs/Vantage",
          "description": "This word is the layer that the machine is seen from."
        },
        "version": {
          "type": "string",
          "description": "This text is the version of the document."
        },
        "conditions": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "These texts are the conditions that the document applies to, each by its name."
        },
        "sources": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "ref": {
                "type": "string"
              },
              "rung": {
                "enum": [
                  "derived",
                  "documented",
                  "implemented",
                  "normative",
                  "observed"
                ]
              },
              "note": {
                "type": "string"
              }
            },
            "required": [
              "ref",
              "rung"
            ]
          },
          "description": "These records are the sources of the document, each with the strength of its evidence."
        },
        "states": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "object",
            "properties": {
              "initial": {
                "type": "boolean"
              },
              "final": {
                "type": "boolean"
              },
              "pseudo": {
                "type": "boolean"
              },
              "note": {
                "type": "string"
              }
            }
          },
          "description": "These are the states, each by its name."
        },
        "events": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "object",
            "properties": {
              "kind": {
                "enum": [
                  "app",
                  "local",
                  "packet",
                  "peer",
                  "rx",
                  "timer",
                  "tx"
                ]
              },
              "note": {
                "type": "string"
              }
            },
            "required": [
              "kind"
            ]
          },
          "description": "These are the events, each by its name."
        },
        "knobs": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "object",
            "properties": {
              "key": {
                "type": "string"
              },
              "scope": {
                "type": "string"
              },
              "unit": {
                "anyOf": [
                  {
                    "type": "null"
                  },
                  {
                    "type": "string"
                  }
                ]
              },
              "default": {
                "anyOf": [
                  {
                    "type": "null"
                  },
                  {
                    "type": "number"
                  }
                ]
              },
              "off": {
                "type": "number",
                "description": "This value turns the knob's timers off: a time that reads the knob at it has no bound."
              },
              "note": {
                "type": "string"
              }
            },
            "required": [
              "key",
              "scope",
              "unit",
              "default"
            ]
          },
          "description": "These are the settings that change the timers and the guards, each by its name."
        },
        "timers": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Timer"
          },
          "description": "These are the timers, each by its name."
        },
        "realizes": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Realization"
          },
          "description": "These are the mechanisms whose time this machine gives, by the identifier of each mechanism."
        },
        "over": {
          "$ref": "#/$defs/Over",
          "description": "This is the machine that this machine operates on, for a machine on another machine."
        },
        "transitions": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/TransitionDef"
          },
          "description": "These are the transitions between the states."
        },
        "observe": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "object",
            "properties": {
              "states": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "type": "string"
                }
              },
              "hides": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              },
              "fidelity": {
                "enum": [
                  "complete",
                  "derived",
                  "lossy",
                  "sampled"
                ]
              },
              "note": {
                "type": "string"
              }
            },
            "required": [
              "states",
              "fidelity"
            ]
          },
          "description": "These records tell what each observer shows of the states."
        },
        "generated": {
          "type": "object",
          "properties": {
            "from": {
              "type": "string"
            },
            "by": {
              "type": "string"
            }
          },
          "required": [
            "from",
            "by"
          ],
          "description": "This record tells the source and the program of a document that a program made."
        }
      },
      "required": [
        "format",
        "id",
        "title",
        "layer",
        "version",
        "sources",
        "states",
        "events",
        "knobs",
        "timers",
        "transitions"
      ]
    },
    "MachineName": {
      "enum": [
        "client",
        "drain",
        "exit",
        "gate",
        "latch",
        "poller",
        "watchdog",
        "window"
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
    "MessageTrigger": {
      "type": "object",
      "properties": {
        "match": {
          "$ref": "#/$defs/MessageShape",
          "description": "This shape is the message that starts the shutdown, for example `\"shutdown\"`."
        },
        "as": {
          "enum": [
            "SIGINT",
            "SIGQUIT",
            "SIGTERM"
          ],
          "description": "This signal is the exit signal that the message replaces, for example `SIGTERM` on Windows."
        }
      },
      "required": [
        "match"
      ]
    },
    "NodeEdge": {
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
          "description": "This name is the slot of a map, or null for a dependency of a list."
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
        "ref",
        "edge"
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
    "Operation": {
      "type": "object",
      "properties": {
        "idempotent": {
          "$ref": "#/$defs/Idempotency"
        }
      },
      "required": [
        "idempotent"
      ]
    },
    "Over": {
      "type": "object",
      "properties": {
        "machine": {
          "type": "string",
          "description": "This identifier is the machine below, as a graph identifies its document."
        },
        "states": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "This map gives the state of the lower machine that each state of this machine is on."
        },
        "sets": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Expr"
          },
          "description": "These are the knobs of the lower machine that this machine sets, by their lower names, over its own knobs."
        },
        "ends": {
          "type": "string",
          "description": "This event is the event of this machine that the end of the lower machine arrives as."
        },
        "note": {
          "type": "string"
        }
      },
      "required": [
        "machine",
        "states",
        "sets",
        "ends"
      ]
    },
    "Phase": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "cap": {
          "$ref": "#/$defs/Quantity"
        }
      },
      "required": [
        "name",
        "cap"
      ]
    },
    "PodTiming": {
      "type": "object",
      "properties": {
        "grace": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is `terminationGracePeriodSeconds`: from the deletion of the pod to SIGKILL."
        },
        "preStop": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the preStop sleep, or 0 for no preStop hook. SIGTERM comes after it."
        }
      },
      "required": [
        "grace",
        "preStop"
      ]
    },
    "Poll": {
      "type": "object",
      "properties": {
        "interval": {
          "$ref": "#/$defs/Quantity"
        },
        "jitter": {
          "type": "number"
        },
        "timeout": {
          "$ref": "#/$defs/Quantity"
        }
      },
      "required": [
        "interval",
        "jitter",
        "timeout"
      ]
    },
    "ProcessTrigger": {
      "enum": [
        "ipc-close",
        "ipc-message",
        "parent-exit",
        "stdin-close"
      ]
    },
    "Profile": {
      "type": "object",
      "properties": {
        "readiness": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "type": {
                  "const": "debounce"
                },
                "interval": {
                  "$ref": "#/$defs/Quantity",
                  "description": "This interval is the time between two polls of the signal."
                },
                "failAfter": {
                  "type": "number",
                  "description": "This count is the number of failed polls in sequence before the policy fails."
                },
                "recoverAfter": {
                  "type": "number",
                  "description": "This count is the number of passed polls in sequence before the policy recovers."
                }
              },
              "required": [
                "type",
                "interval",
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
                  "$ref": "#/$defs/Quantity",
                  "description": "This duration is how long the signal fails before the policy fails, on the monotonic clock."
                },
                "recoverAfter": {
                  "$ref": "#/$defs/Quantity",
                  "description": "This duration is how long the signal passes before the policy recovers. Without it, the first pass recovers the policy."
                }
              },
              "required": [
                "type",
                "failAfter"
              ]
            }
          ],
          "description": "This timing is the policy of the readiness checks."
        },
        "liveness": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "type": {
                  "const": "debounce"
                },
                "interval": {
                  "$ref": "#/$defs/Quantity",
                  "description": "This interval is the time between two polls of the signal."
                },
                "failAfter": {
                  "type": "number",
                  "description": "This count is the number of failed polls in sequence before the policy fails."
                },
                "recoverAfter": {
                  "type": "number",
                  "description": "This count is the number of passed polls in sequence before the policy recovers."
                }
              },
              "required": [
                "type",
                "interval",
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
                  "$ref": "#/$defs/Quantity",
                  "description": "This duration is how long the signal fails before the policy fails, on the monotonic clock."
                },
                "recoverAfter": {
                  "$ref": "#/$defs/Quantity",
                  "description": "This duration is how long the signal passes before the policy recovers. Without it, the first pass recovers the policy."
                }
              },
              "required": [
                "type",
                "failAfter"
              ]
            }
          ],
          "description": "This timing is the policy of the liveness checks."
        },
        "startup": {
          "$ref": "#/$defs/Quantity",
          "description": "This duration is how long the service can take to start."
        },
        "couplings": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Coupling"
          },
          "description": "These are the declared edges between two policies."
        },
        "phases": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Phase"
          },
          "description": "These are the phases of the shutdown, in their sequence."
        },
        "cooperativeWindow": {
          "anyOf": [
            {
              "$ref": "#/$defs/Quantity"
            },
            {
              "$ref": "#/$defs/Unbounded"
            }
          ],
          "description": "This window is how long before the end of the drain the cooperative abort occurs, or no bound."
        },
        "cooperativeFloor": {
          "enum": [
            "half",
            "none"
          ],
          "description": "This floor is the earliest time of the cooperative abort."
        },
        "onRepeatSignal": {
          "enum": [
            "exit",
            "ignore"
          ],
          "description": "This policy tells what a signal does while the shutdown runs."
        },
        "triggers": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ProcessTrigger"
          },
          "description": "These triggers start the shutdown, in addition to the exit signals."
        },
        "messages": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/MessageTrigger"
          },
          "description": "These messages of the IPC channel start the shutdown, as `svc.trigger(\"ipc-message\", message)` declares each one."
        },
        "exitCodes": {
          "type": "object",
          "properties": {
            "SIGINT": {
              "type": "number"
            },
            "SIGTERM": {
              "type": "number"
            },
            "SIGQUIT": {
              "type": "number"
            },
            "stdin-close": {
              "type": "number"
            },
            "ipc-close": {
              "type": "number"
            },
            "ipc-message": {
              "type": "number"
            },
            "parent-exit": {
              "type": "number"
            }
          },
          "description": "These codes replace the exit code 0 by the trigger."
        }
      }
    },
    "ProgressMarks": {
      "type": "object",
      "properties": {
        "loops": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "These are the names of the loops: a check (its poller) or a worker of the service."
        },
        "stall": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the most time from one mark to the next before the check fails."
        }
      },
      "required": [
        "loops",
        "stall"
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
    "QuotaAllowed": {
      "type": "object",
      "properties": {
        "allowed": {
          "const": true
        },
        "state": {
          "$ref": "#/$defs/QuotaState"
        }
      },
      "required": [
        "allowed",
        "state"
      ]
    },
    "QuotaCapacityRefused": {
      "type": "object",
      "properties": {
        "allowed": {
          "const": false
        },
        "cause": {
          "const": "capacity"
        },
        "units": {
          "type": "number"
        },
        "capacity": {
          "type": "number"
        },
        "state": {
          "$ref": "#/$defs/QuotaState"
        }
      },
      "required": [
        "allowed",
        "cause",
        "units",
        "capacity",
        "state"
      ]
    },
    "QuotaEvent": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "type": {
              "const": "give-back"
            },
            "units": {
              "type": "number"
            },
            "at": {
              "type": "number"
            }
          },
          "required": [
            "type",
            "units",
            "at"
          ]
        },
        {
          "type": "object",
          "properties": {
            "type": {
              "const": "note"
            },
            "reading": {
              "$ref": "#/$defs/QuotaReading"
            }
          },
          "required": [
            "type",
            "reading"
          ]
        },
        {
          "type": "object",
          "properties": {
            "type": {
              "const": "read"
            }
          },
          "required": [
            "type"
          ]
        },
        {
          "type": "object",
          "properties": {
            "type": {
              "const": "take"
            },
            "units": {
              "type": "number"
            }
          },
          "required": [
            "type",
            "units"
          ]
        }
      ]
    },
    "QuotaReading": {
      "type": "object",
      "properties": {
        "remaining": {
          "type": "number",
          "description": "This count is the count of units that the provider gives before its next reset."
        },
        "resetAt": {
          "type": "number",
          "description": "This instant is the next reset of the provider. When `remaining` is 0 or absent, the gate refuses each take until this instant."
        }
      }
    },
    "QuotaRecord": {
      "type": "object",
      "properties": {
        "spent": {
          "type": "array",
          "items": {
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
          "description": "Each item is a time bucket: its start, and its count of units. The oldest bucket is first."
        },
        "blockedUntil": {
          "type": "number",
          "description": "The provider refused the key until this instant."
        },
        "readAt": {
          "type": "number",
          "description": "This instant is the last reading of the provider with a count. A give-back for a take at or before it changes nothing."
        }
      },
      "required": [
        "spent"
      ]
    },
    "QuotaRule": {
      "type": "object",
      "properties": {
        "limit": {
          "type": "number",
          "description": "This count is the count of units that the provider gives in one window."
        },
        "reserve": {
          "type": "number",
          "description": "The gate keeps this count of units unused."
        },
        "window": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "calendar"
                },
                "unit": {
                  "enum": [
                    "day",
                    "month"
                  ]
                },
                "zone": {
                  "type": "string"
                },
                "start": {
                  "type": "number"
                }
              },
              "required": [
                "kind",
                "unit",
                "zone",
                "start"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "rolling"
                },
                "span": {
                  "type": "number"
                },
                "buckets": {
                  "type": "number"
                }
              },
              "required": [
                "kind",
                "span",
                "buckets"
              ]
            }
          ],
          "description": "This window is the time in which the provider counts the units, with its times in milliseconds."
        },
        "maxBlock": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "const": "window"
            }
          ],
          "description": "This value is the longest block in milliseconds, or `window`. When it is absent, no block has a bound."
        }
      },
      "required": [
        "limit",
        "reserve",
        "window"
      ]
    },
    "QuotaSpec": {
      "type": "object",
      "properties": {
        "limit": {
          "$ref": "#/$defs/Quantity",
          "description": "This count is the count of units that the provider gives in one window."
        },
        "reserve": {
          "$ref": "#/$defs/Quantity",
          "description": "The gate keeps this count of units unused: from 0 to less than the limit."
        },
        "window": {
          "$ref": "#/$defs/QuotaWindow",
          "description": "This window is the time in which the provider counts the units."
        },
        "maxBlock": {
          "anyOf": [
            {
              "const": "window"
            },
            {
              "$ref": "#/$defs/Quantity"
            }
          ],
          "description": "This value is the longest block that a reading of the provider can set: a time above zero, or `window`. A reading at the instant `t` blocks the key until `t` plus the time at the latest. With `window`, the block ends at the latest when the bucket of `t` stops counting. Thus a reset of the provider in a wrong form does not stop a key for much longer than one window. The step also applies this bound to a block that the stored record keeps. When it is absent, no block has a bound."
        }
      },
      "required": [
        "limit",
        "reserve",
        "window"
      ]
    },
    "QuotaState": {
      "type": "object",
      "properties": {
        "at": {
          "type": "number",
          "description": "This instant is the instant of the step."
        },
        "used": {
          "type": "number",
          "description": "This count is the count of units in the window."
        },
        "left": {
          "type": "number",
          "description": "This count is the count of units that the gate gives: the limit, less the reserve and `used`. It is 0 while the provider refuses the key."
        },
        "resetAt": {
          "type": "number",
          "description": "The oldest units stop counting at this instant. With no unit in the window, it is absent."
        },
        "blockedUntil": {
          "type": "number",
          "description": "The provider refused the key until this instant."
        }
      },
      "required": [
        "at",
        "used",
        "left"
      ]
    },
    "QuotaStep": {
      "type": "object",
      "properties": {
        "record": {
          "$ref": "#/$defs/QuotaRecord",
          "description": "This record is what the store keeps for the key."
        },
        "state": {
          "$ref": "#/$defs/QuotaState",
          "description": "This state is the state of the key after the step."
        },
        "verdict": {
          "anyOf": [
            {
              "$ref": "#/$defs/QuotaAllowed"
            },
            {
              "$ref": "#/$defs/QuotaCapacityRefused"
            },
            {
              "$ref": "#/$defs/QuotaWaitRefused"
            }
          ],
          "description": "This verdict permits or refuses the take. Only a take has one."
        }
      },
      "required": [
        "record",
        "state"
      ]
    },
    "QuotaWaitRefused": {
      "type": "object",
      "properties": {
        "allowed": {
          "const": false
        },
        "cause": {
          "enum": [
            "limit",
            "provider"
          ]
        },
        "resetAt": {
          "type": "number"
        },
        "retryAfter": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the time from `state.at` to `resetAt`. It is always above zero."
        },
        "state": {
          "$ref": "#/$defs/QuotaState"
        }
      },
      "required": [
        "allowed",
        "cause",
        "resetAt",
        "retryAfter",
        "state"
      ]
    },
    "QuotaWindow": {
      "anyOf": [
        {
          "$ref": "#/$defs/CalendarWindow"
        },
        {
          "$ref": "#/$defs/RollingWindow"
        }
      ]
    },
    "Realization": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "duration": {
              "$ref": "#/$defs/Expr"
            },
            "lateness": {
              "anyOf": [
                {
                  "type": "object",
                  "properties": {
                    "const": {
                      "type": "number"
                    },
                    "unit": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "const",
                    "unit"
                  ]
                },
                {
                  "type": "object",
                  "properties": {
                    "expr": {
                      "type": "string"
                    },
                    "unit": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "expr",
                    "unit"
                  ]
                },
                {
                  "type": "object",
                  "properties": {
                    "knob": {
                      "type": "string"
                    },
                    "unit": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "knob",
                    "unit"
                  ]
                },
                {
                  "type": "object",
                  "properties": {
                    "model": {
                      "type": "string"
                    },
                    "knobs": {
                      "type": "array",
                      "items": {
                        "type": "string"
                      }
                    },
                    "unit": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "model",
                    "knobs",
                    "unit"
                  ]
                }
              ]
            },
            "early": {
              "anyOf": [
                {
                  "type": "object",
                  "properties": {
                    "const": {
                      "type": "number"
                    },
                    "unit": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "const",
                    "unit"
                  ]
                },
                {
                  "type": "object",
                  "properties": {
                    "expr": {
                      "type": "string"
                    },
                    "unit": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "expr",
                    "unit"
                  ]
                },
                {
                  "type": "object",
                  "properties": {
                    "knob": {
                      "type": "string"
                    },
                    "unit": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "knob",
                    "unit"
                  ]
                },
                {
                  "type": "object",
                  "properties": {
                    "model": {
                      "type": "string"
                    },
                    "knobs": {
                      "type": "array",
                      "items": {
                        "type": "string"
                      }
                    },
                    "unit": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "model",
                    "knobs",
                    "unit"
                  ]
                }
              ]
            },
            "note": {
              "type": "string"
            }
          },
          "required": [
            "duration"
          ]
        },
        {
          "type": "object",
          "properties": {
            "timer": {
              "type": "string"
            }
          },
          "required": [
            "timer"
          ]
        }
      ]
    },
    "RepeatSignal": {
      "enum": [
        "exit",
        "ignore"
      ]
    },
    "ReplayOptions": {
      "type": "object",
      "properties": {
        "machine": {
          "type": "string",
          "description": "Only the transitions of this machine replay. Without it, each transition of the trace replays."
        }
      }
    },
    "Replayable": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "This text identifies the document."
        },
        "states": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "object",
            "properties": {
              "initial": {
                "type": "boolean"
              },
              "final": {
                "type": "boolean"
              },
              "pseudo": {
                "type": "boolean"
              },
              "note": {
                "type": "string"
              }
            }
          },
          "description": "These are the states, each by its name."
        },
        "transitions": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/TransitionDef"
          },
          "description": "These are the transitions between the states."
        }
      },
      "required": [
        "id",
        "states",
        "transitions"
      ]
    },
    "RollingWindow": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "rolling"
        },
        "span": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the length of the window, for example `{ value: 24, unit: \"h\" }`."
        },
        "buckets": {
          "$ref": "#/$defs/Quantity",
          "description": "This count is the count of time buckets in the window: a whole count from 1 to 1000."
        }
      },
      "required": [
        "kind",
        "span",
        "buckets"
      ]
    },
    "RoutePattern": {
      "type": "object",
      "properties": {
        "pattern": {
          "type": "string"
        },
        "operations": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Operation"
          },
          "description": "These are the operations that a request of the pattern can be, by name."
        }
      },
      "required": [
        "pattern",
        "operations"
      ]
    },
    "Rule": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "rule": {
          "type": "string",
          "description": "This text is the rule in words."
        },
        "window": {
          "type": "string",
          "description": "This text is the window that a violation opens."
        },
        "expr": {
          "$ref": "#/$defs/Inequality"
        },
        "expr_more": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Inequality"
          }
        }
      },
      "required": [
        "id",
        "rule",
        "expr"
      ]
    },
    "Scenario": {
      "type": "object",
      "properties": {
        "platform": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/ScenarioValue"
          },
          "description": "These are the values of the platform: prestop_sleep@pod, termination_grace@pod, probe_period@pod, propagation_bound@cluster."
        },
        "probes": {
          "type": "object",
          "properties": {
            "readiness": {
              "$ref": "#/$defs/Quantity"
            },
            "liveness": {
              "$ref": "#/$defs/Quantity"
            }
          },
          "required": [
            "readiness",
            "liveness"
          ],
          "description": "These are the probe windows of the kubelet, period × failure threshold. They add to the windows of the declaration. A probe reads the cached verdict, thus detection is the latch, then the probe."
        },
        "dependencies": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/ScenarioValue"
            }
          },
          "description": "These are the values of each dependency, by its name: failover_time@dependency, server_idle_close@server."
        },
        "transports": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/ScenarioValue"
            }
          },
          "description": "These are the values of each transport, by its name and by the `symbol@hop` of the law. For a consumer or a worker, they are the values of its source: lease_duration@broker. For a server, they are the values of its clients: request_timeout@client."
        },
        "limiters": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/ScenarioValue"
            }
          },
          "description": "These are the values of the callers of each limiter, by its name and by the `symbol@hop` of the law: client_retry_window@caller, retry_delay@caller. A symbol without a hop binds at `caller`."
        }
      },
      "required": [
        "platform",
        "probes"
      ]
    },
    "ScenarioValue": {
      "anyOf": [
        {
          "$ref": "#/$defs/Quantity"
        },
        {
          "$ref": "#/$defs/Unbounded"
        },
        {
          "type": "object",
          "properties": {
            "epoch": {
              "type": "string"
            },
            "distribution": {
              "type": "object",
              "properties": {
                "p50": {
                  "$ref": "#/$defs/Quantity"
                },
                "p90": {
                  "$ref": "#/$defs/Quantity"
                },
                "p99": {
                  "$ref": "#/$defs/Quantity"
                },
                "p999": {
                  "$ref": "#/$defs/Quantity"
                },
                "max": {
                  "$ref": "#/$defs/Quantity"
                }
              }
            }
          },
          "required": [
            "epoch",
            "distribution"
          ]
        },
        {
          "type": "object",
          "properties": {
            "epoch": {
              "type": "string"
            },
            "value": {
              "$ref": "#/$defs/Extent"
            }
          },
          "required": [
            "epoch",
            "value"
          ]
        }
      ]
    },
    "ScopedChange": {
      "type": "object",
      "properties": {
        "scope": {
          "type": "string"
        },
        "rule": {
          "type": "string",
          "description": "This text identifies the rule."
        },
        "before": {
          "$ref": "#/$defs/Verdict",
          "description": "This verdict is the verdict at real time."
        },
        "after": {
          "$ref": "#/$defs/Verdict",
          "description": "This verdict is the verdict after the compression."
        }
      },
      "required": [
        "scope",
        "rule",
        "before",
        "after"
      ]
    },
    "ServiceDescription": {
      "type": "object",
      "properties": {
        "format": {
          "const": "mark1russell7.service/1",
          "description": "This text is the name and the version of the format."
        },
        "name": {
          "type": "string",
          "description": "This text is the name of the service."
        },
        "partial": {
          "type": "boolean",
          "description": "This flag tells if a part joined after the start. That part starts tripped, and the export is partial."
        },
        "transports": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Transport"
          },
          "description": "These are the transports that bring work to the service."
        },
        "dependencies": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Dependency"
          },
          "description": "These are the dependencies of the service."
        },
        "controllers": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Controller"
          },
          "description": "These are the controllers, each with its routes."
        },
        "checks": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Check"
          },
          "description": "These are the health checks."
        },
        "limiters": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Limiter"
          },
          "description": "These are the keyed limiters of the service, each with its key, its policy, its store and the bound on its keys. Without a declaration, the service has no limiters."
        },
        "policies": {
          "type": "object",
          "properties": {
            "readiness": {
              "$ref": "#/$defs/Timing"
            },
            "liveness": {
              "$ref": "#/$defs/Timing"
            },
            "startup": {
              "$ref": "#/$defs/Quantity",
              "description": "This duration is how long the service can take to start. The startup probe must agree with it."
            }
          },
          "required": [
            "readiness",
            "liveness",
            "startup"
          ],
          "description": "These are the policies of the probes: the readiness, the liveness and the startup."
        },
        "couplings": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Coupling"
          },
          "description": "These are the declared edges between two policies."
        },
        "shutdown": {
          "type": "object",
          "properties": {
            "phases": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Phase"
              }
            },
            "cooperativeWindow": {
              "$ref": "#/$defs/Extent",
              "description": "This window is how long before the end of the drain the cooperative abort occurs, or no bound."
            },
            "cooperativeFloor": {
              "enum": [
                "half",
                "none"
              ],
              "description": "This floor is the earliest time of the cooperative abort. Without a declaration, the floor is `half`."
            },
            "onRepeatSignal": {
              "$ref": "#/$defs/RepeatSignal",
              "description": "This policy tells what a signal does while the shutdown runs. Each declaration gives it, because the runtime has no defaults."
            },
            "triggers": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/ProcessTrigger"
              },
              "description": "These triggers start the shutdown, in addition to the exit signals. Each one is opt-in."
            },
            "messages": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/MessageTrigger"
              },
              "description": "These messages of the IPC channel start the shutdown. The trigger `ipc-message` needs one at the least."
            },
            "exitCodes": {
              "type": "object",
              "properties": {
                "SIGINT": {
                  "type": "number"
                },
                "SIGTERM": {
                  "type": "number"
                },
                "SIGQUIT": {
                  "type": "number"
                },
                "stdin-close": {
                  "type": "number"
                },
                "ipc-close": {
                  "type": "number"
                },
                "ipc-message": {
                  "type": "number"
                },
                "parent-exit": {
                  "type": "number"
                }
              },
              "description": "These codes replace the exit code 0 by the trigger. Without a code, a clean shutdown exits 0."
            }
          },
          "required": [
            "phases",
            "cooperativeWindow",
            "onRepeatSignal"
          ],
          "description": "This record is the shutdown: its phases, its bounds and its triggers."
        }
      },
      "required": [
        "format",
        "name",
        "partial",
        "transports",
        "dependencies",
        "controllers",
        "checks",
        "policies",
        "couplings",
        "shutdown"
      ]
    },
    "ServiceGraph": {
      "type": "object",
      "properties": {
        "format": {
          "const": "mark1russell7.service/2",
          "description": "This text is the name and the version of the format."
        },
        "name": {
          "type": "string",
          "description": "This text is the name of the service."
        },
        "partial": {
          "type": "boolean",
          "description": "This flag tells if a part joined after the start, as in a service description."
        },
        "nodes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ServiceNode"
          },
          "description": "These are the parts of the service, each with its type and its dependencies."
        },
        "policies": {
          "type": "object",
          "properties": {
            "readiness": {
              "$ref": "#/$defs/Timing"
            },
            "liveness": {
              "$ref": "#/$defs/Timing"
            },
            "startup": {
              "$ref": "#/$defs/Quantity",
              "description": "This duration is how long the service can take to start. The startup probe must agree with it."
            }
          },
          "required": [
            "readiness",
            "liveness",
            "startup"
          ],
          "description": "These are the policies of the probes: the readiness, the liveness and the startup."
        },
        "couplings": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Coupling"
          },
          "description": "These are the declared edges between two policies."
        },
        "shutdown": {
          "type": "object",
          "properties": {
            "phases": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Phase"
              }
            },
            "cooperativeWindow": {
              "$ref": "#/$defs/Extent",
              "description": "This window is how long before the end of the drain the cooperative abort occurs, or no bound."
            },
            "cooperativeFloor": {
              "enum": [
                "half",
                "none"
              ],
              "description": "This floor is the earliest time of the cooperative abort. Without a declaration, the floor is `half`."
            },
            "onRepeatSignal": {
              "$ref": "#/$defs/RepeatSignal",
              "description": "This policy tells what a signal does while the shutdown runs. Each declaration gives it, because the runtime has no defaults."
            },
            "triggers": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/ProcessTrigger"
              },
              "description": "These triggers start the shutdown, in addition to the exit signals. Each one is opt-in."
            },
            "messages": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/MessageTrigger"
              },
              "description": "These messages of the IPC channel start the shutdown. The trigger `ipc-message` needs one at the least."
            },
            "exitCodes": {
              "type": "object",
              "properties": {
                "SIGINT": {
                  "type": "number"
                },
                "SIGTERM": {
                  "type": "number"
                },
                "SIGQUIT": {
                  "type": "number"
                },
                "stdin-close": {
                  "type": "number"
                },
                "ipc-close": {
                  "type": "number"
                },
                "ipc-message": {
                  "type": "number"
                },
                "parent-exit": {
                  "type": "number"
                }
              },
              "description": "These codes replace the exit code 0 by the trigger. Without a code, a clean shutdown exits 0."
            }
          },
          "required": [
            "phases",
            "cooperativeWindow",
            "onRepeatSignal"
          ],
          "description": "This record is the shutdown: its phases, its bounds and its triggers."
        }
      },
      "required": [
        "format",
        "name",
        "partial",
        "nodes",
        "policies",
        "couplings",
        "shutdown"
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
    },
    "Side": {
      "type": "object",
      "properties": {
        "terms": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Term"
          }
        },
        "const": {
          "type": "number"
        }
      },
      "required": [
        "terms"
      ]
    },
    "SlidingWindow": {
      "type": "object",
      "properties": {
        "type": {
          "const": "sliding-window"
        },
        "limit": {
          "$ref": "#/$defs/Quantity",
          "description": "This count is the most takes of one key in one window."
        },
        "window": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the length of the window."
        }
      },
      "required": [
        "type",
        "limit",
        "window"
      ]
    },
    "Span": {
      "type": "object",
      "properties": {
        "min": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the earliest time."
        },
        "max": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the latest time."
        }
      },
      "required": [
        "min",
        "max"
      ]
    },
    "Step": {
      "enum": [
        "checkout",
        "dial",
        "latency",
        "local-state",
        "progress",
        "round-trip",
        "topology"
      ]
    },
    "StopWay": {
      "enum": [
        "crash",
        "deletion",
        "liveness-restart",
        "oom"
      ]
    },
    "StoreFailure": {
      "enum": [
        "closed",
        "open"
      ]
    },
    "TakeStep": {
      "type": "object",
      "properties": {
        "decision": {
          "$ref": "#/$defs/Decision",
          "description": "This decision permits or refuses the take."
        },
        "state": {
          "$ref": "#/$defs/KeyState",
          "description": "This state is the state of the key after the take."
        }
      },
      "required": [
        "decision",
        "state"
      ]
    },
    "Term": {
      "type": "object",
      "properties": {
        "knob": {
          "type": "string"
        },
        "coef": {
          "type": "number"
        },
        "at": {
          "type": "string"
        }
      },
      "required": [
        "knob",
        "coef"
      ]
    },
    "Timer": {
      "type": "object",
      "properties": {
        "duration": {
          "$ref": "#/$defs/Expr"
        },
        "lateness": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "const": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                }
              },
              "required": [
                "const",
                "unit"
              ]
            },
            {
              "type": "object",
              "properties": {
                "expr": {
                  "type": "string"
                },
                "unit": {
                  "type": "string"
                }
              },
              "required": [
                "expr",
                "unit"
              ]
            },
            {
              "type": "object",
              "properties": {
                "knob": {
                  "type": "string"
                },
                "unit": {
                  "type": "string"
                }
              },
              "required": [
                "knob",
                "unit"
              ]
            },
            {
              "type": "object",
              "properties": {
                "model": {
                  "type": "string"
                },
                "knobs": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                },
                "unit": {
                  "type": "string"
                }
              },
              "required": [
                "model",
                "knobs",
                "unit"
              ]
            }
          ]
        },
        "early": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "const": {
                  "type": "number"
                },
                "unit": {
                  "type": "string"
                }
              },
              "required": [
                "const",
                "unit"
              ]
            },
            {
              "type": "object",
              "properties": {
                "expr": {
                  "type": "string"
                },
                "unit": {
                  "type": "string"
                }
              },
              "required": [
                "expr",
                "unit"
              ]
            },
            {
              "type": "object",
              "properties": {
                "knob": {
                  "type": "string"
                },
                "unit": {
                  "type": "string"
                }
              },
              "required": [
                "knob",
                "unit"
              ]
            },
            {
              "type": "object",
              "properties": {
                "model": {
                  "type": "string"
                },
                "knobs": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                },
                "unit": {
                  "type": "string"
                }
              },
              "required": [
                "model",
                "knobs",
                "unit"
              ]
            }
          ]
        },
        "arms": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "cancels": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "fires": {
          "type": "string"
        },
        "backoff": {
          "type": "object",
          "properties": {
            "resets": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "resets"
          ],
          "description": "A backoff timer starts again after it fires, and no wait is shorter than the wait before it. Examples are the retransmission timer of the kernel, its SYN timer and the reconnect of a driver. Its duration, lateness and early bound are those of one wait. They can read `fired`: the number of times that it fired after the last of its `resets`."
        },
        "note": {
          "type": "string"
        }
      },
      "required": [
        "duration",
        "arms",
        "fires"
      ]
    },
    "Timing": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "type": {
              "const": "debounce"
            },
            "interval": {
              "$ref": "#/$defs/Quantity",
              "description": "This interval is the time between two polls of the signal."
            },
            "failAfter": {
              "type": "number",
              "description": "This count is the number of failed polls in sequence before the policy fails."
            },
            "recoverAfter": {
              "type": "number",
              "description": "This count is the number of passed polls in sequence before the policy recovers."
            }
          },
          "required": [
            "type",
            "interval",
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
              "$ref": "#/$defs/Quantity",
              "description": "This duration is how long the signal fails before the policy fails, on the monotonic clock."
            },
            "recoverAfter": {
              "$ref": "#/$defs/Quantity",
              "description": "This duration is how long the signal passes before the policy recovers. Without it, the first pass recovers the policy."
            }
          },
          "required": [
            "type",
            "failAfter"
          ]
        }
      ]
    },
    "TokenBucket": {
      "type": "object",
      "properties": {
        "type": {
          "const": "token-bucket"
        },
        "rate": {
          "$ref": "#/$defs/Quantity",
          "description": "This rate is how fast the bucket refills: a count for each unit of time, for example `{ value: 10, unit: \"count/s\" }`."
        },
        "burst": {
          "$ref": "#/$defs/Quantity",
          "description": "This count is the size of the bucket: the most takes in a sequence after an idle time."
        }
      },
      "required": [
        "type",
        "rate",
        "burst"
      ]
    },
    "Transition": {
      "type": "object",
      "properties": {
        "machine": {
          "type": "string",
          "description": "This name identifies the machine that reported. Each program names its own machines."
        },
        "instance": {
          "type": "string",
          "description": "This name identifies one machine among others of its kind: a connection, a check."
        },
        "from": {
          "type": "string"
        },
        "on": {
          "type": "string"
        },
        "to": {
          "type": "string"
        },
        "at": {
          "type": "number",
          "description": "This time is when the transition occurred, in milliseconds. The replay does not read it."
        }
      },
      "required": [
        "instance",
        "from",
        "on",
        "to"
      ]
    },
    "TransitionDef": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "from": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ]
        },
        "to": {
          "type": "string"
        },
        "on": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ]
        },
        "guard": {
          "type": "string"
        },
        "timer": {
          "type": "string"
        },
        "emits": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "errno": {
          "type": "string"
        },
        "note": {
          "type": "string"
        },
        "source": {
          "type": "string"
        }
      },
      "required": [
        "id",
        "from",
        "to",
        "on"
      ]
    },
    "Transport": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "kind": {
          "enum": [
            "consumer",
            "server",
            "worker"
          ]
        },
        "knobs": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Extent"
          },
          "description": "These are its knobs, with the names of the law where the law has them: the `server_idle_close` of a server."
        }
      },
      "required": [
        "name",
        "kind",
        "knobs"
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
    },
    "V1NodeType": {
      "enum": [
        "check",
        "consumer",
        "controller",
        "dependency",
        "limiter",
        "server",
        "worker"
      ]
    },
    "Vantage": {
      "enum": [
        "canary",
        "driver",
        "injector",
        "kernel",
        "middlebox",
        "proxy",
        "self",
        "server",
        "wire"
      ]
    },
    "Verdict": {
      "enum": [
        "depends",
        "holds",
        "unbounded",
        "violated"
      ]
    },
    "WaitCause": {
      "enum": [
        "cap",
        "limit",
        "store"
      ]
    },
    "WaitRefused": {
      "type": "object",
      "properties": {
        "allowed": {
          "const": false
        },
        "cause": {
          "$ref": "#/$defs/WaitCause"
        },
        "retryAfter": {
          "$ref": "#/$defs/Quantity"
        },
        "failure": {
          "type": "string",
          "description": "This text is the failure of a shared store, for the cause `store`."
        }
      },
      "required": [
        "allowed",
        "cause",
        "retryAfter"
      ]
    }
  },
  "procedures": [
    {
      "name": "asDebounce",
      "path": [
        "service",
        "asDebounce"
      ],
      "description": "This function gives the debounce that approximates a window on a poll: the polls that fit, rounded up.",
      "params": [
        "timing",
        "poll"
      ],
      "input": {
        "type": "object",
        "properties": {
          "timing": {
            "$ref": "#/$defs/Timing"
          },
          "poll": {
            "$ref": "#/$defs/Poll"
          }
        },
        "required": [
          "timing",
          "poll"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Timing"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "asWindow",
      "path": [
        "service",
        "asWindow"
      ],
      "description": "This function gives the window that a debounce approximates: N polls of an interval fail after N intervals.",
      "params": [
        "timing"
      ],
      "input": {
        "type": "object",
        "properties": {
          "timing": {
            "$ref": "#/$defs/Timing"
          }
        },
        "required": [
          "timing"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Timing"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "atLeast",
      "path": [
        "service",
        "atLeast"
      ],
      "description": "This function tells if `level` is at `least` or more severe.",
      "params": [
        "level",
        "least"
      ],
      "input": {
        "type": "object",
        "properties": {
          "level": {
            "enum": [
              "debug",
              "error",
              "info",
              "warn"
            ]
          },
          "least": {
            "enum": [
              "debug",
              "error",
              "info",
              "warn"
            ]
          }
        },
        "required": [
          "level",
          "least"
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
      "name": "backoffBand",
      "path": [
        "service",
        "backoffBand"
      ],
      "description": "This function gives the band of the delay before a try: the least and the most delay that the jitter can give. Without a try, the band covers each try. The ordering law reads the most delay of a policy from it.",
      "params": [
        "policy",
        "attempt"
      ],
      "input": {
        "type": "object",
        "properties": {
          "policy": {
            "$ref": "#/$defs/Backoff"
          },
          "attempt": {
            "type": "number"
          }
        },
        "required": [
          "policy"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/DelayBand"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "backoffDelay",
      "path": [
        "service",
        "backoffDelay"
      ],
      "description": "This function gives the delay before a try, in milliseconds. The first try is 1. The delay is the backoff of the try with its jitter, and not below zero. The `random` function gives numbers from 0 up to 1.",
      "params": [
        "policy",
        "attempt",
        "random"
      ],
      "input": {
        "type": "object",
        "properties": {
          "policy": {
            "$ref": "#/$defs/Backoff"
          },
          "attempt": {
            "type": "number"
          },
          "random": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function () => number.",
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
              "params": [],
              "inputs": [],
              "output": {
                "type": "number"
              }
            }
          }
        },
        "required": [
          "policy",
          "attempt"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "number"
      },
      "effects": {
        "reads": [
          "random"
        ],
        "writes": []
      }
    },
    {
      "name": "backoffProblems",
      "path": [
        "service",
        "backoffProblems"
      ],
      "description": "This function gives the problems of a policy: each value that the delays cannot use.",
      "params": [
        "policy"
      ],
      "input": {
        "type": "object",
        "properties": {
          "policy": {
            "$ref": "#/$defs/Backoff"
          }
        },
        "required": [
          "policy"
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
      "name": "capKnob",
      "path": [
        "service",
        "capKnob"
      ],
      "description": "This function gives the name of a knob for the cap of a phase: `drain` gives `drain_cap`.",
      "params": [
        "phase"
      ],
      "input": {
        "type": "object",
        "properties": {
          "phase": {
            "type": "string"
          }
        },
        "required": [
          "phase"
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
      "name": "capacityOf",
      "path": [
        "service",
        "capacityOf"
      ],
      "description": "This function gives the capacity of a rule: the most units of one take. That is the `burst` of a bucket, the `limit` of a window, or the `limit` of an in-flight bound.",
      "params": [
        "rule"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rule": {
            "$ref": "#/$defs/LimitRule"
          }
        },
        "required": [
          "rule"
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
      "name": "compress",
      "path": [
        "service",
        "compress"
      ],
      "description": "This function scales each timer of a binding by k, by its mark (E10). An absent timer (\"inf\" or \"off\") stays absent. A chain scales each value. The margins of the binding and the constants of the rules do not scale: they are tolerances, not timers. A symbol with no mark keeps its value.",
      "params": [
        "bind",
        "k",
        "marks"
      ],
      "input": {
        "type": "object",
        "properties": {
          "bind": {
            "$ref": "#/$defs/Binding"
          },
          "k": {
            "type": "number"
          },
          "marks": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "anyOf": [
                {
                  "type": "object",
                  "properties": {
                    "kind": {
                      "const": "fixed"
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
                      "const": "floored"
                    },
                    "floor": {
                      "type": "number"
                    },
                    "by": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "kind",
                    "floor",
                    "by"
                  ]
                },
                {
                  "type": "object",
                  "properties": {
                    "kind": {
                      "const": "scalable"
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
                      "const": "stepped"
                    },
                    "step": {
                      "type": "number"
                    }
                  },
                  "required": [
                    "kind",
                    "step"
                  ]
                }
              ]
            }
          }
        },
        "required": [
          "bind",
          "k",
          "marks"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Compressed"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "compression",
      "path": [
        "service",
        "compression"
      ],
      "description": "This function tells which rules a compression by k changes. A compression keeps each ordering when no verdict changes. A change in either direction counts: a violation that the compression hides is as wrong as one that it makes. The unmarked symbols are the symbols that the rules read.",
      "params": [
        "rules",
        "bind",
        "k",
        "marks"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rules": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Rule"
            }
          },
          "bind": {
            "$ref": "#/$defs/Binding"
          },
          "k": {
            "type": "number"
          },
          "marks": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "anyOf": [
                {
                  "type": "object",
                  "properties": {
                    "kind": {
                      "const": "fixed"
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
                      "const": "floored"
                    },
                    "floor": {
                      "type": "number"
                    },
                    "by": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "kind",
                    "floor",
                    "by"
                  ]
                },
                {
                  "type": "object",
                  "properties": {
                    "kind": {
                      "const": "scalable"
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
                      "const": "stepped"
                    },
                    "step": {
                      "type": "number"
                    }
                  },
                  "required": [
                    "kind",
                    "step"
                  ]
                }
              ]
            }
          }
        },
        "required": [
          "rules",
          "bind",
          "k",
          "marks"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Compression"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "compressionOf",
      "path": [
        "service",
        "compressionOf"
      ],
      "description": "This function tells which findings of `lint` a compression by k changes (E10). It scales the bindings of each scope by the marks. Thus a harness that runs the service k times faster learns the orderings that its run breaks. The unmarked symbols are the symbols of the rules with no mark. It reads the rules that `lint` applies with their bindings: the service rules and `BOUND_RULES`.",
      "params": [
        "svc",
        "scenario",
        "rules",
        "k",
        "marks"
      ],
      "input": {
        "type": "object",
        "properties": {
          "svc": {
            "$ref": "#/$defs/ServiceDescription"
          },
          "scenario": {
            "$ref": "#/$defs/Scenario"
          },
          "rules": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Rule"
            }
          },
          "k": {
            "type": "number"
          },
          "marks": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "anyOf": [
                {
                  "type": "object",
                  "properties": {
                    "kind": {
                      "const": "fixed"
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
                      "const": "floored"
                    },
                    "floor": {
                      "type": "number"
                    },
                    "by": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "kind",
                    "floor",
                    "by"
                  ]
                },
                {
                  "type": "object",
                  "properties": {
                    "kind": {
                      "const": "scalable"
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
                      "const": "stepped"
                    },
                    "step": {
                      "type": "number"
                    }
                  },
                  "required": [
                    "kind",
                    "step"
                  ]
                }
              ]
            }
          }
        },
        "required": [
          "svc",
          "scenario",
          "rules",
          "k",
          "marks"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "changed": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ScopedChange"
            },
            "description": "These are the rules whose verdict the compression changes, each with its scope."
          },
          "unmarked": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "These are the symbols of the rules that have no mark. The compression proves nothing about them."
          }
        },
        "required": [
          "changed",
          "unmarked"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "cooperativeAbortAt",
      "path": [
        "service",
        "cooperativeAbortAt"
      ],
      "description": "This function gives the time of the cooperative abort, in milliseconds after the drain starts. It is the cap less the cooperative window. With the floor `half`, it is not less than half the cap, and a window without a bound gives half the cap. With the floor `none`, it is not less than 0.",
      "params": [
        "cap",
        "window",
        "floor"
      ],
      "input": {
        "type": "object",
        "properties": {
          "cap": {
            "type": "number"
          },
          "window": {
            "$ref": "#/$defs/Extent"
          },
          "floor": {
            "enum": [
              "half",
              "none"
            ]
          }
        },
        "required": [
          "cap",
          "window"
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
      "name": "decide",
      "path": [
        "service",
        "decide"
      ],
      "description": "This function decides one take of `units` units (1 when absent) of a key at the time `now`, in milliseconds, from the state of the key (`undefined` for a new key). It is the one decision of each store in this process. A store in another process does the same arithmetic in its own atomic step. - A take over the capacity of the rule (`capacityOf`) is refused with the cause `capacity`, and the state does not change. - A token bucket (GCRA): the store lets the take in when, with the take, the bucket is full again in at most `burst` intervals. A refusal waits until `units` tokens are back. - A sliding window: the store lets the take in when at most `limit - units` takes are in the window. A refusal waits until enough of the oldest takes leave the window. - An in-flight bound: the store lets the take in when at most `limit - units` units are held. A permitted take gives its lease. A refusal waits for the declared `retryAfter`, or less when enough leases end first. A release can let the take in earlier. - A take of `units` units is the same as `units` takes of 1 at one time, when all of them are let in.",
      "params": [
        "rule",
        "state",
        "now",
        "units"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rule": {
            "$ref": "#/$defs/LimitRule"
          },
          "state": {
            "anyOf": [
              {
                "type": "object",
                "properties": {
                  "type": {
                    "const": "in-flight"
                  },
                  "starts": {
                    "type": "array",
                    "items": {
                      "type": "number"
                    }
                  }
                },
                "required": [
                  "type",
                  "starts"
                ]
              },
              {
                "type": "object",
                "properties": {
                  "type": {
                    "const": "sliding-window"
                  },
                  "stamps": {
                    "type": "array",
                    "items": {
                      "type": "number"
                    }
                  }
                },
                "required": [
                  "type",
                  "stamps"
                ]
              },
              {
                "type": "object",
                "properties": {
                  "type": {
                    "const": "token-bucket"
                  },
                  "full": {
                    "type": "number"
                  }
                },
                "required": [
                  "type",
                  "full"
                ]
              }
            ]
          },
          "now": {
            "type": "number"
          },
          "units": {
            "type": "number"
          }
        },
        "required": [
          "rule",
          "state",
          "now"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/TakeStep"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "descriptionOf",
      "path": [
        "service",
        "descriptionOf"
      ],
      "description": "This function converts a graph back to a service description. The format v1 has fewer forms than a graph. Thus the function refuses a graph with a part that v1 has no place for, and the error names each part. It does not drop a part in silence. An empty list of limiters comes back as no list, which has the same meaning.",
      "params": [
        "graph"
      ],
      "input": {
        "type": "object",
        "properties": {
          "graph": {
            "$ref": "#/$defs/ServiceGraph"
          }
        },
        "required": [
          "graph"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ServiceDescription"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "detectionTime",
      "path": [
        "service",
        "detectionTime"
      ],
      "description": "This function gives the most time that a heartbeat takes to find a silent peer, in milliseconds. The first ping without an answer starts one interval after the silence at the latest. The last of `misses` pings then fails at its timeout: `misses` intervals plus a timeout. An interval that is not finite gives infinity.",
      "params": [
        "interval",
        "timeout",
        "misses"
      ],
      "input": {
        "type": "object",
        "properties": {
          "interval": {
            "type": "number"
          },
          "timeout": {
            "type": "number"
          },
          "misses": {
            "type": "number"
          }
        },
        "required": [
          "interval",
          "timeout",
          "misses"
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
      "name": "doublingBackoff",
      "path": [
        "service",
        "doublingBackoff"
      ],
      "description": "This function gives a backoff that doubles from `base` up to `cap`, with a jitter that adds up to the base, in milliseconds. It is the retry of a worker loop and of a stream, as in the Redis client.",
      "params": [
        "base",
        "cap"
      ],
      "input": {
        "type": "object",
        "properties": {
          "base": {
            "type": "number"
          },
          "cap": {
            "type": "number"
          }
        },
        "required": [
          "base",
          "cap"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Backoff"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "drainMachine",
      "path": [
        "service",
        "drainMachine"
      ],
      "description": "This function gives the drain of a declaration as a machine. It has one state for each declared phase, in its sequence, and each state has a timer at its cap. The drain also has the cooperative abort: the cap of the drain less the cooperative window. With the floor `half`, it is half that cap at the least. With the floor `none`, it is 0 at the least.",
      "params": [
        "description"
      ],
      "input": {
        "type": "object",
        "properties": {
          "description": {
            "$ref": "#/$defs/ServiceDescription"
          }
        },
        "required": [
          "description"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Machine"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "edgesOf",
      "path": [
        "service",
        "edgesOf"
      ],
      "description": "This function gives the edges of a node, in their sequence. A list and a map give the same form.",
      "params": [
        "node"
      ],
      "input": {
        "type": "object",
        "properties": {
          "node": {
            "$ref": "#/$defs/ServiceNode"
          }
        },
        "required": [
          "node"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/NodeEdge"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "evaluate",
      "path": [
        "service",
        "evaluate"
      ],
      "description": "This function evaluates each inequality on one binding. \"<\" holds when lhs + margin < rhs, and \">\" holds when lhs > rhs + margin. Only the inequalities with all their symbols bound apply. The others are null. Absent timers can leave no order: the same infinity on each side, or both signs of infinity on one side. Then the inequality holds only because a timer is absent.",
      "params": [
        "rule",
        "bind"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rule": {
            "$ref": "#/$defs/Rule"
          },
          "bind": {
            "$ref": "#/$defs/Binding"
          }
        },
        "required": [
          "rule",
          "bind"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Evaluated"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "failSpan",
      "path": [
        "service",
        "failSpan"
      ],
      "description": "This function gives the time that a policy takes to fail after its signal becomes bad. A debounce of N polls takes approximately N intervals, with the jitter. A window takes its duration, plus one interval at most for the poll that starts its sequence. A step that fails by a timeout adds the timeout of the poll. At 3 polls of 5 s ± 20 %, the latch fails in 8–18 s on an error, and in 12–22 s on a 4 s timeout. A step that hangs adds the timeout only where its first failure ends the sequence: a window, or a debounce of one poll.",
      "params": [
        "timing",
        "given",
        "by"
      ],
      "input": {
        "type": "object",
        "properties": {
          "timing": {
            "$ref": "#/$defs/Timing"
          },
          "given": {
            "anyOf": [
              {
                "$ref": "#/$defs/Poll"
              },
              {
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
                "additionalProperties": false
              }
            ],
            "description": "The procedure does not take Schedule.calendar: it is not JSON."
          },
          "by": {
            "enum": [
              "error",
              "hang",
              "timeout"
            ]
          }
        },
        "required": [
          "timing",
          "given"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Span"
      },
      "omitted": [
        "given.calendar"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "freeAt",
      "path": [
        "service",
        "freeAt"
      ],
      "description": "This function gives the time at which a key state is equal to the state of a new key, in milliseconds.",
      "params": [
        "rule",
        "state"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rule": {
            "$ref": "#/$defs/LimitRule"
          },
          "state": {
            "$ref": "#/$defs/KeyState"
          }
        },
        "required": [
          "rule",
          "state"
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
      "name": "graphOf",
      "path": [
        "service",
        "graphOf"
      ],
      "description": "This function converts a service description to a graph, with no loss. `descriptionOf` converts it back. It adds no edge that the description does not have: - A controller has a `hard` edge to each dependency that it uses, in a list. - A check has a `soft` edge to the dependency that it examines, in the slot `examines`. - A limiter with a shared store has a `soft` edge to that dependency, in the slot `store`.",
      "params": [
        "description"
      ],
      "input": {
        "type": "object",
        "properties": {
          "description": {
            "$ref": "#/$defs/ServiceDescription"
          }
        },
        "required": [
          "description"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ServiceGraph"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "heartbeatDetection",
      "path": [
        "service",
        "heartbeatDetection"
      ],
      "description": "This function gives the most time that a heartbeat takes to find a silent peer, as an amount for the ordering law (`detectionTime`). An interval of \"infinite\" is a heartbeat that is off.",
      "params": [
        "interval",
        "timeout",
        "misses"
      ],
      "input": {
        "type": "object",
        "properties": {
          "interval": {
            "$ref": "#/$defs/Extent"
          },
          "timeout": {
            "$ref": "#/$defs/Quantity"
          },
          "misses": {
            "type": "number"
          }
        },
        "required": [
          "interval",
          "timeout",
          "misses"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Extent"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "idleSpan",
      "path": [
        "service",
        "idleSpan"
      ],
      "description": "This function gives the span after which an idle key is equal to a new key. That span is `burst / rate` for a token bucket, one window for a sliding window, and one lease for an in-flight bound. A store can remove the key after it, and no decision changes. It is also the longest `retryAfter` of a new key that the store refuses at its cap.",
      "params": [
        "policy"
      ],
      "input": {
        "type": "object",
        "properties": {
          "policy": {
            "$ref": "#/$defs/LimitPolicy"
          }
        },
        "required": [
          "policy"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Quantity"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "inequalities",
      "path": [
        "service",
        "inequalities"
      ],
      "description": "This function gives the inequalities of a rule: its expr, then the others.",
      "params": [
        "rule"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rule": {
            "$ref": "#/$defs/Rule"
          }
        },
        "required": [
          "rule"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Inequality"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "isExitCode",
      "path": [
        "service",
        "isExitCode"
      ],
      "description": "This function tells if a number is an exit code of a process: a whole number from 0 to 255.",
      "params": [
        "code"
      ],
      "input": {
        "type": "object",
        "properties": {
          "code": {
            "type": "number"
          }
        },
        "required": [
          "code"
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
      "name": "isExitSignal",
      "path": [
        "service",
        "isExitSignal"
      ],
      "description": "This function tells if a trigger is an exit signal. A repeat signal obeys `onRepeatSignal`.",
      "params": [
        "trigger"
      ],
      "input": {
        "type": "object",
        "properties": {
          "trigger": {
            "type": "string"
          }
        },
        "required": [
          "trigger"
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
      "name": "isMessageShape",
      "path": [
        "service",
        "isMessageShape"
      ],
      "description": "This function tells if a value is a message shape: a value of JSON, with no function and no undefined.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {}
        },
        "required": [
          "value"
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
      "name": "kubernetes",
      "path": [
        "service",
        "kubernetes"
      ],
      "description": "This function gives the profile of a pod in Kubernetes. The budget is the grace less the preStop sleep: the time from SIGTERM to SIGKILL. Each stage gets a part of the budget, rounded down to the millisecond. - The parts in thirtieths are 2, 5, 15, 2, 1, 2, 1 and 1, in the sequence of the stages. Thus 1 thirtieth of the budget stays as a margin before SIGKILL. The last stage flushes the output and ends the trace context. - The cooperative window is 5 thirtieths of the budget. - The kubelet sends SIGTERM one time, thus a repeat signal has no effect.",
      "params": [
        "pod"
      ],
      "input": {
        "type": "object",
        "properties": {
          "pod": {
            "$ref": "#/$defs/PodTiming"
          }
        },
        "required": [
          "pod"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Profile"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "limitRule",
      "path": [
        "service",
        "limitRule"
      ],
      "description": "This function gives the rule of a policy in numbers. The interval of a bucket is exact as a rational, and it becomes one number only at the end. Thus 10 for each minute gives 6000 ms.",
      "params": [
        "policy"
      ],
      "input": {
        "type": "object",
        "properties": {
          "policy": {
            "$ref": "#/$defs/LimitPolicy"
          }
        },
        "required": [
          "policy"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LimitRule"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "limiterMachine",
      "path": [
        "service",
        "limiterMachine"
      ],
      "description": "This function gives the machine document of the policy of a limiter.",
      "params": [
        "policy"
      ],
      "input": {
        "type": "object",
        "properties": {
          "policy": {
            "$ref": "#/$defs/LimitPolicy"
          }
        },
        "required": [
          "policy"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Machine"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "limiterProblems",
      "path": [
        "service",
        "limiterProblems"
      ],
      "description": "This function gives the problems of a limiter spec. `describe()` and `keyedLimiter` refuse a spec with a problem. A part that is absent is a problem, because the limiter has no defaults.",
      "params": [
        "name",
        "spec"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "spec": {
            "type": "object",
            "properties": {
              "key": {
                "type": "string",
                "description": "This text tells what the key of each take is, for example `tenant` or `principal`. The caller gives each key."
              },
              "policy": {
                "anyOf": [
                  {
                    "$ref": "#/$defs/InFlightBound"
                  },
                  {
                    "$ref": "#/$defs/SlidingWindow"
                  },
                  {
                    "$ref": "#/$defs/TokenBucket"
                  }
                ]
              },
              "store": {
                "anyOf": [
                  {
                    "type": "object",
                    "properties": {
                      "kind": {
                        "const": "local"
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
                        "const": "shared"
                      },
                      "dependency": {
                        "type": "string"
                      },
                      "onStoreFailure": {
                        "$ref": "#/$defs/StoreFailure"
                      }
                    },
                    "required": [
                      "kind",
                      "dependency",
                      "onStoreFailure"
                    ]
                  }
                ]
              },
              "evict": {
                "$ref": "#/$defs/LimiterEviction"
              }
            }
          }
        },
        "required": [
          "name",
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
      "name": "limiterStateOf",
      "path": [
        "service",
        "limiterStateOf"
      ],
      "description": "This function gives the state of a key of a store as its machine document names it, at the time `now` in milliseconds. `state` is what the store keeps for the key, or `undefined` when it keeps nothing. A key equal to a new key is `new`, and a key whose next take `decide` refuses is `limited`.",
      "params": [
        "rule",
        "state",
        "now"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rule": {
            "$ref": "#/$defs/LimitRule"
          },
          "state": {
            "anyOf": [
              {
                "type": "object",
                "properties": {
                  "type": {
                    "const": "in-flight"
                  },
                  "starts": {
                    "type": "array",
                    "items": {
                      "type": "number"
                    }
                  }
                },
                "required": [
                  "type",
                  "starts"
                ]
              },
              {
                "type": "object",
                "properties": {
                  "type": {
                    "const": "sliding-window"
                  },
                  "stamps": {
                    "type": "array",
                    "items": {
                      "type": "number"
                    }
                  }
                },
                "required": [
                  "type",
                  "stamps"
                ]
              },
              {
                "type": "object",
                "properties": {
                  "type": {
                    "const": "token-bucket"
                  },
                  "full": {
                    "type": "number"
                  }
                },
                "required": [
                  "type",
                  "full"
                ]
              }
            ]
          },
          "now": {
            "type": "number"
          }
        },
        "required": [
          "rule",
          "state",
          "now"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LimiterState"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "lint",
      "path": [
        "service",
        "lint"
      ],
      "description": "This function applies each service rule to a declaration and a scenario. A rule applies one time for the service, for each client, for each consumer and worker, or for each limiter. It also gives a finding for each necessary field that the description does not give (`DECLARATION_RULE`). It gives a finding for each name that two parts share in the scopes of a rule (`NAME_RULE`). Each progress check that names its loops also gets its findings (`PROGRESS_RULE`). The findings of the bounds of each consumer and each worker come last (`BOUND_RULES`).",
      "params": [
        "svc",
        "scenario",
        "rules"
      ],
      "input": {
        "type": "object",
        "properties": {
          "svc": {
            "$ref": "#/$defs/ServiceDescription"
          },
          "scenario": {
            "$ref": "#/$defs/Scenario"
          },
          "rules": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Rule"
            }
          }
        },
        "required": [
          "svc",
          "scenario",
          "rules"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Finding"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "lintStop",
      "path": [
        "service",
        "lintStop"
      ],
      "description": "This function applies the rules to a declaration for one way of stopping. A rule of the drain applies only when it guards that way. The other rules apply as `lint()` applies them. A way with no drain also gets a finding of `STOP_RULE` that depends. No rule bounds the time until the kubelet finds the exit, and the work in flight is lost. Such a way starts no phase, thus it gets no finding of `BOUND_RULES`.",
      "params": [
        "svc",
        "scenario",
        "rules",
        "way"
      ],
      "input": {
        "type": "object",
        "properties": {
          "svc": {
            "$ref": "#/$defs/ServiceDescription"
          },
          "scenario": {
            "$ref": "#/$defs/Scenario"
          },
          "rules": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Rule"
            }
          },
          "way": {
            "$ref": "#/$defs/StopWay"
          }
        },
        "required": [
          "svc",
          "scenario",
          "rules",
          "way"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Finding"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "logEvents",
      "path": [
        "service",
        "logEvents"
      ],
      "description": "This function makes a recorder that writes each lifecycle event to a logger. Thus the logger is one sink of the same stream as the recorder, not a second set of calls. The levels are these: - `error`: each error of the lifecycle, and an exit at once on a repeat signal. - `warn`: a phase at its cap, a failed startup, a startup over its budget, a tripped latch and a blocked event loop. - `info`: each step of the startup, the start and the end of each phase, the exit, and each recovery. - `debug`: each other transition, for example each poll of a check. With the description, the entry of a phase also gives its cap. A failure of the logger does not stop the lifecycle. The procedure calls the function that it gives with the inputs event, and gives the result.",
      "params": [
        "logger",
        "description"
      ],
      "secondCall": [
        "event"
      ],
      "input": {
        "type": "object",
        "properties": {
          "logger": {
            "type": "object",
            "properties": {},
            "additionalProperties": false,
            "description": "The input of consoleLogger: the procedure makes the Logger with consoleLogger() before the call.",
            "x-procedures-construct": {
              "function": "consoleLogger",
              "params": []
            }
          },
          "description": {
            "$ref": "#/$defs/ServiceDescription"
          },
          "event": {
            "$ref": "#/$defs/LifecycleEvent"
          }
        },
        "required": [
          "logger",
          "event"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "null"
      },
      "effects": {
        "reads": [],
        "writes": [
          "log"
        ]
      }
    },
    {
      "name": "longestRetryAfter",
      "path": [
        "service",
        "longestRetryAfter"
      ],
      "description": "This function gives the longest `retryAfter` of a refusal by the policy. It is one interval of the bucket (`1 / rate`), one window, or the declared `retryAfter` of an in-flight bound. A refusal at the cap of keys can be longer, up to `idleSpan`.",
      "params": [
        "policy"
      ],
      "input": {
        "type": "object",
        "properties": {
          "policy": {
            "$ref": "#/$defs/LimitPolicy"
          }
        },
        "required": [
          "policy"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Quantity"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "matchesMessage",
      "path": [
        "service",
        "matchesMessage"
      ],
      "description": "This function tells if a message of the IPC channel matches a shape.",
      "params": [
        "shape",
        "message"
      ],
      "input": {
        "type": "object",
        "properties": {
          "shape": {
            "$ref": "#/$defs/MessageShape"
          },
          "message": {}
        },
        "required": [
          "shape",
          "message"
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
      "name": "mayReissue",
      "path": [
        "service",
        "mayReissue"
      ],
      "description": "This function tells if an operation can go again `since` its first issue. An idempotent operation can always go again, and other operations cannot. A keyed operation can go again while the server keeps its key.",
      "params": [
        "operation",
        "since"
      ],
      "input": {
        "type": "object",
        "properties": {
          "operation": {
            "$ref": "#/$defs/Operation"
          },
          "since": {
            "$ref": "#/$defs/Quantity"
          }
        },
        "required": [
          "operation",
          "since"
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
      "name": "nodeId",
      "path": [
        "service",
        "nodeId"
      ],
      "description": "This function gives the id of a part of v1: its type and its name. In v1, a dependency and a check can have the same name, thus the name alone is not an id.",
      "params": [
        "type",
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "type": {
            "$ref": "#/$defs/V1NodeType"
          },
          "name": {
            "type": "string"
          }
        },
        "required": [
          "type",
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
      "name": "overCapacity",
      "path": [
        "service",
        "overCapacity"
      ],
      "description": "This function gives the capacity refusal of a take whose units are over the capacity of its rule, or `undefined`.",
      "params": [
        "rule",
        "units"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rule": {
            "$ref": "#/$defs/LimitRule"
          },
          "units": {
            "type": "number"
          }
        },
        "required": [
          "rule",
          "units"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/CapacityRefused"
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
      "name": "quotaProblems",
      "path": [
        "service",
        "quotaProblems"
      ],
      "description": "This function gives the problems of a quota spec. `keyedQuota` and `quotaRule` refuse a spec with a problem. A part that is absent is a problem, because a quota has no defaults.",
      "params": [
        "name",
        "spec"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "spec": {
            "type": "object",
            "properties": {
              "limit": {
                "$ref": "#/$defs/Quantity",
                "description": "This count is the count of units that the provider gives in one window."
              },
              "reserve": {
                "$ref": "#/$defs/Quantity",
                "description": "The gate keeps this count of units unused: from 0 to less than the limit."
              },
              "window": {
                "anyOf": [
                  {
                    "$ref": "#/$defs/CalendarWindow"
                  },
                  {
                    "$ref": "#/$defs/RollingWindow"
                  }
                ],
                "description": "This window is the time in which the provider counts the units."
              },
              "maxBlock": {
                "anyOf": [
                  {
                    "const": "window"
                  },
                  {
                    "$ref": "#/$defs/Quantity"
                  }
                ],
                "description": "This value is the longest block that a reading of the provider can set: a time above zero, or `window`. A reading at the instant `t` blocks the key until `t` plus the time at the latest. With `window`, the block ends at the latest when the bucket of `t` stops counting. Thus a reset of the provider in a wrong form does not stop a key for much longer than one window. The step also applies this bound to a block that the stored record keeps. When it is absent, no block has a bound."
              }
            }
          }
        },
        "required": [
          "name",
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
      "name": "quotaRule",
      "path": [
        "service",
        "quotaRule"
      ],
      "description": "This function gives the rule of a quota spec. It throws an error with the problems of a spec that has a problem.",
      "params": [
        "name",
        "spec"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "spec": {
            "$ref": "#/$defs/QuotaSpec"
          }
        },
        "required": [
          "name",
          "spec"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/QuotaRule"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "quotaStep",
      "path": [
        "service",
        "quotaStep"
      ],
      "description": "This function is the pure step of a quota. It reads the stored record of one key at the instant `instant`, applies the event, and gives the next record and the state. It removes what does not count at the instant first. Only a take can be refused, and a refusal counts nothing. - A take of 0 units is permitted and counts nothing, also while the provider refuses the key. - A take over the capacity is refused with the cause `capacity`. - While the provider refuses the key, a take is refused with the cause `provider`. Its `resetAt` is the end of that refusal, or a later instant when the window has room for the units. - A take over the room of the window is refused with the cause `limit`, until enough of the oldest units stop counting. - With `maxBlock` in the rule, a block ends at the latest at the bound of the instant. The step applies the bound to the stored block before the event, and to the block of a note after it.",
      "params": [
        "rule",
        "stored",
        "instant",
        "event"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rule": {
            "$ref": "#/$defs/QuotaRule"
          },
          "stored": {},
          "instant": {
            "type": "number"
          },
          "event": {
            "$ref": "#/$defs/QuotaEvent"
          }
        },
        "required": [
          "rule",
          "stored",
          "instant",
          "event"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/QuotaStep"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "recoverSpan",
      "path": [
        "service",
        "recoverSpan"
      ],
      "description": "This function gives the time that a policy takes to recover after its signal becomes good. The poll can also be the schedule of the loop of the check, as for `failSpan`.",
      "params": [
        "timing",
        "given",
        "by"
      ],
      "input": {
        "type": "object",
        "properties": {
          "timing": {
            "$ref": "#/$defs/Timing"
          },
          "given": {
            "anyOf": [
              {
                "$ref": "#/$defs/Poll"
              },
              {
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
                "additionalProperties": false
              }
            ],
            "description": "The procedure does not take Schedule.calendar: it is not JSON."
          },
          "by": {
            "enum": [
              "error",
              "hang",
              "timeout"
            ]
          }
        },
        "required": [
          "timing",
          "given"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Span"
      },
      "omitted": [
        "given.calendar"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "redact",
      "path": [
        "service",
        "redact"
      ],
      "description": "This function removes the secrets that a cause can hold. These are the user and the password of a URL, and the value of a key, for example `password=`. A driver error can hold a connection string.",
      "params": [
        "cause"
      ],
      "input": {
        "type": "object",
        "properties": {
          "cause": {
            "type": "string"
          }
        },
        "required": [
          "cause"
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
      "name": "redeliverOnce",
      "path": [
        "service",
        "redeliverOnce"
      ],
      "description": "This function gives the redelivery policy of S6 A11. A poison message gets `ack`. Each other job goes back on the queue after its first failure, one time. After a later failure, `then` gives the action: the declared policy of the queue. The procedure calls the function that it gives with the inputs failure, and gives the result.",
      "params": [
        "then",
        "poison"
      ],
      "secondCall": [
        "failure"
      ],
      "input": {
        "type": "object",
        "properties": {
          "then": {
            "anyOf": [
              {
                "const": "ack"
              },
              {
                "const": "reject"
              },
              {
                "const": "requeue"
              },
              {
                "type": "object",
                "description": "One call of a pure procedure, as data, for the function RedeliveryPolicy<J>. It reads each parameter as {\"$ref\": \"<name>\"}: failure.",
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
                    "failure"
                  ],
                  "inputs": [
                    {
                      "$ref": "#/$defs/JobFailure_J"
                    }
                  ],
                  "output": {
                    "$ref": "#/$defs/JobAction"
                  }
                }
              }
            ]
          },
          "poison": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (error: unknown, job: J) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: error, job.",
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
                "error",
                "job"
              ],
              "inputs": [
                {},
                {}
              ],
              "output": {
                "type": "boolean"
              }
            }
          },
          "failure": {
            "$ref": "#/$defs/JobFailure_J"
          }
        },
        "required": [
          "then",
          "failure"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/JobAction"
      },
      "generics": [
        "J"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "releaseLease",
      "path": [
        "service",
        "releaseLease"
      ],
      "description": "This function gives the state of a key after the release of one lease of an in-flight bound, at the time `now`. It removes the held units of the lease. It is the one release of each store in this process. A store in another process does the same arithmetic in its own atomic step. - A unit whose lease ended left the count at that end. Thus a late release changes nothing. - The release finds the units by the start of the lease. Each unit with that start counts the same, thus the release can remove the units of another take at that start. The count is correct. - Release each lease one time only. A second release removes the units of another take. - A rate policy keeps no lease, thus its state does not change.",
      "params": [
        "rule",
        "state",
        "now",
        "lease"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rule": {
            "$ref": "#/$defs/LimitRule"
          },
          "state": {
            "anyOf": [
              {
                "type": "object",
                "properties": {
                  "type": {
                    "const": "in-flight"
                  },
                  "starts": {
                    "type": "array",
                    "items": {
                      "type": "number"
                    }
                  }
                },
                "required": [
                  "type",
                  "starts"
                ]
              },
              {
                "type": "object",
                "properties": {
                  "type": {
                    "const": "sliding-window"
                  },
                  "stamps": {
                    "type": "array",
                    "items": {
                      "type": "number"
                    }
                  }
                },
                "required": [
                  "type",
                  "stamps"
                ]
              },
              {
                "type": "object",
                "properties": {
                  "type": {
                    "const": "token-bucket"
                  },
                  "full": {
                    "type": "number"
                  }
                },
                "required": [
                  "type",
                  "full"
                ]
              }
            ]
          },
          "now": {
            "type": "number"
          },
          "lease": {
            "$ref": "#/$defs/Lease"
          }
        },
        "required": [
          "rule",
          "state",
          "now",
          "lease"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "type": {
                "const": "in-flight"
              },
              "starts": {
                "type": "array",
                "items": {
                  "type": "number"
                }
              }
            },
            "required": [
              "type",
              "starts"
            ]
          },
          {
            "type": "object",
            "properties": {
              "type": {
                "const": "sliding-window"
              },
              "stamps": {
                "type": "array",
                "items": {
                  "type": "number"
                }
              }
            },
            "required": [
              "type",
              "stamps"
            ]
          },
          {
            "type": "object",
            "properties": {
              "type": {
                "const": "token-bucket"
              },
              "full": {
                "type": "number"
              }
            },
            "required": [
              "type",
              "full"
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
      "name": "replay",
      "path": [
        "service",
        "replay"
      ],
      "description": "This function replays a trace against a machine document, and it gives each disagreement: - Each instance starts in the state that its first transition leaves. - Each transition must leave the state where the replay of its instance is, and that state must be in the document. - The document must have a transition from that state, on that event, to that state. The state \"*\" is each state that is not final.",
      "params": [
        "doc",
        "transitions",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "doc": {
            "$ref": "#/$defs/Replayable"
          },
          "transitions": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Transition"
            }
          },
          "options": {
            "$ref": "#/$defs/ReplayOptions"
          }
        },
        "required": [
          "doc",
          "transitions"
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
      "name": "retryAfterDelay",
      "path": [
        "service",
        "retryAfterDelay"
      ],
      "description": "This function gives the wait of a `Retry-After` header (RFC 9110) in milliseconds: a count of seconds, or an HTTP date after `now`. It gives null for a header with no valid value. A date before `now` gives 0.",
      "params": [
        "header",
        "now"
      ],
      "input": {
        "type": "object",
        "properties": {
          "header": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "type": "string"
              }
            ]
          },
          "now": {
            "type": "number"
          }
        },
        "required": [
          "header",
          "now"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "type": "number"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "retryAfterSeconds",
      "path": [
        "service",
        "retryAfterSeconds"
      ],
      "description": "This function gives a `retryAfter` in whole seconds, rounded up, as the header `Retry-After` (RFC 9110) has it. A time over a whole second by less than one nanosecond rounds down to it, because that part is an error of floating point.",
      "params": [
        "retryAfter"
      ],
      "input": {
        "type": "object",
        "properties": {
          "retryAfter": {
            "$ref": "#/$defs/Quantity"
          }
        },
        "required": [
          "retryAfter"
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
      "name": "serviceBindings",
      "path": [
        "service",
        "serviceBindings"
      ],
      "description": "This function gives what the declaration tells about the service, as symbols of the law, and the source of each.",
      "params": [
        "svc",
        "scenario"
      ],
      "input": {
        "type": "object",
        "properties": {
          "svc": {
            "$ref": "#/$defs/ServiceDescription"
          },
          "scenario": {
            "$ref": "#/$defs/Scenario"
          }
        },
        "required": [
          "svc",
          "scenario"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "bind": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/Bound"
            },
            "description": "This binding gives the bound of each symbol."
          },
          "from": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "string"
            },
            "description": "This record gives the source of each bound, as a text."
          },
          "epochs": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "anyOf": [
                {
                  "type": "null"
                },
                {
                  "type": "string"
                }
              ]
            },
            "description": "This record gives the epoch of each value of the scenario."
          }
        },
        "required": [
          "bind",
          "from",
          "epochs"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "stageRank",
      "path": [
        "service",
        "stageRank"
      ],
      "description": "This function gives the place of a stage in the sequence, or -1 for a phase of another name.",
      "params": [
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          }
        },
        "required": [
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
      "name": "symbolsOf",
      "path": [
        "service",
        "symbolsOf"
      ],
      "description": "This function gives the symbols that a rule reads, as `symbol@hop`.",
      "params": [
        "rule"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rule": {
            "$ref": "#/$defs/Rule"
          }
        },
        "required": [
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
    },
    {
      "name": "unitsOf",
      "path": [
        "service",
        "unitsOf"
      ],
      "description": "This function gives the units of a take: 1 when they are absent. It throws for units that are not a whole number of 1 or more, because such a take has no meaning.",
      "params": [
        "units"
      ],
      "input": {
        "type": "object",
        "properties": {
          "units": {
            "type": "number"
          }
        },
        "required": [
          "units"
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
      "name": "verdictOf",
      "path": [
        "service",
        "verdictOf"
      ],
      "description": "This function gives the verdict of an evaluation. When an applicable inequality fails, the verdict is \"violated\". When all hold only because a timer is absent, the verdict is \"unbounded\", because nothing then limits the window. Otherwise the verdict is \"holds\". When no inequality applies, the arithmetic cannot decide, and the verdict is \"depends\".",
      "params": [
        "rule",
        "bind",
        "evaluated"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rule": {
            "$ref": "#/$defs/Rule"
          },
          "bind": {
            "$ref": "#/$defs/Binding"
          },
          "evaluated": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Evaluated"
            }
          }
        },
        "required": [
          "rule",
          "bind",
          "evaluated"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Verdict"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "consoleLogger",
      "reason": "output-not-json",
      "detail": "an object with the method log"
    },
    {
      "name": "embeddedProcess",
      "reason": "output-not-json",
      "detail": "exited: Promise"
    },
    {
      "name": "heartbeat",
      "reason": "function-parameter",
      "detail": "options.ping: (signal: AbortSignal) => void | Promise<boolean>"
    },
    {
      "name": "keyedLimiter",
      "reason": "overload",
      "detail": "2 signatures"
    },
    {
      "name": "keyedQuota",
      "reason": "input-not-json",
      "detail": "store: an object with the method change"
    },
    {
      "name": "memoryQuotaStore",
      "reason": "output-not-json",
      "detail": "an object with the method size"
    },
    {
      "name": "memoryStore",
      "reason": "output-not-json",
      "detail": "an object with the method release"
    },
    {
      "name": "platformClock",
      "reason": "output-not-json",
      "detail": "an object with the method now"
    },
    {
      "name": "processPortOf",
      "reason": "function-parameter",
      "detail": "find: () => ProcessHost | undefined"
    },
    {
      "name": "queueDrain",
      "reason": "function-parameter",
      "detail": "options.source: (signal: AbortSignal) => J | PromiseLike<J | null | undefined> | null | undefined"
    },
    {
      "name": "retrier",
      "reason": "output-not-json",
      "detail": "an object with the method schedule"
    },
    {
      "name": "retry",
      "reason": "function-parameter",
      "detail": "run: (attempt: number) => Promise<T>"
    },
    {
      "name": "service",
      "reason": "output-not-json",
      "detail": "an object with the method dependency"
    },
    {
      "name": "takeQuotas",
      "reason": "overload",
      "detail": "2 signatures"
    },
    {
      "name": "unrefClock",
      "reason": "overload",
      "detail": "2 signatures"
    },
    {
      "name": "watchdog",
      "reason": "output-not-json",
      "detail": "an object with the method stop"
    },
    {
      "name": "workerLoop",
      "reason": "function-parameter",
      "detail": "options.setup: (signal: AbortSignal) => S | PromiseLike<S>"
    }
  ],
  "others": {
    "classes": [],
    "values": 48,
    "types": 195
  }
};
