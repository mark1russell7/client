// The manifest of @mark1russell7/service 0.15.8, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/service",
  "version": "0.15.8",
  "entry": "./http-client",
  "namespace": [
    "service",
    "httpClient"
  ],
  "$defs": {
    "CheckRequest": {
      "type": "object",
      "properties": {
        "method": {
          "type": "string"
        },
        "path": {
          "type": "string"
        }
      },
      "required": [
        "method",
        "path"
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
    "HttpAgentOptions": {
      "type": "object",
      "properties": {
        "keepAlive": {
          "const": true
        },
        "timeout": {
          "type": "number",
          "description": "This time is the free socket timer (`timeout`). The agent closes a free socket at the smaller of this time and the hint of the server less `agentKeepAliveTimeoutBuffer`. 0 is no timer, and then the hint does not apply."
        },
        "agentKeepAliveTimeoutBuffer": {
          "type": "number",
          "description": "This time is subtracted from the hint of the server (`Keep-Alive: timeout=…`). A hint at or below it gives no reuse."
        },
        "keepAliveMsecs": {
          "type": "number",
          "description": "This time is the idle time of TCP keepalive. The agent always turns keepalive on, and Node truncates the time to whole seconds."
        },
        "maxSockets": {
          "type": "number",
          "description": "This count is the most sockets for one origin. A request waits in the agent for a socket above it."
        },
        "maxFreeSockets": {
          "type": "number",
          "description": "This count is the most free sockets for one origin."
        },
        "scheduling": {
          "const": "lifo",
          "description": "The agent gives the socket that was free last, as the global agent does."
        }
      },
      "required": [
        "keepAlive",
        "timeout",
        "agentKeepAliveTimeoutBuffer",
        "keepAliveMsecs",
        "maxSockets",
        "maxFreeSockets",
        "scheduling"
      ]
    },
    "HttpClientKnobs": {
      "type": "object",
      "properties": {
        "connect_bound": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds the TCP connect of a new socket. The wrapper has this timer, because the agent has none."
        },
        "request_timeout": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds each call: from its start until the end of the body of its response. It also bounds the wait for a socket. The wrapper has this timer, because the agent has none."
        },
        "pool_idle_expiry": {
          "$ref": "#/$defs/Extent",
          "description": "This time is the free socket timer of the agent (`timeout`). The agent closes a free socket at the smaller of this time and the hint of the server less `hint_buffer`. It must be below `server_idle_close` (O01)."
        },
        "hint_buffer": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is what the agent subtracts from the hint of the server (`agentKeepAliveTimeoutBuffer`). A hint at or below it gives no reuse."
        },
        "server_idle_close": {
          "$ref": "#/$defs/Extent",
          "description": "This time is when the server closes an idle connection, after its response. A Node server closes at `keepAliveTimeout` plus `keepAliveTimeoutBuffer`. \"infinite\" is a server that keeps an idle connection with no bound. The client does not set it: `problems` compares it with `pool_idle_expiry` (O01)."
        },
        "keepalive_idle": {
          "$ref": "#/$defs/Extent",
          "description": "This time is the idle time of TCP keepalive (`keepAliveMsecs`), in whole seconds. The agent always turns keepalive on."
        },
        "max_connection_age": {
          "$ref": "#/$defs/Extent",
          "description": "The agent does not replace a connection at an age, thus this knob must be \"infinite\"."
        },
        "close_bound": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds the close of the client: the wait for the calls in flight, then a destroy of each socket."
        },
        "retrans_giveup_time": {
          "$ref": "#/$defs/Extent",
          "description": "This time is when the kernel gives up a segment that it retransmits. Node cannot set it, thus the declaration states it for the ordering law (O17), from the platform."
        }
      },
      "required": [
        "connect_bound",
        "request_timeout",
        "pool_idle_expiry",
        "hint_buffer",
        "server_idle_close",
        "keepalive_idle",
        "max_connection_age",
        "close_bound",
        "retrans_giveup_time"
      ]
    },
    "HttpClientSpec": {
      "type": "object",
      "properties": {
        "pool": {
          "type": "object",
          "properties": {
            "max": {
              "type": "number"
            }
          },
          "required": [
            "max"
          ],
          "description": "This count is the most sockets of the pool (`maxSockets`). It is also the most free sockets."
        },
        "check": {
          "$ref": "#/$defs/CheckRequest",
          "description": "This request is the request of the round-trip check and of the first connection. Without it, the client uses `OPTIONS *`."
        },
        "operations": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Operation"
          },
          "description": "These operations add to the table of the client, or change it. The table names each method by its idempotency in RFC 9110. A caller can name an operation of its own, for example a POST with an `Idempotency-Key`."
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
          "$ref": "#/$defs/HttpClientKnobs"
        }
      },
      "required": [
        "pool",
        "host",
        "port",
        "system",
        "knobs"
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
    "SessionCheckKnobs": {
      "type": "object",
      "properties": {
        "keepalive_time": {
          "$ref": "#/$defs/Extent",
          "description": "This time is the quiet interval of a session. A tick comes at each interval, and it sends a PING when the session heard nothing since the last tick. \"infinite\" sends no PING."
        },
        "keepalive_timeout": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds the ACK of each PING. With no ACK in it, the check closes the session."
        }
      },
      "required": [
        "keepalive_time",
        "keepalive_timeout"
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
    }
  },
  "procedures": [
    {
      "name": "agentOptions",
      "path": [
        "service",
        "httpClient",
        "agentOptions"
      ],
      "description": "This function gives the options of `new http.Agent` from a spec. Each timer of the agent comes from the declaration.",
      "params": [
        "spec"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/HttpClientSpec"
          }
        },
        "required": [
          "spec"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/HttpAgentOptions"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "httpClientMeetings",
      "path": [
        "service",
        "httpClient",
        "httpClientMeetings"
      ],
      "description": "This function gives the manifestations that an HTTP client can meet, and the detectors of each, from its knobs. The HTTP cells measured them on the agent of Node 24.21.0: - The agent has no timer of a call, thus the timer of the wrapper finds each silent call in flight. - The free socket timer closes an idle socket at `pool_idle_expiry` at most. Thus no request goes later on a socket that went silent while it was free. - A FIN on a busy socket fails the call with \"socket hang up\". A FIN on a free socket destroys it.",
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
            "$ref": "#/$defs/HttpClientKnobs"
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
          "$ref": "#/$defs/Meeting"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "optionsRequest",
      "path": [
        "service",
        "httpClient",
        "optionsRequest"
      ],
      "description": "This function gives the bytes of the dial: `OPTIONS *` with the Host header, and a close after the answer.",
      "params": [
        "host",
        "port"
      ],
      "input": {
        "type": "object",
        "properties": {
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
      "name": "sessionCheckDetection",
      "path": [
        "service",
        "httpClient",
        "sessionCheckDetection"
      ],
      "description": "This function gives the most time from the last frame of the peer to the close of a session by the PING. The first quiet tick comes up to two intervals after that frame, and its PING then waits `keepalive_timeout`. \"infinite\" is a check with no PING. Then only a stream timeout closes the session.",
      "params": [
        "knobs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "knobs": {
            "$ref": "#/$defs/SessionCheckKnobs"
          }
        },
        "required": [
          "knobs"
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
      "name": "sessionCheckProblems",
      "path": [
        "service",
        "httpClient",
        "sessionCheckProblems"
      ],
      "description": "This function gives the problems of the knobs of a session check. Each knob is a time of zero or more. `keepalive_time` is \"infinite\" for no PING, and not zero. `keepalive_timeout` is a finite time above zero, because the check is the only bound of the PING.",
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
            "$ref": "#/$defs/SessionCheckKnobs"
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
        "httpClient",
        "specProblems"
      ],
      "description": "This function gives the problems of a spec: the knobs that the agent cannot use.",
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
            "$ref": "#/$defs/HttpClientSpec"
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
    }
  ],
  "exempt": [
    {
      "name": "firstDetector",
      "reason": "overlay",
      "detail": "The procedure service.websocket.firstDetector covers it: the two entries export one function."
    },
    {
      "name": "httpClient",
      "reason": "output-not-json",
      "detail": "transport: an object with the method take"
    },
    {
      "name": "httpDial",
      "reason": "input-not-json",
      "detail": "signal: AbortSignal"
    },
    {
      "name": "nodeAgent",
      "reason": "output-not-json",
      "detail": "an object with the method request"
    },
    {
      "name": "sessionCheck",
      "reason": "input-not-json",
      "detail": "session: an object with the method ping"
    },
    {
      "name": "statusJudge",
      "reason": "input-not-json",
      "detail": "received: an object with the method slice"
    },
    {
      "name": "unwatched",
      "reason": "overlay",
      "detail": "The procedure service.websocket.unwatched covers it: the two entries export one function."
    }
  ],
  "others": {
    "classes": [],
    "values": 8,
    "types": 38
  }
};
