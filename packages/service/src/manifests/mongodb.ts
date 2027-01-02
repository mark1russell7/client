// The manifest of @mark1russell7/service 0.15.8, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/service",
  "version": "0.15.8",
  "entry": "./mongodb",
  "namespace": [
    "service",
    "mongodb"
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
    "MongoClientSpec": {
      "type": "object",
      "properties": {
        "database": {
          "type": "string",
          "description": "This name is the database of the commands of the client."
        },
        "username": {
          "type": "string"
        },
        "authSource": {
          "type": "string",
          "description": "This name is the database of the user. The default of the driver is `database`, or `admin`."
        },
        "replicaSet": {
          "type": "string"
        },
        "seeds": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/MongoSeed"
          },
          "description": "These hosts are more seeds of the topology, after `host` and `port`."
        },
        "pool": {
          "type": "object",
          "properties": {
            "max": {
              "type": "number"
            },
            "min": {
              "type": "number"
            }
          },
          "required": [
            "max",
            "min"
          ],
          "description": "These counts are the sizes of the pool of each server: at most `max` connections, and `min` that the driver keeps open."
        },
        "operations": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Operation"
          },
          "description": "These operations are the commands of the service, by name, with their idempotency. A command name does not tell if a command changes a state, for example an `aggregate` with `$merge`. Thus the client sends again only a command that this table names."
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
          "$ref": "#/$defs/MongoKnobs"
        }
      },
      "required": [
        "database",
        "pool",
        "host",
        "port",
        "system",
        "knobs"
      ]
    },
    "MongoKnobs": {
      "type": "object",
      "properties": {
        "connect_bound": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds the TCP connect and the handshake of each connection (`connectTimeoutMS`). It also bounds the wait of the startup."
        },
        "request_timeout": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds a read of a command in flight (`socketTimeoutMS`). At its end, the driver closes the connection."
        },
        "statement_timeout": {
          "$ref": "#/$defs/Extent",
          "description": "This time is the deadline of each command on the server (`maxTimeMS`). The wrapper writes it in each command. The server then ends the command with error 50, a certain outcome. \"infinite\" sends no deadline."
        },
        "heartbeat_interval": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the period of the monitor (`heartbeatFrequencyMS`). The driver takes 500 ms at least."
        },
        "client_retry_window": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds the wait for a writable server (`serverSelectionTimeoutMS`). A command waits through a failover in this time, thus it is the retry window of the client (O29)."
        },
        "checkout_timeout": {
          "$ref": "#/$defs/Extent",
          "description": "This time bounds a checkout from a full pool (`waitQueueTimeoutMS`)."
        },
        "pool_idle_expiry": {
          "$ref": "#/$defs/Extent",
          "description": "A checkout ends an idle connection older than this time (`maxIdleTimeMS`). The driver checks it only at a checkout."
        },
        "keepalive_idle": {
          "$ref": "#/$defs/Extent",
          "description": "This time is the idle time of TCP keepalive (`keepAliveInitialDelay`), in whole seconds. The driver always turns keepalive on."
        },
        "max_connection_age": {
          "$ref": "#/$defs/Extent",
          "description": "The driver has no age for a connection, thus this knob must be \"infinite\"."
        },
        "close_bound": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds the close of the client at the shutdown."
        },
        "retrans_giveup_time": {
          "$ref": "#/$defs/Extent",
          "description": "This time is when the kernel gives up a segment that it retransmits. Node cannot set it, thus the declaration states it for the ordering law (O17), from the platform."
        }
      },
      "required": [
        "connect_bound",
        "request_timeout",
        "statement_timeout",
        "heartbeat_interval",
        "client_retry_window",
        "checkout_timeout",
        "pool_idle_expiry",
        "keepalive_idle",
        "max_connection_age",
        "close_bound",
        "retrans_giveup_time"
      ]
    },
    "MongoSeed": {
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
      "name": "mongoMeetings",
      "path": [
        "service",
        "mongodb",
        "mongoMeetings"
      ],
      "description": "This function gives the manifestations that a MongoDB client can meet, and the detectors of each, from its knobs. The cells of S1 measured them on the driver 7.7.0 against mongod 9.0.4: - The monitor writes off a silent server at `connectTimeoutMS + heartbeatFrequencyMS` after its last answer: 40.002 s at the defaults, and 7 s for 5 s + 2 s. The driver then clears the pool, and fails each command in flight. With `connectTimeoutMS` 0, nothing found a freeze in 60 s. - At `tcp_retries2 = 5`, the kernel gave up at 12.936 s. - A `keepAliveInitialDelay` of 27 s ended an idle stream at 37.255 s.",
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
            "$ref": "#/$defs/MongoKnobs"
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
      "name": "specProblems",
      "path": [
        "service",
        "mongodb",
        "specProblems"
      ],
      "description": "This function gives the problems of a spec: the knobs that the driver cannot use.",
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
            "$ref": "#/$defs/MongoClientSpec"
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
      "name": "failureOutcome",
      "reason": "output-not-json",
      "detail": "value: never"
    },
    {
      "name": "firstDetector",
      "reason": "overlay",
      "detail": "The procedure service.websocket.firstDetector covers it: the two entries export one function."
    },
    {
      "name": "helloCommandDial",
      "reason": "input-not-json",
      "detail": "signal: AbortSignal"
    },
    {
      "name": "helloJudge",
      "reason": "input-not-json",
      "detail": "received: an object with the method slice"
    },
    {
      "name": "mongoClient",
      "reason": "output-not-json",
      "detail": "an object with the method command"
    },
    {
      "name": "mongoOptions",
      "reason": "overlay",
      "detail": "The result holds the password of the specification in clear text. A password is not an output of a procedure."
    },
    {
      "name": "nodeMongo",
      "reason": "output-not-json",
      "detail": "an object with the method connect"
    },
    {
      "name": "unwatched",
      "reason": "overlay",
      "detail": "The procedure service.websocket.unwatched covers it: the two entries export one function."
    }
  ],
  "others": {
    "classes": [],
    "values": 6,
    "types": 33
  }
};
