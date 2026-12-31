// The manifest of @mark1russell7/rigor-testkit 0.3.10, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/rigor-testkit",
  "version": "0.3.10",
  "entry": "./http",
  "namespace": [
    "testkit",
    "http"
  ],
  "$defs": {
    "BodyPart": {
      "anyOf": [
        {
          "type": "string"
        },
        {
          "type": "array",
          "items": {
            "type": "integer",
            "minimum": 0,
            "maximum": 255
          },
          "x-procedures-codec": "typed-array",
          "x-procedures-typed-array": "Uint8Array"
        }
      ]
    },
    "CloseStep": {
      "type": "object",
      "properties": {
        "close": {
          "type": "object",
          "properties": {
            "code": {
              "type": "number"
            },
            "reason": {
              "type": "string"
            }
          }
        },
        "delayMs": {
          "type": "number"
        }
      },
      "required": [
        "close"
      ]
    },
    "ConnectionRecord": {
      "type": "object",
      "properties": {
        "connection": {
          "type": "number"
        },
        "openedAt": {
          "type": "number"
        },
        "endedAt": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ]
        },
        "by": {
          "enum": [
            null,
            "client",
            "peer"
          ]
        },
        "how": {
          "enum": [
            null,
            "fin",
            "reset"
          ]
        },
        "error": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "bytesUp": {
          "type": "number",
          "description": "The bytes from the client. For an open connection, `records` gives the count at the time of the call."
        },
        "bytesDown": {
          "type": "number",
          "description": "The bytes to the client. For an open connection, `records` gives the count at the time of the call."
        }
      },
      "required": [
        "connection",
        "openedAt",
        "endedAt",
        "by",
        "how",
        "error",
        "bytesUp",
        "bytesDown"
      ]
    },
    "DestroyStep": {
      "type": "object",
      "properties": {
        "destroy": {
          "const": true
        },
        "delayMs": {
          "type": "number"
        }
      },
      "required": [
        "destroy"
      ]
    },
    "EndKind": {
      "enum": [
        "fin",
        "reset"
      ]
    },
    "EndSide": {
      "enum": [
        "client",
        "peer"
      ]
    },
    "EndStep": {
      "type": "object",
      "properties": {
        "end": {
          "const": true
        },
        "delayMs": {
          "type": "number"
        }
      },
      "required": [
        "end"
      ]
    },
    "LedgerEnd": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "end"
        },
        "connection": {
          "type": "number"
        },
        "at": {
          "type": "number",
          "description": "The time of the end on the clock of the ledger, in ms."
        },
        "by": {
          "$ref": "#/$defs/EndSide"
        },
        "how": {
          "$ref": "#/$defs/EndKind"
        },
        "error": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The code of the socket error, for example `ECONNRESET`, or null."
        },
        "bytesUp": {
          "type": "number",
          "description": "The bytes that the peer read from the client on the connection."
        },
        "bytesDown": {
          "type": "number",
          "description": "The bytes that the peer wrote to the client on the connection."
        }
      },
      "required": [
        "kind",
        "connection",
        "at",
        "by",
        "how",
        "error",
        "bytesUp",
        "bytesDown"
      ]
    },
    "LedgerEvent": {
      "anyOf": [
        {
          "$ref": "#/$defs/LedgerEnd"
        },
        {
          "$ref": "#/$defs/LedgerOpen"
        }
      ]
    },
    "LedgerOpen": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "open"
        },
        "connection": {
          "type": "number",
          "description": "The number of the connection. The ledger numbers the connections from 0, in the order that it tracks them."
        },
        "at": {
          "type": "number",
          "description": "The time of the open on the clock of the ledger, in ms."
        }
      },
      "required": [
        "kind",
        "connection",
        "at"
      ]
    },
    "RawStep": {
      "type": "object",
      "properties": {
        "raw": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "array",
              "items": {
                "type": "integer",
                "minimum": 0,
                "maximum": 255
              },
              "x-procedures-codec": "typed-array",
              "x-procedures-typed-array": "Uint8Array"
            }
          ]
        },
        "delayMs": {
          "type": "number"
        }
      },
      "required": [
        "raw"
      ]
    },
    "ReceiveStep": {
      "type": "object",
      "properties": {
        "receive": {
          "type": "number"
        },
        "limitMs": {
          "type": "number",
          "description": "The default is no limit: the server waits until the end of the connection."
        },
        "delayMs": {
          "type": "number"
        }
      },
      "required": [
        "receive"
      ]
    },
    "ScriptedReply": {
      "type": "object",
      "properties": {
        "status": {
          "type": "number",
          "description": "The status, from 200 to 599. The default is 200."
        },
        "fields": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The fields, in their order. The names of `REPLY_RESERVED_FIELDS` are not fields."
        },
        "body": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "array",
              "items": {
                "type": "integer",
                "minimum": 0,
                "maximum": 255
              },
              "x-procedures-codec": "typed-array",
              "x-procedures-typed-array": "Uint8Array"
            },
            {
              "type": "array",
              "items": {
                "$ref": "#/$defs/BodyPart"
              }
            }
          ],
          "description": "The body. A list of parts gives one write for each part, and one chunk for each part with `chunked`."
        },
        "framing": {
          "enum": [
            "chunked",
            "close",
            "length"
          ],
          "description": "The framing of the body. The default is `length`."
        },
        "delayMs": {
          "type": "number",
          "description": "The time in ms before the head. The default is 0."
        },
        "gapMs": {
          "type": "number",
          "description": "The time in ms between two parts of the body. The default is 0."
        },
        "stopAfter": {
          "type": "number",
          "description": "The server writes only this number of parts, and then it writes nothing more and keeps the connection open. It does not end the reply, also when the number is the count of the parts or more."
        }
      }
    },
    "ScriptedRoute": {
      "type": "object",
      "properties": {
        "method": {
          "type": "string",
          "description": "The method. The default is `GET`."
        },
        "path": {
          "type": "string",
          "description": "A path with `?` matches the whole target of a request. A path with no `?` matches the path of the target, with any query."
        },
        "replies": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ScriptedReply"
          }
        }
      },
      "required": [
        "path",
        "replies"
      ]
    },
    "SendStep": {
      "type": "object",
      "properties": {
        "send": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "array",
              "items": {
                "type": "integer",
                "minimum": 0,
                "maximum": 255
              },
              "x-procedures-codec": "typed-array",
              "x-procedures-typed-array": "Uint8Array"
            }
          ]
        },
        "opcode": {
          "type": "number",
          "description": "The opcode. The default is 1 for a string and 2 for bytes."
        },
        "fin": {
          "type": "boolean",
          "description": "The default is `true`."
        },
        "rsv": {
          "type": "number",
          "description": "The bits RSV1, RSV2 and RSV3 as a number from 0 to 7. The default is 0."
        },
        "mask": {
          "type": "array",
          "items": {
            "type": "integer",
            "minimum": 0,
            "maximum": 255
          },
          "x-procedures-codec": "typed-array",
          "x-procedures-typed-array": "Uint8Array",
          "description": "A masking key of 4 bytes. A server masks no frame, thus a key makes a frame that breaks RFC 6455."
        },
        "delayMs": {
          "type": "number"
        }
      },
      "required": [
        "send"
      ]
    },
    "WebSocketHandshake": {
      "type": "object",
      "properties": {
        "status": {
          "type": "number",
          "description": "The status. The default is 101. With another status, the server sends that status with no body and closes the connection. Then the session has no steps."
        },
        "fields": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "More fields of the reply, in their order. The names of `HANDSHAKE_RESERVED_FIELDS` are not fields."
        },
        "accept": {
          "enum": [
            "none",
            "right",
            "wrong"
          ],
          "description": "The field `sec-websocket-accept`. `right` is the value of RFC 6455 for the key of the request. `wrong` is the value for another key. `none` sends no field. The default is `right`."
        },
        "protocol": {
          "type": "string",
          "description": "The value of the field `sec-websocket-protocol`. Without a value, the reply has no such field."
        },
        "delayMs": {
          "type": "number",
          "description": "The time in ms before the reply. The default is 0."
        }
      }
    },
    "WebSocketRoute": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string",
          "description": "A path with `?` matches the whole target of a request. A path with no `?` matches the path of the target, with any query."
        },
        "sessions": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/WebSocketSession"
          },
          "description": "The scripts of the connections, in their order. The server gives the last script again after the end of the list."
        }
      },
      "required": [
        "path",
        "sessions"
      ]
    },
    "WebSocketSession": {
      "type": "object",
      "properties": {
        "handshake": {
          "$ref": "#/$defs/WebSocketHandshake",
          "description": "The reply to the handshake. The default is a reply of 101 with the right accept value."
        },
        "steps": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/WebSocketStep"
          },
          "description": "The steps of the server after the handshake, in order. After the last step, the server keeps the connection open."
        },
        "answerPing": {
          "type": "boolean",
          "description": "The server sends a pong with the payload of each ping of the client. The default is `true`."
        },
        "answerClose": {
          "type": "boolean",
          "description": "The server answers a close frame of the client with a close frame with the same code, and then closes the TCP connection. The default is `true`. With `false`, the server records the close frame and does nothing."
        }
      }
    },
    "WebSocketStep": {
      "anyOf": [
        {
          "$ref": "#/$defs/CloseStep"
        },
        {
          "$ref": "#/$defs/DestroyStep"
        },
        {
          "$ref": "#/$defs/EndStep"
        },
        {
          "$ref": "#/$defs/RawStep"
        },
        {
          "$ref": "#/$defs/ReceiveStep"
        },
        {
          "$ref": "#/$defs/SendStep"
        }
      ]
    }
  },
  "procedures": [
    {
      "name": "checkScriptedReply",
      "path": [
        "testkit",
        "http",
        "checkScriptedReply"
      ],
      "description": "This function gives each problem of one reply. An empty list means that the reply is valid.",
      "params": [
        "reply"
      ],
      "input": {
        "type": "object",
        "properties": {
          "reply": {
            "$ref": "#/$defs/ScriptedReply"
          }
        },
        "required": [
          "reply"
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
      "name": "checkScriptedServer",
      "path": [
        "testkit",
        "http",
        "checkScriptedServer"
      ],
      "description": "This function gives each problem of the options of a scripted server. An empty list means that the options are valid.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "type": "object",
            "properties": {
              "routes": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/ScriptedRoute"
                }
              },
              "unmatched": {
                "$ref": "#/$defs/ScriptedReply",
                "description": "The reply to a request that no route matches. The default is the status 404 with no body."
              },
              "listen": {
                "type": "object",
                "properties": {
                  "host": {
                    "type": "string"
                  },
                  "port": {
                    "type": "number"
                  }
                },
                "description": "The address of the server. The default is `127.0.0.1`, with a free port."
              },
              "webSockets": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/WebSocketRoute"
                },
                "description": "The WebSocket routes. An upgrade request to `websocket` gets the sessions of the first route that matches it. These routes need the optional peer `@mark1russell7/rigor-proxy`. Without them, the server does not accept an upgrade."
              }
            },
            "required": [
              "routes"
            ],
            "additionalProperties": false,
            "description": "The procedure does not take options.ledger: it is not JSON."
          }
        },
        "required": [
          "options"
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
        "options.ledger"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkWebSocketHandshake",
      "path": [
        "testkit",
        "http",
        "checkWebSocketHandshake"
      ],
      "description": "This function gives each problem of the reply to a handshake. An empty list means that the reply is valid.",
      "params": [
        "handshake"
      ],
      "input": {
        "type": "object",
        "properties": {
          "handshake": {
            "$ref": "#/$defs/WebSocketHandshake"
          }
        },
        "required": [
          "handshake"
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
      "name": "checkWebSocketRoutes",
      "path": [
        "testkit",
        "http",
        "checkWebSocketRoutes"
      ],
      "description": "This function gives each problem of a list of WebSocket routes. An empty list means that the routes are valid.",
      "params": [
        "routes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "routes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/WebSocketRoute"
            }
          }
        },
        "required": [
          "routes"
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
      "name": "checkWebSocketStep",
      "path": [
        "testkit",
        "http",
        "checkWebSocketStep"
      ],
      "description": "This function gives each problem of one step. An empty list means that the step is valid.",
      "params": [
        "step"
      ],
      "input": {
        "type": "object",
        "properties": {
          "step": {
            "$ref": "#/$defs/WebSocketStep"
          }
        },
        "required": [
          "step"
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
      "name": "connectionsOf",
      "path": [
        "testkit",
        "http",
        "connectionsOf"
      ],
      "description": "This function gives the record of each connection from a list of events, in the order of the numbers. An open connection has the byte counts 0. The function throws a `RangeError` for a list that a ledger cannot give.",
      "params": [
        "events"
      ],
      "input": {
        "type": "object",
        "properties": {
          "events": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/LedgerEvent"
            },
            "x-procedures-codec": "iterable"
          }
        },
        "required": [
          "events"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ConnectionRecord"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "messagesOf",
      "path": [
        "testkit",
        "http",
        "messagesOf"
      ],
      "description": "This function gives the messages of a list of frames: the text of each text message and the bytes of each binary message. A message joins a first frame and its continuation frames. The function skips control frames, a continuation frame with no first frame, and a message with no last frame.",
      "params": [
        "frames"
      ],
      "input": {
        "type": "object",
        "properties": {
          "frames": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "fin": {
                  "type": "boolean"
                },
                "opcode": {
                  "type": "number"
                },
                "payload": {
                  "type": "array",
                  "items": {
                    "type": "integer",
                    "minimum": 0,
                    "maximum": 255
                  },
                  "x-procedures-codec": "typed-array",
                  "x-procedures-typed-array": "Uint8Array",
                  "description": "The payload with no mask."
                }
              },
              "required": [
                "fin",
                "opcode",
                "payload"
              ]
            }
          }
        },
        "required": [
          "frames"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "array",
              "items": {
                "type": "integer",
                "minimum": 0,
                "maximum": 255
              },
              "x-procedures-codec": "typed-array",
              "x-procedures-typed-array": "Uint8Array"
            }
          ]
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "webSocketAccept",
      "path": [
        "testkit",
        "http",
        "webSocketAccept"
      ],
      "description": "This function gives the value of `sec-websocket-accept` for the value of `sec-websocket-key` (RFC 6455, section 4.2.2).",
      "params": [
        "key"
      ],
      "input": {
        "type": "object",
        "properties": {
          "key": {
            "type": "string"
          }
        },
        "required": [
          "key"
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
      "name": "createConnectionLedger",
      "reason": "output-not-json",
      "detail": "an object with the method now"
    },
    {
      "name": "nextEvent",
      "reason": "input-not-json",
      "detail": "events: AsyncIterable"
    },
    {
      "name": "quietWithin",
      "reason": "input-not-json",
      "detail": "events: AsyncIterable"
    },
    {
      "name": "startScriptedServer",
      "reason": "output-not-json",
      "detail": "an object with the method close"
    }
  ],
  "others": {
    "classes": [],
    "values": 3,
    "types": 32
  }
};
