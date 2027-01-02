// The manifest of @mark1russell7/service 0.15.8, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/service",
  "version": "0.15.8",
  "entry": "./rabbitmq",
  "namespace": [
    "service",
    "rabbitmq"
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
    "RabbitClientSpec": {
      "type": "object",
      "properties": {
        "vhost": {
          "type": "string",
          "description": "This name is the virtual host. The default of the broker is \"/\"."
        },
        "username": {
          "type": "string",
          "description": "This name is the user. Without it, amqplib connects as the user \"guest\"."
        },
        "seeds": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RabbitSeed"
          },
          "description": "These nodes are more nodes of the cluster, after `host` and `port`."
        },
        "operations": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Operation"
          },
          "description": "These operations are the calls of the service, by name, with their idempotency. A message does not tell if a consumer removes its duplicates. Thus the client sends again only a call that this table names."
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
          "$ref": "#/$defs/RabbitKnobs"
        }
      },
      "required": [
        "host",
        "port",
        "system",
        "knobs"
      ]
    },
    "RabbitKnobs": {
      "type": "object",
      "properties": {
        "connect_bound": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds the TCP connect and the handshake (`socketOptions.timeout`). The client also bounds the open of its channel with it. The timer of amqplib stops when the connection opens."
        },
        "request_timeout": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds each call: a publish until its confirm, and an RPC until its reply. The wrapper has this timer, because amqplib has none."
        },
        "heartbeat_interval": {
          "$ref": "#/$defs/Extent",
          "description": "This time is the heartbeat that the client asks for (`heartbeat` in the URL), in whole seconds. The connection uses the smaller of this value and the value of the broker. The value \"infinite\" asks for no heartbeat."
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
          "description": "This time is the idle time of TCP keepalive (`keepAliveDelay`), in whole seconds. The value \"infinite\" turns keepalive off, as amqplib does by default."
        },
        "max_connection_age": {
          "$ref": "#/$defs/Extent",
          "description": "The client does not replace its connection at an age, thus this knob must be \"infinite\"."
        },
        "close_bound": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds the close of the client at the shutdown: `connection.close`, then a destroy of the socket."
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
        "retry_base",
        "retry_cap",
        "keepalive_idle",
        "max_connection_age",
        "close_bound",
        "retrans_giveup_time"
      ]
    },
    "RabbitSeed": {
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
      "name": "rabbitMeetings",
      "path": [
        "service",
        "rabbitmq",
        "rabbitMeetings"
      ],
      "description": "This function gives the manifestations that a RabbitMQ client can meet, and the detectors of each, from its knobs. The cells of R3 measured them on amqplib 2.2.0 against RabbitMQ 4.3.6: - The heartbeat ends a silent connection 2 to 3 heartbeats after the last data. The cells measured 180.009 s at 60 s, and 45.009 s at 15 s (O17). It finds a silent broker in flight and idle. - A stopped broker resets each client at once, because each socket of RabbitMQ has linger 0. - At `tcp_retries2 = 7`, the kernel gave up at 53.016 s. - A broker with a resource alarm blocks each connection that publishes, and it still sends its heartbeats.",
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
            "$ref": "#/$defs/RabbitKnobs"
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
        "rabbitmq",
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
            "$ref": "#/$defs/RabbitClientSpec"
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
      "name": "amqpDial",
      "reason": "input-not-json",
      "detail": "signal: AbortSignal"
    },
    {
      "name": "deliveryCount",
      "reason": "input-not-json",
      "detail": "message.content: an object with the method slice"
    },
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
      "name": "nodeAmqp",
      "reason": "output-not-json",
      "detail": "an object with the method createConfirmChannel"
    },
    {
      "name": "rabbitClient",
      "reason": "output-not-json",
      "detail": "an object with the method publish"
    },
    {
      "name": "rabbitOptions",
      "reason": "overlay",
      "detail": "The result holds the password of the specification in clear text. A password is not an output of a procedure."
    },
    {
      "name": "readyWait",
      "reason": "input-not-json",
      "detail": "clock: an object with the method now"
    },
    {
      "name": "retryBackoff",
      "reason": "overlay",
      "detail": "The procedure service.websocket.retryBackoff covers it: the two entries export one function."
    },
    {
      "name": "retryProblems",
      "reason": "overlay",
      "detail": "The procedure service.websocket.retryProblems covers it: the two entries export one function."
    },
    {
      "name": "startJudge",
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
    "values": 6,
    "types": 41
  }
};
