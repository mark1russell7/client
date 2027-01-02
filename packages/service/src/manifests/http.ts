// The manifest of @mark1russell7/service 0.15.8, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/service",
  "version": "0.15.8",
  "entry": "./http",
  "namespace": [
    "service",
    "http"
  ],
  "$defs": {
    "CapacityRefused": {
      "type": "object",
      "properties": {
        "allowed": {
          "const": false
        },
        "cause": {
          "const": "capacity"
        },
        "units": {
          "type": "number"
        },
        "capacity": {
          "type": "number"
        }
      },
      "required": [
        "allowed",
        "cause",
        "units",
        "capacity"
      ]
    },
    "OutcomeResponse": {
      "type": "object",
      "properties": {
        "status": {
          "type": "number"
        },
        "headers": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          }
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
            }
          ]
        }
      },
      "required": [
        "status",
        "headers",
        "body"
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
    "Refused": {
      "anyOf": [
        {
          "$ref": "#/$defs/CapacityRefused"
        },
        {
          "$ref": "#/$defs/WaitRefused"
        }
      ]
    },
    "RequestEnd": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "cut"
            },
            "status": {
              "enum": [
                null,
                500,
                503
              ]
            },
            "retryable": {
              "type": "boolean"
            },
            "cause": {
              "type": "string"
            },
            "delivered": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "status",
            "retryable",
            "cause",
            "delivered"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "done"
            },
            "delivered": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "delivered"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "failed"
            },
            "error": {},
            "delivered": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "delivered"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "refused"
            },
            "status": {
              "const": 503
            },
            "retryable": {
              "const": true
            },
            "cause": {
              "type": "string"
            },
            "delivered": {
              "const": 0
            }
          },
          "required": [
            "kind",
            "status",
            "retryable",
            "cause",
            "delivered"
          ]
        }
      ]
    },
    "ResponsePart": {
      "type": "object",
      "properties": {
        "status": {
          "type": "number"
        },
        "headers": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          }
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
            }
          ]
        }
      }
    },
    "WaitCause": {
      "enum": [
        "cap",
        "limit",
        "store"
      ]
    },
    "WaitRefused": {
      "type": "object",
      "properties": {
        "allowed": {
          "const": false
        },
        "cause": {
          "$ref": "#/$defs/WaitCause"
        },
        "retryAfter": {
          "$ref": "#/$defs/Quantity"
        },
        "failure": {
          "type": "string",
          "description": "This text is the failure of a shared store, for the cause `store`."
        }
      },
      "required": [
        "allowed",
        "cause",
        "retryAfter"
      ]
    }
  },
  "procedures": [
    {
      "name": "endRecord",
      "path": [
        "service",
        "http",
        "endRecord"
      ],
      "description": "This function gives an end as a record for a body: its kind and the count of its items. A cut and a refusal also give their cause, and if the caller can send the request again. A failure gives no detail.",
      "params": [
        "end"
      ],
      "input": {
        "type": "object",
        "properties": {
          "end": {
            "$ref": "#/$defs/RequestEnd"
          }
        },
        "required": [
          "end"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "limitedResponse",
      "path": [
        "service",
        "http",
        "limitedResponse"
      ],
      "description": "This function gives the response of a take that a keyed limiter refused. The work did not start. - A wait refusal (`limit`, `cap` or `store`) gives 429 (RFC 6585), with `Retry-After` in whole seconds, rounded up (RFC 9110). The body tells the cause and the same whole seconds, but not the failure of a store. The caller can send the request again. - A capacity refusal gives 413 (RFC 9110) with no `Retry-After`, because no wait lets the take in. The body tells the units and the capacity, thus the caller can split the request into parts.",
      "params": [
        "refused"
      ],
      "input": {
        "type": "object",
        "properties": {
          "refused": {
            "$ref": "#/$defs/Refused"
          }
        },
        "required": [
          "refused"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/OutcomeResponse"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "outcomeResponse",
      "path": [
        "service",
        "http",
        "outcomeResponse"
      ],
      "description": "This function maps a unary request to its response, from its items and its end (S6 A12 and A13). - One value and the end `done`: 200 with the value, or the response of the `done` hook. - No value and the end `done`: 204. More than one value: 500, because the route is not a stream. - `refused`: 503. The work did not start, thus the caller can send it again. The service did not start, it stopped its intake, or a controller is not ready. - `cut`: 503 for a route whose callers can send it again (S6 A12), and 500 for each other route. - `failed`: 500 with no detail, or the response of the `failed` hook. A failure of the route is not a 503.",
      "params": [
        "items",
        "end",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "items": {
            "type": "array",
            "items": {}
          },
          "end": {
            "$ref": "#/$defs/RequestEnd"
          },
          "options": {
            "type": "object",
            "properties": {
              "keepAlive": {
                "anyOf": [
                  {
                    "type": "boolean"
                  },
                  {
                    "type": "object",
                    "description": "One call of a pure procedure, as data, for the function () => boolean.",
                    "required": [
                      "$proc"
                    ],
                    "properties": {
                      "$proc": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        },
                        "minItems": 1
                      },
                      "input": {},
                      "$when": {
                        "const": "$never"
                      }
                    },
                    "x-procedures-program": {
                      "params": [],
                      "inputs": [],
                      "output": {
                        "type": "boolean"
                      }
                    }
                  }
                ],
                "description": "This value tells if the response can keep its connection open, as `life.keepAlive()` does. False gives `Connection: close`. A function is read when the headers go."
              },
              "retryAfter": {
                "$ref": "#/$defs/Quantity",
                "description": "This time goes in the `Retry-After` of each 503, in whole seconds, rounded up. It is the knob `server_retry_after`."
              },
              "done": {
                "type": "object",
                "description": "This function gives the response of the value of a unary request. Without it, the mapping gives 200 and the value as JSON, or 204 for no value. One call of a pure procedure, as data, for the function (value: T) => ResponsePart. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
                "required": [
                  "$proc"
                ],
                "properties": {
                  "$proc": {
                    "type": "array",
                    "items": {
                      "type": "string"
                    },
                    "minItems": 1
                  },
                  "input": {},
                  "$when": {
                    "const": "$never"
                  }
                },
                "x-procedures-program": {
                  "params": [
                    "value"
                  ],
                  "inputs": [
                    {}
                  ],
                  "output": {
                    "$ref": "#/$defs/ResponsePart"
                  }
                }
              },
              "failed": {
                "type": "object",
                "description": "This function gives the response of a failure of the route before the first byte. Without it, the mapping gives 500 with no detail, because an error can hold private data. One call of a pure procedure, as data, for the function (error: unknown) => ResponsePart. It reads each parameter as {\"$ref\": \"<name>\"}: error.",
                "required": [
                  "$proc"
                ],
                "properties": {
                  "$proc": {
                    "type": "array",
                    "items": {
                      "type": "string"
                    },
                    "minItems": 1
                  },
                  "input": {},
                  "$when": {
                    "const": "$never"
                  }
                },
                "x-procedures-program": {
                  "params": [
                    "error"
                  ],
                  "inputs": [
                    {}
                  ],
                  "output": {
                    "$ref": "#/$defs/ResponsePart"
                  }
                }
              }
            },
            "required": [
              "keepAlive",
              "retryAfter"
            ],
            "additionalProperties": false,
            "description": "The procedure does not take options.stream: it is not JSON."
          }
        },
        "required": [
          "items",
          "end",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/OutcomeResponse"
      },
      "generics": [
        "T"
      ],
      "omitted": [
        "options.stream"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "pathOf",
      "path": [
        "service",
        "http",
        "pathOf"
      ],
      "description": "This function gives the path of a request target, without its query and fragment.",
      "params": [
        "url"
      ],
      "input": {
        "type": "object",
        "properties": {
          "url": {
            "type": "string"
          }
        },
        "required": [
          "url"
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
      "name": "handle",
      "reason": "function-parameter",
      "detail": "work: HandledWork<T>"
    },
    {
      "name": "httpTransport",
      "reason": "input-not-json",
      "detail": "edge: an instance of the class Server"
    },
    {
      "name": "probeHandler",
      "reason": "function-parameter",
      "detail": "health: () => Health | null | undefined"
    },
    {
      "name": "probeResponse",
      "reason": "overlay",
      "detail": "It takes the health of a running service, an object with methods."
    },
    {
      "name": "probeServer",
      "reason": "output-not-json",
      "detail": "server: an instance of the class Server"
    },
    {
      "name": "writeOutcome",
      "reason": "input-not-json",
      "detail": "stream: an object with the method collect"
    }
  ],
  "others": {
    "classes": [],
    "values": 3,
    "types": 27
  }
};
