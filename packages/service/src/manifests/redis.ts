// The manifest of @mark1russell7/service 0.15.8, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/service",
  "version": "0.15.8",
  "entry": "./redis",
  "namespace": [
    "service",
    "redis"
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
    "RedisClientSpec": {
      "type": "object",
      "properties": {
        "db": {
          "type": "number"
        },
        "username": {
          "type": "string"
        },
        "heartbeatMisses": {
          "type": "number",
          "description": "This count is the number of PINGs in sequence without an answer that make the watchdog connect again."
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
          "$ref": "#/$defs/RedisKnobs"
        },
        "operations": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Operation"
          },
          "description": "These operations add to the table of the client, or change it."
        }
      },
      "required": [
        "heartbeatMisses",
        "host",
        "port",
        "system",
        "knobs"
      ]
    },
    "RedisKnobs": {
      "type": "object",
      "properties": {
        "connect_bound": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds a try to connect, until the TCP connection exists (`connectTimeout`)."
        },
        "request_timeout": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds each command, the handshake commands too (`commandTimeout`)."
        },
        "driver_writeoff_time": {
          "$ref": "#/$defs/Extent",
          "description": "This time destroys a socket that gives no data while a command waits (`socketTimeout`)."
        },
        "heartbeat_interval": {
          "$ref": "#/$defs/Extent",
          "description": "This time is the interval of the in-band watchdog: a PING on the connection of the application."
        },
        "heartbeat_timeout": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds each PING of the watchdog."
        },
        "client_retry_window": {
          "$ref": "#/$defs/Extent",
          "description": "This time is how long the client tries to connect again before it stops. The watchdog then starts it again."
        },
        "retry_base": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the first delay before a new try to connect. The delay doubles after each try."
        },
        "retry_cap": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the most that one delay can be, before its jitter."
        },
        "close_bound": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds the close of the client at the shutdown: a QUIT, then a disconnect."
        },
        "max_connection_age": {
          "$ref": "#/$defs/Extent",
          "description": "This time is the age at which the client replaces its connection. The client supports only \"infinite\"."
        },
        "keepalive_idle": {
          "$ref": "#/$defs/Extent",
          "description": "This time is the idle time of TCP keepalive. Node then sends 10 probes 1 s apart."
        },
        "retrans_giveup_time": {
          "$ref": "#/$defs/Extent",
          "description": "This time is when the kernel gives up a segment that it retransmits. Node cannot set it, thus the declaration states it for the ordering law (O17), from the platform."
        }
      },
      "required": [
        "connect_bound",
        "request_timeout",
        "driver_writeoff_time",
        "heartbeat_interval",
        "heartbeat_timeout",
        "client_retry_window",
        "retry_base",
        "retry_cap",
        "close_bound",
        "max_connection_age",
        "keepalive_idle",
        "retrans_giveup_time"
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
      "name": "commandName",
      "path": [
        "service",
        "redis",
        "commandName"
      ],
      "description": "This function gives the name of a command as the table writes it: upper case, and CLIENT ID with its subcommand.",
      "params": [
        "command",
        "args"
      ],
      "input": {
        "type": "object",
        "properties": {
          "command": {
            "type": "string"
          },
          "args": {
            "type": "array",
            "items": {}
          }
        },
        "required": [
          "command",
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
      "name": "meetings",
      "path": [
        "service",
        "redis",
        "meetings"
      ],
      "description": "This function gives the manifestations that a Redis client can meet, and the detectors of each, from its knobs. A reset or a FIN arrives on the next segment. A black hole and a host that is gone give no answer at all. A frozen process and a stalled server keep a kernel that acknowledges each segment. Thus TCP keepalive does not fire on them, and only the client's own timers find them.",
      "params": [
        "name",
        "knobs",
        "heartbeat"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "knobs": {
            "$ref": "#/$defs/RedisKnobs"
          },
          "heartbeat": {
            "$ref": "#/$defs/Extent"
          }
        },
        "required": [
          "name",
          "knobs",
          "heartbeat"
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
      "name": "specProblems",
      "path": [
        "service",
        "redis",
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
            "$ref": "#/$defs/RedisClientSpec"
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
      "name": "heartbeatDetection",
      "reason": "overlay",
      "detail": "The procedure service.heartbeatDetection covers it: the two entries export one function."
    },
    {
      "name": "ioredis",
      "reason": "output-not-json",
      "detail": "stream: an object with the method destroy"
    },
    {
      "name": "redisClient",
      "reason": "output-not-json",
      "detail": "an object with the method send"
    },
    {
      "name": "redisLimiterStore",
      "reason": "input-not-json",
      "detail": "client: an object with the method send"
    },
    {
      "name": "retryBackoff",
      "reason": "overlay",
      "detail": "The procedure service.websocket.retryBackoff covers it: the two entries export one function."
    },
    {
      "name": "tcpDial",
      "reason": "input-not-json",
      "detail": "signal: AbortSignal"
    },
    {
      "name": "unwatched",
      "reason": "overlay",
      "detail": "The procedure service.websocket.unwatched covers it: the two entries export one function."
    }
  ],
  "others": {
    "classes": [],
    "values": 5,
    "types": 28
  }
};
