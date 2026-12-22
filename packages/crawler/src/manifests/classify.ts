// The manifest of polite-crawler 0.7.14, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "polite-crawler",
  "version": "0.7.14",
  "entry": "./classify",
  "namespace": [
    "crawler",
    "classify"
  ],
  "$defs": {
    "Classified": {
      "type": "object",
      "properties": {
        "outcome": {
          "$ref": "#/$defs/Outcome"
        },
        "retryAfterMs": {
          "type": "number",
          "description": "This value is the wait that the server asked for, when it asked for one."
        },
        "note": {
          "type": "string"
        }
      },
      "required": [
        "outcome"
      ]
    },
    "Outcome": {
      "enum": [
        "blocked",
        "challenge",
        "error",
        "not-found",
        "not-modified",
        "ok",
        "payment-required",
        "rate-limited",
        "redirect",
        "unavailable"
      ]
    }
  },
  "procedures": [
    {
      "name": "classify",
      "path": [
        "crawler",
        "classify",
        "classify"
      ],
      "params": [
        "status",
        "header",
        "now"
      ],
      "input": {
        "type": "object",
        "properties": {
          "status": {
            "type": "number"
          },
          "header": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (name: string) => string | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: name.",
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
                "name"
              ],
              "inputs": [
                {
                  "type": "string"
                }
              ],
              "output": {
                "type": "string"
              },
              "undefinedForNull": true
            }
          },
          "now": {
            "type": "number"
          }
        },
        "required": [
          "status",
          "header",
          "now"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Classified"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "isClientError",
      "path": [
        "crawler",
        "classify",
        "isClientError"
      ],
      "description": "This function tells if a status is a client error with no meaning for the host. Such a status is a 4xx other than 401, 402, 403, 404, 408, 410 and 429. The request was wrong, and a different request can succeed. Thus the failure count of the host does not change.",
      "params": [
        "status"
      ],
      "input": {
        "type": "object",
        "properties": {
          "status": {
            "type": "number"
          }
        },
        "required": [
          "status"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseHttpDate",
      "path": [
        "crawler",
        "classify",
        "parseHttpDate"
      ],
      "description": "This function reads an HTTP date in the three forms of RFC 9110 §5.6.7: the IMF-fixdate, the RFC 850 form and the asctime form. It gives milliseconds since the epoch, or no value for a text in a different form. It does not use `Date.parse`, which reads many texts that are not dates.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "type": "string"
          }
        },
        "required": [
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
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
    },
    {
      "name": "parseRetryAfter",
      "path": [
        "crawler",
        "classify",
        "parseRetryAfter"
      ],
      "description": "Retry-After is either delta-seconds or an HTTP date (RFC 9110 §10.2.3). The function reads only these two forms. A different text, for example `1.5` or `-5`, gives no value, so the backoff applies.",
      "params": [
        "value",
        "now"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "type": "string"
          },
          "now": {
            "type": "number"
          }
        },
        "required": [
          "value",
          "now"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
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
  "exempt": [],
  "others": {
    "classes": [],
    "values": 1,
    "types": 2
  }
};
