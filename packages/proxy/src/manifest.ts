// The manifest of @mark1russell7/rigor-proxy 0.5.3, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/rigor-proxy",
  "version": "0.5.3",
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
    }
  },
  "procedures": [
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
            "additionalProperties": false,
            "description": "The input of answerBytes: the procedure makes the Uint8Array<ArrayBufferLike> with answerBytes(answer) before the call.",
            "x-procedures-construct": {
              "function": "answerBytes",
              "params": [
                "answer"
              ]
            }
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
            "additionalProperties": false,
            "description": "The input of answerBytes: the procedure makes the Uint8Array<ArrayBufferLike> with answerBytes(answer) before the call.",
            "x-procedures-construct": {
              "function": "answerBytes",
              "params": [
                "answer"
              ]
            }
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
      "name": "answerBytes",
      "reason": "output-not-json",
      "detail": "Uint8Array"
    },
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
      "name": "encodeWebSocketFrame",
      "reason": "input-not-json",
      "detail": "input.mask: Uint8Array"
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
      "name": "readWebSocketFrame",
      "reason": "output-not-json",
      "detail": "frame.mask: Uint8Array"
    },
    {
      "name": "splitBytes",
      "reason": "output-not-json",
      "detail": "Uint8Array"
    },
    {
      "name": "startFaultProxy",
      "reason": "function-parameter",
      "detail": "options.framers: () => FramerPair"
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
