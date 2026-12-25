// The manifest of @mark1russell7/service 0.15.2, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/service",
  "version": "0.15.2",
  "entry": "./websocket",
  "namespace": [
    "service",
    "websocket"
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
    "Detector": {
      "type": "object",
      "properties": {
        "by": {
          "type": "string",
          "description": "This name identifies the mechanism: a knob of the declaration, or the kernel."
        },
        "within": {
          "$ref": "#/$defs/Extent",
          "description": "This time is the most that the detector takes, after the failure starts. \"infinite\" tells that it does not find the failure."
        },
        "situation": {
          "$ref": "#/$defs/Situation"
        },
        "effect": {
          "type": "string",
          "description": "This text tells what the detector does, for example that it fails a command without a change of state."
        }
      },
      "required": [
        "by",
        "within",
        "situation",
        "effect"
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
    "Meeting": {
      "type": "object",
      "properties": {
        "manifestation": {
          "type": "string"
        },
        "what": {
          "type": "string",
          "description": "This text tells the failure in words."
        },
        "detectors": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Detector"
          }
        }
      },
      "required": [
        "manifestation",
        "what",
        "detectors"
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
    "RetryKnobs": {
      "type": "object",
      "properties": {
        "retry_base": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the first delay before a new try to connect. The delay doubles after each try."
        },
        "retry_cap": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the most that one delay can be, before its jitter."
        }
      },
      "required": [
        "retry_base",
        "retry_cap"
      ]
    },
    "Situation": {
      "enum": [
        "idle",
        "in flight"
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
    "WsKnobs": {
      "type": "object",
      "properties": {
        "connect_bound": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds the TCP connect and the upgrade (`handshakeTimeout` of ws). The wrapper also bounds the open with it."
        },
        "request_timeout": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds each call: a request until its reply, and a ping until its pong. The wrapper has this timer, because ws has none."
        },
        "heartbeat_interval": {
          "$ref": "#/$defs/Extent",
          "description": "This time is the interval of the ping frames of the heartbeat, from the start of one to the start of the next. \"infinite\" sends no ping."
        },
        "heartbeat_timeout": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds each ping of the heartbeat. A ping with no pong in this time is a miss."
        },
        "retry_base": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the first delay before a new try to connect. The delay doubles after each try."
        },
        "retry_cap": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the most that one delay can be, before its jitter."
        },
        "keepalive_idle": {
          "$ref": "#/$defs/Extent",
          "description": "This time is the idle time of TCP keepalive (`keepAliveInitialDelay`), in whole seconds. \"infinite\" keeps keepalive off, as ws does."
        },
        "max_connection_age": {
          "$ref": "#/$defs/Extent",
          "description": "The client does not replace its connection at an age, thus this knob must be \"infinite\"."
        },
        "close_bound": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds the close at the shutdown: the calls in flight, then the close handshake. At the bound, `terminate()` destroys the socket."
        },
        "retrans_giveup_time": {
          "$ref": "#/$defs/Extent",
          "description": "This time is when the kernel gives up a segment that it retransmits. Node cannot set it, thus the declaration states it for the ordering law (O17), from the platform."
        }
      },
      "required": [
        "connect_bound",
        "request_timeout",
        "heartbeat_interval",
        "heartbeat_timeout",
        "retry_base",
        "retry_cap",
        "keepalive_idle",
        "max_connection_age",
        "close_bound",
        "retrans_giveup_time"
      ]
    }
  },
  "procedures": [
    {
      "name": "firstDetector",
      "path": [
        "service",
        "websocket",
        "firstDetector"
      ],
      "description": "This function gives the first detector of a manifestation in a situation, or null when no detector has an end (C3).",
      "params": [
        "meeting",
        "situation"
      ],
      "input": {
        "type": "object",
        "properties": {
          "meeting": {
            "$ref": "#/$defs/Meeting"
          },
          "situation": {
            "$ref": "#/$defs/Situation"
          }
        },
        "required": [
          "meeting",
          "situation"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "$ref": "#/$defs/Detector"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "retryBackoff",
      "path": [
        "service",
        "websocket",
        "retryBackoff"
      ],
      "description": "This function gives the backoff of the tries to connect: from `retry_base`, doubling to `retry_cap`, each with a jitter up to the base. The client rounds each delay to a whole millisecond.",
      "params": [
        "knobs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "knobs": {
            "$ref": "#/$defs/RetryKnobs"
          }
        },
        "required": [
          "knobs"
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
      "name": "retryProblems",
      "path": [
        "service",
        "websocket",
        "retryProblems"
      ],
      "description": "This function gives the problems of the retry knobs: the cap must not be below the base.",
      "params": [
        "name",
        "knobs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "knobs": {
            "$ref": "#/$defs/RetryKnobs"
          }
        },
        "required": [
          "name",
          "knobs"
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
      "name": "specProblems",
      "path": [
        "service",
        "websocket",
        "specProblems"
      ],
      "description": "This function gives the problems of a spec: the knobs that the client cannot use.",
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
              "path": {
                "type": "string",
                "description": "This path is the path of the upgrade request. The default is \"/\"."
              },
              "protocols": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "description": "These names are the subprotocols that the client offers (`Sec-WebSocket-Protocol`)."
              },
              "headers": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "type": "string"
                },
                "description": "These headers go with the upgrade request and with the dial, for example `authorization`."
              },
              "heartbeatMisses": {
                "type": "number",
                "description": "This count is the number of heartbeat misses in sequence that end the connection. The cells used 1."
              },
              "operations": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "$ref": "#/$defs/Operation"
                },
                "description": "These operations are the calls of the service, by name, with their idempotency. A message does not tell if the server removes its duplicates. Thus the client sends again only a call that this table names, and a ping."
              },
              "host": {
                "type": "string"
              },
              "port": {
                "type": "number"
              },
              "password": {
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
                "description": "This identifier is the component in the corpus, for example `systems.component.redis`, or null."
              },
              "knobs": {
                "$ref": "#/$defs/WsKnobs"
              }
            },
            "required": [
              "heartbeatMisses",
              "host",
              "port",
              "system",
              "knobs"
            ]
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
      "name": "unwatched",
      "path": [
        "service",
        "websocket",
        "unwatched"
      ],
      "description": "This function gives each manifestation and situation that no detector of the client finds: the standing rule, as a query (C3, E9).",
      "params": [
        "meets"
      ],
      "input": {
        "type": "object",
        "properties": {
          "meets": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Meeting"
            }
          }
        },
        "required": [
          "meets"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "manifestation": {
              "type": "string"
            },
            "situation": {
              "$ref": "#/$defs/Situation"
            }
          },
          "required": [
            "manifestation",
            "situation"
          ]
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "upgradeRequest",
      "path": [
        "service",
        "websocket",
        "upgradeRequest"
      ],
      "description": "This function gives the bytes of the dial: the upgrade request of RFC 6455 §4.1, with the subprotocols and the headers of the spec.",
      "params": [
        "spec"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "type": "object",
            "properties": {
              "path": {
                "type": "string",
                "description": "This path is the path of the upgrade request. The default is \"/\"."
              },
              "protocols": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "description": "These names are the subprotocols that the client offers (`Sec-WebSocket-Protocol`)."
              },
              "headers": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "type": "string"
                },
                "description": "These headers go with the upgrade request and with the dial, for example `authorization`."
              },
              "host": {
                "type": "string"
              },
              "port": {
                "type": "number"
              }
            },
            "required": [
              "host",
              "port"
            ]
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
      "name": "wsMeetings",
      "path": [
        "service",
        "websocket",
        "wsMeetings"
      ],
      "description": "This function gives the manifestations that a WebSocket client can meet, and the detectors of each, from its knobs. The WS cells measured them on ws 8: - At a heartbeat of 2 s, a timeout of 1 s and 1 miss, the drop came 0.999 s to 1.0035 s after the ping that got no pong. The slowest of 495 runs took 1.003761 s. - `terminate()` closes the socket 0.3 ms to 1 ms after the drop. The close of the global WebSocket only writes a close frame, and its socket stayed ESTABLISHED. - The kernel of a frozen server acknowledges each ping, thus only the heartbeat finds it. - At `tcp_retries2 = 3`, the kernel gave up before a pong timeout of 10 s. - Without a heartbeat, the client waited for the keepalive of undici: 70 s. ws sets no keepalive.",
      "params": [
        "name",
        "knobs",
        "misses"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "knobs": {
            "$ref": "#/$defs/WsKnobs"
          },
          "misses": {
            "type": "number"
          }
        },
        "required": [
          "name",
          "knobs",
          "misses"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Meeting"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "wsUrl",
      "path": [
        "service",
        "websocket",
        "wsUrl"
      ],
      "description": "This function gives the URL of a spec. The client speaks ws:// only.",
      "params": [
        "spec"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "type": "object",
            "properties": {
              "path": {
                "type": "string",
                "description": "This path is the path of the upgrade request. The default is \"/\"."
              },
              "host": {
                "type": "string"
              },
              "port": {
                "type": "number"
              }
            },
            "required": [
              "host",
              "port"
            ]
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
    }
  ],
  "exempt": [
    {
      "name": "adaptWs",
      "reason": "input-not-json",
      "detail": "ws: an object with the method on"
    },
    {
      "name": "nodeWs",
      "reason": "function-parameter",
      "detail": "options.options.lookup: PathLookup"
    },
    {
      "name": "readyWait",
      "reason": "input-not-json",
      "detail": "clock: an object with the method now"
    },
    {
      "name": "retrySchedule",
      "reason": "input-not-json",
      "detail": "clock: an object with the method now"
    },
    {
      "name": "statusLineJudge",
      "reason": "output-not-json",
      "detail": "the function that it gives: received: an object with the method slice"
    },
    {
      "name": "upgradeJudge",
      "reason": "input-not-json",
      "detail": "received: an object with the method slice"
    },
    {
      "name": "wsClient",
      "reason": "output-not-json",
      "detail": "transport: an object with the method take"
    },
    {
      "name": "wsDial",
      "reason": "output-not-json",
      "detail": "the function that it gives: signal: AbortSignal"
    },
    {
      "name": "wsOptions",
      "reason": "output-not-json",
      "detail": "options.lookup: PathLookup"
    }
  ],
  "others": {
    "classes": [],
    "values": 7,
    "types": 38
  }
};
