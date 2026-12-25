// The manifest of @mark1russell7/service 0.15.2, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/service",
  "version": "0.15.2",
  "entry": "./browser",
  "namespace": [
    "service",
    "browser"
  ],
  "$defs": {
    "BrowserHttpKnobs": {
      "type": "object",
      "properties": {
        "request_timeout": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds each call: from its start until the end of the body of its response."
        },
        "close_bound": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds the close of the client: the wait for the calls in flight, then the abort of each one."
        }
      },
      "required": [
        "request_timeout",
        "close_bound"
      ]
    },
    "BrowserHttpSpec": {
      "type": "object",
      "properties": {
        "origin": {
          "type": "string",
          "description": "This text is the origin of the server, for example `https://api.example.com`."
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
          "description": "This identifier is the component in the corpus, or null."
        },
        "knobs": {
          "$ref": "#/$defs/BrowserHttpKnobs"
        },
        "check": {
          "$ref": "#/$defs/CheckRequest",
          "description": "This request is the request of the round-trip check, and of the first request at the connect. `fetch` cannot send `OPTIONS *`, thus the spec gives it."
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
        "origin",
        "system",
        "knobs",
        "check"
      ]
    },
    "BrowserWsKnobs": {
      "type": "object",
      "properties": {
        "connect_bound": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds the open of a connection."
        },
        "request_timeout": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds each request until its reply."
        },
        "close_bound": {
          "$ref": "#/$defs/Quantity",
          "description": "This time bounds the close: the calls in flight, then the close handshake."
        },
        "retry_base": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the first delay before a new try to connect. The delay doubles after each try."
        },
        "retry_cap": {
          "$ref": "#/$defs/Quantity",
          "description": "This time is the most that one delay can be, before its jitter."
        }
      },
      "required": [
        "connect_bound",
        "request_timeout",
        "close_bound",
        "retry_base",
        "retry_cap"
      ]
    },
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
      "name": "browserHttpMeetings",
      "path": [
        "service",
        "browser",
        "browserHttpMeetings"
      ],
      "description": "This function gives the manifestations that a client over `fetch` can meet. A page does not see an idle connection, thus each detector is for a call in flight.",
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
            "type": "object",
            "properties": {
              "request_timeout": {
                "$ref": "#/$defs/Quantity",
                "description": "This time bounds each call: from its start until the end of the body of its response. It also bounds the wait for a socket. The wrapper has this timer, because the agent has none."
              }
            },
            "required": [
              "request_timeout"
            ]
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
      "name": "browserHttpProblems",
      "path": [
        "service",
        "browser",
        "browserHttpProblems"
      ],
      "description": "This function gives the problems of a spec for a page.",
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
            "$ref": "#/$defs/BrowserHttpSpec"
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
    },
    {
      "name": "browserWsMeetings",
      "path": [
        "service",
        "browser",
        "browserWsMeetings"
      ],
      "description": "This function gives the manifestations that a WebSocket client in a page can meet. No detector finds a silent peer of an idle connection.",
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
            "type": "object",
            "properties": {
              "request_timeout": {
                "$ref": "#/$defs/Quantity",
                "description": "This time bounds each call: a request until its reply, and a ping until its pong. The wrapper has this timer, because ws has none."
              }
            },
            "required": [
              "request_timeout"
            ]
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
      "name": "browserWsProblems",
      "path": [
        "service",
        "browser",
        "browserWsProblems"
      ],
      "description": "This function gives the problems of a spec for a page.",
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
            "type": "object",
            "properties": {
              "url": {
                "type": "string",
                "description": "This address is the address of the server, for example `wss://api.example.com/feed`."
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
                "description": "This identifier is the component in the corpus, or null."
              },
              "knobs": {
                "$ref": "#/$defs/BrowserWsKnobs"
              },
              "protocols": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "description": "These names are the subprotocols that the client offers."
              },
              "operations": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "$ref": "#/$defs/Operation"
                },
                "description": "These operations are the calls of the service, by name, with their idempotency."
              }
            },
            "required": [
              "url",
              "system",
              "knobs"
            ],
            "additionalProperties": false,
            "description": "The procedure does not take spec.replies: it is not JSON."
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
      "omitted": [
        "spec.replies"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "beacon",
      "reason": "overlay",
      "detail": "It needs `navigator.sendBeacon` of a page that closes. The process of a procedure has no such page."
    },
    {
      "name": "browserHttpClient",
      "reason": "output-not-json",
      "detail": "transport: an object with the method take"
    },
    {
      "name": "browserWs",
      "reason": "output-not-json",
      "detail": "the function that it gives: options.options.lookup: PathLookup"
    },
    {
      "name": "browserWsClient",
      "reason": "output-not-json",
      "detail": "transport: an object with the method take"
    },
    {
      "name": "fetchAgent",
      "reason": "output-not-json",
      "detail": "the function that it gives: the parameter options, which has the name of a parameter of the function"
    },
    {
      "name": "pageProcess",
      "reason": "input-not-json",
      "detail": "lifecycle: an object with the method getState"
    },
    {
      "name": "pageRuns",
      "reason": "input-not-json",
      "detail": "lifecycle: an object with the method getState"
    }
  ],
  "others": {
    "classes": [],
    "values": 1,
    "types": 43
  }
};
