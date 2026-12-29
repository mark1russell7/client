// The manifest of @mark1russell7/rigor-proxy 0.5.5, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/rigor-proxy",
  "version": "0.5.5",
  "entry": ".",
  "namespace": [
    "proxy"
  ],
  "$defs": {
    "HttpHead": {
      "type": "object",
      "properties": {
        "method": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The method of a request, or `null` for a response."
        },
        "status": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The status of a response, or `null` for a request."
        },
        "fields": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "type": "string"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "x-procedures-codec": "map",
          "description": "The fields, with lower-case names. Repeated fields are joined with a comma."
        }
      },
      "required": [
        "method",
        "status",
        "fields"
      ]
    },
    "WebSocketFrame": {
      "type": "object",
      "properties": {
        "fin": {
          "type": "boolean",
          "description": "This value is true for the last frame of a message."
        },
        "rsv": {
          "type": "number",
          "description": "The three bits RSV1, RSV2 and RSV3 as a number from 0 to 7. RSV1 is the bit of value 4."
        },
        "opcode": {
          "type": "number",
          "description": "The opcode, from 0 to 15."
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
          "description": "The masking key of 4 bytes, or `undefined` for a frame with no mask."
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
        "rsv",
        "opcode",
        "payload"
      ]
    },
    "WebSocketFrameInput": {
      "type": "object",
      "properties": {
        "fin": {
          "type": "boolean",
          "description": "The default is `true`."
        },
        "rsv": {
          "type": "number",
          "description": "The default is 0."
        },
        "opcode": {
          "type": "number"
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
          "description": "A masking key of 4 bytes. With no key, the frame has no mask. A client masks each frame, and a server masks no frame."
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
          "description": "The payload with no mask. The default is an empty payload."
        }
      },
      "required": [
        "opcode"
      ]
    },
    "WebSocketFrameRead": {
      "type": "object",
      "properties": {
        "frame": {
          "$ref": "#/$defs/WebSocketFrame"
        },
        "length": {
          "type": "number"
        }
      },
      "required": [
        "frame",
        "length"
      ]
    }
  },
  "procedures": [
    {
      "name": "answerBytes",
      "path": [
        "proxy",
        "answerBytes"
      ],
      "description": "This function gives the bytes of the HTTP/1.1 response of an `answer`. The status line has the reason of `REASONS`, or no reason for a status that is not in the table. The fields go in their order. Then `content-length` and `connection: close` follow. A response with the status 204 or 304 has no `content-length`.",
      "params": [
        "answer"
      ],
      "input": {
        "type": "object",
        "properties": {
          "answer": {
            "type": "object",
            "properties": {
              "status": {
                "type": "number",
                "description": "The status of the response, from 200 to 599."
              },
              "fields": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "type": "string"
                },
                "description": "The fields of the response, for example `retry-after` or `etag`. The names of `ANSWER_RESERVED_FIELDS` are not fields."
              },
              "body": {
                "type": "string",
                "description": "The body of the response, as text. The proxy writes it in UTF-8."
              }
            },
            "required": [
              "status"
            ]
          }
        },
        "required": [
          "answer"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "integer",
          "minimum": 0,
          "maximum": 255
        },
        "x-procedures-codec": "typed-array",
        "x-procedures-typed-array": "Uint8Array"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "encodeWebSocketFrame",
      "path": [
        "proxy",
        "encodeWebSocketFrame"
      ],
      "description": "This function writes one WebSocket frame, with the shortest form of the length. It throws a `RangeError` for a bad frame. The opcode is from 0 to 15, the `rsv` is from 0 to 7, and the key is 4 bytes.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/WebSocketFrameInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "integer",
          "minimum": 0,
          "maximum": 255
        },
        "x-procedures-codec": "typed-array",
        "x-procedures-typed-array": "Uint8Array"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readHttpHead",
      "path": [
        "proxy",
        "readHttpHead"
      ],
      "description": "This function reads the start line and the fields of an HTTP/1.1 head. It gives `undefined` for a head that it cannot read.",
      "params": [
        "head"
      ],
      "input": {
        "type": "object",
        "properties": {
          "head": {
            "type": "array",
            "items": {
              "type": "integer",
              "minimum": 0,
              "maximum": 255
            },
            "x-procedures-codec": "typed-array",
            "x-procedures-typed-array": "Uint8Array"
          }
        },
        "required": [
          "head"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/HttpHead"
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
      "name": "readWebSocketFrame",
      "path": [
        "proxy",
        "readWebSocketFrame"
      ],
      "description": "This function reads the WebSocket frame at the start of the bytes. It gives `undefined` when the bytes do not hold the whole frame yet, and `null` for a length that is not a safe integer. The function examines no rule of the protocol. Thus a reserved opcode, a bit RSV or a fragment of a control frame comes back as it is.",
      "params": [
        "bytes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "bytes": {
            "type": "array",
            "items": {
              "type": "integer",
              "minimum": 0,
              "maximum": 255
            },
            "x-procedures-codec": "typed-array",
            "x-procedures-typed-array": "Uint8Array"
          }
        },
        "required": [
          "bytes"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "$ref": "#/$defs/WebSocketFrameRead"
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
      "name": "splitBytes",
      "path": [
        "proxy",
        "splitBytes"
      ],
      "description": "This function cuts bytes into `pieces` parts of near the same length. Each part has one byte or more.",
      "params": [
        "bytes",
        "pieces"
      ],
      "input": {
        "type": "object",
        "properties": {
          "bytes": {
            "type": "array",
            "items": {
              "type": "integer",
              "minimum": 0,
              "maximum": 255
            },
            "x-procedures-codec": "typed-array",
            "x-procedures-typed-array": "Uint8Array"
          },
          "pieces": {
            "type": "number"
          }
        },
        "required": [
          "bytes",
          "pieces"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "items": {
            "type": "integer",
            "minimum": 0,
            "maximum": 255
          },
          "x-procedures-codec": "typed-array",
          "x-procedures-typed-array": "Uint8Array"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "webSocketFrameLength",
      "path": [
        "proxy",
        "webSocketFrameLength"
      ],
      "description": "This function gives the length of the WebSocket frame (RFC 6455, section 5.2) at the start of the bytes. It gives `undefined` when the bytes do not hold the whole header yet, and `null` for a length that is not a safe integer.",
      "params": [
        "bytes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "bytes": {
            "type": "array",
            "items": {
              "type": "integer",
              "minimum": 0,
              "maximum": 255
            },
            "x-procedures-codec": "typed-array",
            "x-procedures-typed-array": "Uint8Array"
          }
        },
        "required": [
          "bytes"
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
    }
  ],
  "exempt": [
    {
      "name": "applierOf",
      "reason": "output-not-json",
      "detail": "an object with the method push"
    },
    {
      "name": "chunkFramer",
      "reason": "output-not-json",
      "detail": "an object with the method push"
    },
    {
      "name": "connectionOf",
      "reason": "output-not-json",
      "detail": "an object with the method read"
    },
    {
      "name": "frameLinkOf",
      "reason": "input-not-json",
      "detail": "options.clock: an object with the method now"
    },
    {
      "name": "httpFramers",
      "reason": "output-not-json",
      "detail": "up: an object with the method push"
    },
    {
      "name": "resetSocket",
      "reason": "overlay",
      "detail": "Its input is a socket of Node.js, and no procedure opens one."
    },
    {
      "name": "startFaultProxy",
      "reason": "output-not-json",
      "detail": "an object with the method close"
    },
    {
      "name": "tcpFramers",
      "reason": "output-not-json",
      "detail": "up: an object with the method push"
    },
    {
      "name": "webSocketFramer",
      "reason": "output-not-json",
      "detail": "an object with the method push"
    }
  ],
  "others": {
    "classes": [],
    "values": 2,
    "types": 22
  }
};
