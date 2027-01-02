// The manifest of @mark1russell7/service 0.15.8, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/service",
  "version": "0.15.8",
  "entry": "./pg",
  "namespace": [
    "service",
    "pg"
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
    "PgClientSpec": {
      "type": "object",
      "properties": {
        "database": {
          "type": "string"
        },
        "user": {
          "type": "string"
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
          "description": "These counts are the sizes of the pool: at most `max` clients, and an idle timer only above `min`."
        },
        "operations": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Operation"
          },
          "description": "These operations are the queries of the service, by name, with their idempotency. SQL text does not tell if a statement changes a state, thus the client sends again only a query that this table names."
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
          "$ref": "#/$defs/PgKnobs"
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
    "PgKnobs": {
      "type": "object",
      "properties": {
        "connect_bound": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds a new connection (`connectionTimeoutMillis`): the TCP connect, the startup and the authentication. The pool uses the same knob to bound a checkout from a full pool. At the defaults pg has no bound, and the kernel gives up on the SYNs only after 131 s (A3, O15)."
        },
        "request_timeout": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds each query on the client (`query_timeout`). pg sends no cancel at its end."
        },
        "statement_timeout": {
          "$ref": "#/$defs/Extent",
          "description": "This time is the deadline of each statement on the server (`statement_timeout`). The server then ends the statement with ERROR 57014, a certain outcome. \"infinite\" sends no deadline."
        },
        "pool_idle_expiry": {
          "$ref": "#/$defs/Extent",
          "description": "This time ends an idle client of the pool (`idleTimeoutMillis`). The pool sends no test on an idle client."
        },
        "keepalive_idle": {
          "$ref": "#/$defs/Extent",
          "description": "This time is the idle time of TCP keepalive, in whole seconds. Node then sends 10 probes 1 s apart."
        },
        "max_connection_age": {
          "$ref": "#/$defs/Extent",
          "description": "This time is the age at which the pool replaces a client (`maxLifetimeSeconds`), in whole seconds."
        },
        "close_bound": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds the close of the pool at the shutdown: its end, then a destroy of each socket that stays."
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
        "pool_idle_expiry",
        "keepalive_idle",
        "max_connection_age",
        "close_bound",
        "retrans_giveup_time"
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
      "name": "pgMeetings",
      "path": [
        "service",
        "pg",
        "pgMeetings"
      ],
      "description": "This function gives the manifestations that a pg client can meet, and the detectors of each, from its knobs. The cells of S1 measured each one on node-postgres 8.23.1: - A reset of a query gives ECONNRESET in 0.6 ms, and a FIN to an idle client gives EOF in 18 µs. - A frozen server and a black hole have no detector in 60 s at the defaults: pg has no timer on a query and no keepalive. - `query_timeout` ends a query in a black hole on time (9.503 s for 9.5 s). - `statement_timeout` ends a slow statement on the server with ERROR 57014 (10.002 s for 10 s).",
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
            "$ref": "#/$defs/PgKnobs"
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
        "pg",
        "specProblems"
      ],
      "description": "This function gives the problems of a spec: the knobs that pg cannot use.",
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
            "$ref": "#/$defs/PgClientSpec"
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
      "name": "nodePostgres",
      "reason": "output-not-json",
      "detail": "an object with the method connect"
    },
    {
      "name": "pgClient",
      "reason": "output-not-json",
      "detail": "an object with the method query"
    },
    {
      "name": "poolOptions",
      "reason": "overlay",
      "detail": "The result holds the password of the specification in clear text. A password is not an output of a procedure."
    },
    {
      "name": "sslRequestDial",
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
    "types": 29
  }
};
