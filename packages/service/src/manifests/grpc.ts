// The manifest of @mark1russell7/service 0.15.8, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/service",
  "version": "0.15.8",
  "entry": "./grpc",
  "namespace": [
    "service",
    "grpc"
  ],
  "$defs": {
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
    "GrpcChannelOptions": {
      "type": "object",
      "properties": {
        "grpc.enable_retries": {
          "const": 0,
          "description": "The wrapper turns off the retries of grpc-js, the transparent retry too. Only the core decides a second send."
        },
        "grpc.service_config_disable_resolution": {
          "const": 1,
          "description": "The wrapper reads no service config from the resolver. Thus no record of DNS changes the policy of a call."
        },
        "grpc.keepalive_time_ms": {
          "type": "number",
          "description": "This time is the interval of the HTTP/2 PING of keepalive. Without it, grpc-js sends no PING."
        },
        "grpc.keepalive_timeout_ms": {
          "type": "number",
          "description": "This time bounds the ACK of each PING. Without an ACK in this time, grpc-js ends the transport."
        },
        "grpc.keepalive_permit_without_calls": {
          "enum": [
            0,
            1
          ],
          "description": "1 sends the PING with no call in flight too. The server must permit that, or it answers with GOAWAY too_many_pings (O26)."
        },
        "grpc.client_idle_timeout_ms": {
          "type": "number",
          "description": "This time with no call puts the channel in IDLE, and closes its connection."
        },
        "grpc.initial_reconnect_backoff_ms": {
          "type": "number",
          "description": "This time is the first delay of grpc-js before a new try to connect."
        },
        "grpc.max_reconnect_backoff_ms": {
          "type": "number",
          "description": "This time is the most that one delay of grpc-js can be, before its jitter of 20 %."
        }
      },
      "required": [
        "grpc.enable_retries",
        "grpc.service_config_disable_resolution",
        "grpc.keepalive_timeout_ms",
        "grpc.keepalive_permit_without_calls",
        "grpc.client_idle_timeout_ms",
        "grpc.initial_reconnect_backoff_ms",
        "grpc.max_reconnect_backoff_ms"
      ]
    },
    "GrpcClientSpec": {
      "type": "object",
      "properties": {
        "keepaliveWithoutCalls": {
          "type": "boolean",
          "description": "True sends the PING of keepalive with no call in flight too (`grpc.keepalive_permit_without_calls`). The server must permit that (`PermitWithoutStream` of grpc-go), or it answers with GOAWAY too_many_pings (O26)."
        },
        "metadata": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "These headers go with each call, for example `authorization`. The metadata of a call adds to them."
        },
        "healthService": {
          "type": "string",
          "description": "This name is the service that the round-trip check asks the health service about. The default is \"\", the whole server."
        },
        "operations": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Operation"
          },
          "description": "These operations are the methods of the service, by their full path, with their idempotency. The client sends again only a method that this table names as idempotent. `grpcOperations` makes the table from the `idempotency_level` of each method in its proto."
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
          "$ref": "#/$defs/GrpcKnobs"
        }
      },
      "required": [
        "keepaliveWithoutCalls",
        "host",
        "port",
        "system",
        "knobs"
      ]
    },
    "GrpcConnectOptions": {
      "type": "object",
      "properties": {
        "target": {
          "type": "string"
        },
        "options": {
          "$ref": "#/$defs/GrpcChannelOptions"
        }
      },
      "required": [
        "target",
        "options"
      ]
    },
    "GrpcIdempotencyLevel": {
      "enum": [
        "IDEMPOTENCY_UNKNOWN",
        "IDEMPOTENT",
        "NO_SIDE_EFFECTS"
      ]
    },
    "GrpcKnobs": {
      "type": "object",
      "properties": {
        "connect_bound": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds the wait of the startup for a ready channel. The grpc-js driver has no connect timeout, and the wrapper cannot stop one connect."
        },
        "request_timeout": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the deadline of each call, from its start. A second try ends in the same bound. The grpc-js driver sends it as `grpc-timeout`."
        },
        "keepalive_time": {
          "$ref": "#/$defs/Extent",
          "description": "This time is the interval of the HTTP/2 PING of keepalive (`grpc.keepalive_time_ms`). \"infinite\" sends no PING, as grpc-js does at its defaults."
        },
        "keepalive_timeout": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds the ACK of each PING (`grpc.keepalive_timeout_ms`). With no ACK, grpc-js ends the transport."
        },
        "client_idle_timeout": {
          "$ref": "#/$defs/Quantity",
          "description": "This time with no call puts the channel in IDLE and closes its connection (`grpc.client_idle_timeout_ms`). The client then connects again."
        },
        "server_keepalive_min_time": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the shortest interval of the PING that the server permits: `MinTime` of the enforcement policy of grpc-go. A shorter keepalive gets GOAWAY too_many_pings (O26). It is a fact of the server, not a knob of the client."
        },
        "server_idle_close": {
          "$ref": "#/$defs/Extent",
          "description": "This time is when the server or a proxy ends an idle connection with GOAWAY, or \"infinite\". The client must close first (O01)."
        },
        "retry_base": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the first delay of grpc-js before a new try to connect (`grpc.initial_reconnect_backoff_ms`)."
        },
        "retry_cap": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the most that one delay of grpc-js can be, before its jitter of 20 % (`grpc.max_reconnect_backoff_ms`)."
        },
        "keepalive_idle": {
          "$ref": "#/$defs/Extent",
          "description": "The grpc-js driver sets no TCP keepalive on its socket: the PING of `keepalive_time` is its keepalive. Thus this knob must be \"infinite\"."
        },
        "max_connection_age": {
          "$ref": "#/$defs/Extent",
          "description": "The client does not replace its connection at an age, thus this knob must be \"infinite\"."
        },
        "close_bound": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds the close at the shutdown: the calls in flight. At the bound, the client cancels each call, then closes the channel."
        },
        "retrans_giveup_time": {
          "$ref": "#/$defs/Extent",
          "description": "This time is when the kernel gives up a segment that it retransmits. Node cannot set it, thus the declaration states it for the ordering law (O17), from the platform."
        }
      },
      "required": [
        "connect_bound",
        "request_timeout",
        "keepalive_time",
        "keepalive_timeout",
        "client_idle_timeout",
        "server_keepalive_min_time",
        "server_idle_close",
        "retry_base",
        "retry_cap",
        "keepalive_idle",
        "max_connection_age",
        "close_bound",
        "retrans_giveup_time"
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
      "name": "codeName",
      "path": [
        "service",
        "grpc",
        "codeName"
      ],
      "description": "This function gives the name of a status code, for example \"UNAVAILABLE\".",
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
        "type": "string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "grpcMeetings",
      "path": [
        "service",
        "grpc",
        "grpcMeetings"
      ],
      "description": "This function gives the manifestations that a gRPC client can meet, and the detectors of each, from its knobs. The gRPC cells measured them on grpc-js 1.14.6: - At its defaults, grpc-js has no detector: no keepalive, no deadline, and no TCP keepalive. - A reset gave each call ECONNRESET in 1.1 ms to 1.4 ms. The FIN of a stopped server ended an idle connection in 43 µs. - The keepalive ended a silent transport at keepalive_time + keepalive_timeout: 80.012 s at 60 s against etcd, and 320.005 s at 300 s against grpc-go (DP24). - Without `keepaliveWithoutCalls`, grpc-js sends a PING only with a call in flight. - At client_idle_timeout, the channel goes IDLE, and the client connects again. A server that does not answer then keeps the channel out of READY.",
      "params": [
        "name",
        "knobs",
        "withoutCalls"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "knobs": {
            "$ref": "#/$defs/GrpcKnobs"
          },
          "withoutCalls": {
            "type": "boolean"
          }
        },
        "required": [
          "name",
          "knobs",
          "withoutCalls"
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
      "name": "grpcOperations",
      "path": [
        "service",
        "grpc",
        "grpcOperations"
      ],
      "description": "This function makes a table of operations from the idempotency level of each method, by its full path. NO_SIDE_EFFECTS and IDEMPOTENT are idempotent. IDEMPOTENCY_UNKNOWN, the default of a proto, is not.",
      "params": [
        "levels"
      ],
      "input": {
        "type": "object",
        "properties": {
          "levels": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/GrpcIdempotencyLevel"
            }
          }
        },
        "required": [
          "levels"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "$ref": "#/$defs/Operation"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "grpcOptions",
      "path": [
        "service",
        "grpc",
        "grpcOptions"
      ],
      "description": "This function gives the arguments of `new Client` from a spec. Each timer of grpc-js comes from the declaration. The retries of grpc-js are off, and the resolver gives no service config.",
      "params": [
        "spec"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "$ref": "#/$defs/GrpcClientSpec"
          }
        },
        "required": [
          "spec"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/GrpcConnectOptions"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "grpcTarget",
      "path": [
        "service",
        "grpc",
        "grpcTarget"
      ],
      "description": "This function gives the target of a channel from a spec: the host and the port, for the DNS resolver of grpc-js.",
      "params": [
        "spec"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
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
      "name": "specProblems",
      "path": [
        "service",
        "grpc",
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
            "$ref": "#/$defs/GrpcClientSpec"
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
      "name": "adaptGrpc",
      "reason": "function-parameter",
      "detail": "grpc.Client: new (target: string, credentials: unknown, options: GrpcChannelOptions) => GrpcDriverClient"
    },
    {
      "name": "firstDetector",
      "reason": "overlay",
      "detail": "The procedure service.websocket.firstDetector covers it: the two entries export one function."
    },
    {
      "name": "grpcClient",
      "reason": "output-not-json",
      "detail": "an object with the method call"
    },
    {
      "name": "grpcDial",
      "reason": "input-not-json",
      "detail": "signal: AbortSignal"
    },
    {
      "name": "grpcOutcome",
      "reason": "output-not-json",
      "detail": "value: an object with the method slice"
    },
    {
      "name": "healthRequest",
      "reason": "output-not-json",
      "detail": "an object with the method slice"
    },
    {
      "name": "healthStatus",
      "reason": "overlay",
      "detail": "It reads the bytes of an open connection, an object with methods."
    },
    {
      "name": "nodeGrpc",
      "reason": "output-not-json",
      "detail": "an object with the method state"
    },
    {
      "name": "readyWait",
      "reason": "input-not-json",
      "detail": "clock: an object with the method now"
    },
    {
      "name": "retryProblems",
      "reason": "overlay",
      "detail": "The procedure service.websocket.retryProblems covers it: the two entries export one function."
    },
    {
      "name": "settingsJudge",
      "reason": "overlay",
      "detail": "It reads the bytes of an open connection, an object with methods."
    },
    {
      "name": "unwatched",
      "reason": "overlay",
      "detail": "The procedure service.websocket.unwatched covers it: the two entries export one function."
    }
  ],
  "others": {
    "classes": [],
    "values": 11,
    "types": 35
  }
};
