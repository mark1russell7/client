// The manifest of polite-crawler 0.8.8, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "polite-crawler",
  "version": "0.8.8",
  "entry": "./api",
  "namespace": [
    "crawler",
    "api"
  ],
  "$defs": {
    "HostCounts": {
      "type": "object",
      "properties": {
        "failures": {
          "type": "number",
          "description": "This value counts errors and requests with no answer. At the limit of the policy, the host stops."
        },
        "waits": {
          "type": "number",
          "description": "This value counts the requests to wait (429, 502, 503, 504). It sets the backoff and does not stop the host."
        }
      },
      "required": [
        "failures",
        "waits"
      ]
    },
    "HostReaction": {
      "type": "object",
      "properties": {
        "restMs": {
          "type": "number",
          "description": "This value is the rest of the host before its next request, in milliseconds."
        },
        "longer": {
          "enum": [
            "backoff",
            "retry-after"
          ],
          "description": "This value tells why the rest is longer than the rest of `restAfter`: a backoff, or the `Retry-After` of the server. A longer rest parks the host."
        },
        "stop": {
          "$ref": "#/$defs/HostStop",
          "description": "This value is the stop of the host, when the answer stops it."
        }
      },
      "required": [
        "restMs"
      ]
    },
    "HostResult": {
      "enum": [
        "failure",
        "neutral",
        "success",
        "wait"
      ]
    },
    "HostStop": {
      "type": "object",
      "properties": {
        "until": {
          "type": "number",
          "description": "This value is the end of the stop, in milliseconds since the epoch. `Infinity` is a stop with no end."
        },
        "reason": {
          "type": "string"
        }
      },
      "required": [
        "until",
        "reason"
      ]
    },
    "Kept": {
      "type": "object",
      "properties": {
        "etag": {
          "type": "string",
          "description": "This value is the `ETag` header of the answer, when it had one."
        },
        "lastModified": {
          "type": "string",
          "description": "This value is the `Last-Modified` header of the answer, when it had one."
        },
        "status": {
          "type": "number",
          "description": "This value is the status of the answer: 200, 203 or 204 (`KEPT_STATUSES`)."
        },
        "headers": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "These values are the headers that the store keeps, by name in lowercase."
        },
        "body": {
          "type": "string",
          "description": "This value is the body of the answer, as text."
        }
      },
      "required": [
        "status",
        "headers",
        "body"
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
    },
    "OutcomeFacts": {
      "type": "object",
      "properties": {
        "outcome": {
          "$ref": "#/$defs/Outcome",
          "description": "This value is the outcome of the answer."
        },
        "status": {
          "type": "number",
          "description": "This value is the status of the answer. The value 0 is a request with no answer."
        },
        "retryAfterMs": {
          "type": "number",
          "description": "This value is the wait that the server asked for (`Retry-After`)."
        },
        "spare": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "A refusal (`blocked`) with one of these statuses does not stop the host. The crawler spares 401 and 403 for robots.txt (RFC 9309). An API client spares a 401 before it gets a new token."
        },
        "result": {
          "enum": [
            "failure",
            "neutral",
            "success",
            "wait"
          ],
          "description": "This result replaces the result of the outcome, and the host gets only its rest. A cancelled request is `neutral`."
        }
      },
      "required": [
        "outcome",
        "status"
      ]
    },
    "PolitenessPolicy": {
      "type": "object",
      "properties": {
        "pageIntervalMs": {
          "type": "number",
          "description": "This value is the shortest rest of a host between two page requests. The default is 3 seconds."
        },
        "apiIntervalMs": {
          "type": "number",
          "description": "This value is the shortest rest of a host between two API requests. The default is 1 second."
        },
        "renderIntervalMs": {
          "type": "number",
          "description": "This value is the shortest rest of a host after a render. The default is 5 seconds."
        },
        "elapsedFactor": {
          "type": "number",
          "description": "After a page, the host rests this number of times the duration of the request. The default is 5."
        },
        "elapsedCapMs": {
          "type": "number",
          "description": "This value is the maximum of the rest that comes from the duration. The default is 30 seconds."
        },
        "crawlDelayCapMs": {
          "type": "number",
          "description": "This value is the maximum `crawl-delay` that the crawler obeys. The default is 60 seconds."
        },
        "maxRedirects": {
          "type": "number",
          "description": "This value is the maximum number of redirects for one fetch. The default is 5."
        },
        "maxBytes": {
          "type": "number",
          "description": "This value is the maximum size of a body after decompression. The default is 5 MiB."
        },
        "requestTimeoutMs": {
          "type": "number",
          "description": "This value is the deadline of one request, the body included. The default is 90 seconds."
        },
        "renderTimeoutMs": {
          "type": "number",
          "description": "This value is the deadline of one render. The default is 20 seconds."
        },
        "maxFailures": {
          "type": "number",
          "description": "After this number of failures in sequence, the host stops. The default is 5."
        },
        "failureStopMs": {
          "type": "number",
          "description": "This value is the stop after too many failures. The default is 1 hour."
        },
        "blockedStopMs": {
          "type": "number",
          "description": "This value is the stop after a 401 or a 403. The default is 1 hour."
        },
        "challengeStopMs": {
          "type": "number",
          "description": "This value is the stop after a bot challenge. The default is 24 hours."
        },
        "paymentStopMs": {
          "type": "number",
          "description": "This value is the stop after a 402. The default is 24 hours."
        },
        "maxRetryAfterMs": {
          "type": "number",
          "description": "The crawler obeys a `Retry-After` up to this value. A longer wait stops the host for that time. The default is 1 hour."
        },
        "backoffBaseMs": {
          "type": "number",
          "description": "This value is the first step of the backoff after an error or a request to wait. The default is 5 seconds."
        },
        "backoffCapMs": {
          "type": "number",
          "description": "This value is the maximum step of the backoff. The default is 300 seconds."
        },
        "robotsTtlMs": {
          "type": "number",
          "description": "The crawler keeps a robots.txt for this time. The default is 24 hours."
        },
        "robotsRetryMs": {
          "type": "number",
          "description": "The crawler keeps an unreachable robots.txt verdict for this time first, with a backoff. The default is 5 minutes."
        },
        "robotsRetryCapMs": {
          "type": "number",
          "description": "This value is the maximum time for an unreachable robots.txt verdict. The default is 1 hour."
        },
        "robotsStaleMs": {
          "type": "number",
          "description": "A stored robots.txt younger than this age replaces a robots.txt that the crawler cannot read. The default is 30 days."
        },
        "heuristicFreshnessCapMs": {
          "type": "number",
          "description": "This value is the maximum freshness that the crawler gives a response with no freshness of its own. The default is 24 hours."
        }
      },
      "required": [
        "pageIntervalMs",
        "apiIntervalMs",
        "renderIntervalMs",
        "elapsedFactor",
        "elapsedCapMs",
        "crawlDelayCapMs",
        "maxRedirects",
        "maxBytes",
        "requestTimeoutMs",
        "renderTimeoutMs",
        "maxFailures",
        "failureStopMs",
        "blockedStopMs",
        "challengeStopMs",
        "paymentStopMs",
        "maxRetryAfterMs",
        "backoffBaseMs",
        "backoffCapMs",
        "robotsTtlMs",
        "robotsRetryMs",
        "robotsRetryCapMs",
        "robotsStaleMs",
        "heuristicFreshnessCapMs"
      ]
    },
    "QuotaHeaders": {
      "type": "object",
      "properties": {
        "remaining": {
          "type": "string",
          "description": "This header has the count of units that the provider gives before its reset, for example `x-ratelimit-remaining`."
        },
        "resetAt": {
          "type": "string",
          "description": "This header has the time of the reset, for example `x-ratelimit-reset`. The function reads its form from its size. A value under 10^9 is the seconds until the reset, as `RateLimit-Reset` of the IETF draft gives them. A value from 10^9 to under 10^11 is seconds since the epoch. A value from 10^11 is milliseconds since the epoch."
        },
        "resetAfter": {
          "type": "string",
          "description": "This header has the seconds until the reset, or the HTTP date of the reset, as `retry-after` gives them. When it has a value that the function can read, the function does not read `resetAt`."
        }
      }
    },
    "QuotaReading": {
      "type": "object",
      "properties": {
        "remaining": {
          "type": "number",
          "description": "This value is the count of units that the provider gives before its next reset."
        },
        "resetAt": {
          "type": "number",
          "description": "This value is the time of the next reset of the provider, in milliseconds since the epoch. When `remaining` is 0 or is not there, the gate refuses each call until this time."
        }
      }
    },
    "ReactionContext": {
      "type": "object",
      "properties": {
        "policy": {
          "$ref": "#/$defs/PolitenessPolicy",
          "description": "This value is the policy of the host."
        },
        "now": {
          "type": "number",
          "description": "This value is the time of the answer, in milliseconds since the epoch."
        },
        "restMs": {
          "type": "number",
          "description": "This value is the rest of the host that `restAfter` gives for the request."
        },
        "random": {
          "type": "object",
          "description": "This function gives a number in [0, 1) for the jitter of a backoff. One call of a pure procedure, as data, for the function () => number.",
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
              "type": "number"
            }
          }
        }
      },
      "required": [
        "policy",
        "now",
        "restMs",
        "random"
      ]
    },
    "Reply": {
      "type": "object",
      "properties": {
        "status": {
          "type": "number"
        },
        "statusText": {
          "type": "string",
          "description": "This value is the reason phrase of the status line. HTTP/2 has no reason phrase, so it can be empty."
        },
        "headers": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "These are the headers of the answer. Each name is in lowercase."
        },
        "body": {
          "type": "string",
          "description": "This value is the body as text. It is empty when the exchange reads `bytes`."
        },
        "bytes": {
          "type": "array",
          "items": {
            "type": "integer",
            "minimum": 0,
            "maximum": 255
          },
          "x-procedures-codec": "typed-array",
          "x-procedures-typed-array": "Uint8Array",
          "description": "This value is the body as bytes, when the exchange reads `bytes`."
        }
      },
      "required": [
        "status",
        "statusText",
        "headers",
        "body"
      ]
    }
  },
  "procedures": [
    {
      "name": "freshUntil",
      "path": [
        "crawler",
        "api",
        "freshUntil"
      ],
      "description": "This function gives the end of the freshness of an HTTP response, as RFC 9111 §4.2 calculates it. A client that keeps the answers of `poll` and `send` asks again at that time.",
      "params": [
        "header",
        "status",
        "fetchedAt",
        "lastModified",
        "capMs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "header": {
            "type": "object",
            "description": "This function gives the value of one header. Each name is in lowercase. One call of a pure procedure, as data, for the function (name: string) => string | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: name.",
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
          "status": {
            "type": "number",
            "description": "This value is the status of the response."
          },
          "fetchedAt": {
            "type": "number",
            "description": "This value is the time of the response, in milliseconds since the epoch."
          },
          "lastModified": {
            "type": "string",
            "description": "This value is the `Last-Modified` header of the response, or undefined."
          },
          "capMs": {
            "type": "number",
            "description": "This value is the maximum of the heuristic freshness, in milliseconds."
          }
        },
        "required": [
          "header",
          "status",
          "fetchedAt",
          "lastModified",
          "capMs"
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
      "name": "hasValidator",
      "path": [
        "crawler",
        "api",
        "hasValidator"
      ],
      "description": "This function tells if the headers of a request make it conditional or partial on their own: `If-None-Match`, `If-Modified-Since`, `If-Match`, `If-Unmodified-Since`, `If-Range` or `Range`. The client of such a request reads the answer itself, so a store does not answer for it.",
      "params": [
        "headers"
      ],
      "input": {
        "type": "object",
        "properties": {
          "headers": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "string"
            }
          }
        },
        "required": [
          "headers"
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
      "name": "isApiError",
      "path": [
        "crawler",
        "api",
        "isApiError"
      ],
      "description": "This function tells if a value is an error of `polite-crawler/api`: an `ApiError`, or a `QuotaError` or a `BodyLimitError`, which extend it. The error can come from this copy of the package or from another copy, of this version or of an earlier one. `instanceof` is false across two copies, so the function also accepts an `Error` with one of their names. Thus it also accepts an error of a different library with one of these names. Use it on the errors of a call through `polite-crawler/api`.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {}
        },
        "required": [
          "value"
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
      "name": "isQuotaError",
      "path": [
        "crawler",
        "api",
        "isQuotaError"
      ],
      "description": "This function tells if a value is a `QuotaError`. The error can come from this copy of the package or from another copy, of this version or of an earlier one. `instanceof` is false across two copies. So the function also accepts an `Error` named `QuotaError`, with a string `key` and a finite number `resetAt`. A package that gets a transport of `withQuota` uses it to tell a refusal of the quota from another failure. That package needs no dependency on this package.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {}
        },
        "required": [
          "value"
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
      "name": "isTextType",
      "path": [
        "crawler",
        "api",
        "isTextType"
      ],
      "description": "This function tells if a body of a media type is text in UTF-8. That is a text, JSON or XML type with no charset or with the charset UTF-8. A store keeps only such a body, because `text()` of `fetch` reads a body as UTF-8.",
      "params": [
        "contentType"
      ],
      "input": {
        "type": "object",
        "properties": {
          "contentType": {
            "type": "string"
          }
        },
        "required": [
          "contentType"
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
      "name": "keptKey",
      "path": [
        "crawler",
        "api",
        "keptKey"
      ],
      "description": "This function gives the key of a request in a store: its `accept` header and its URL. A different `accept` header can give a different body, so it gets a different key.",
      "params": [
        "url",
        "headers"
      ],
      "input": {
        "type": "object",
        "properties": {
          "url": {
            "type": "string"
          },
          "headers": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "string"
            }
          }
        },
        "required": [
          "url",
          "headers"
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
      "name": "keptRequestHeaders",
      "path": [
        "crawler",
        "api",
        "keptRequestHeaders"
      ],
      "description": "This function gives the headers of a conditional request: the headers of the request, and the validators of the kept answer. `If-None-Match` sends its ETag, and `If-Modified-Since` sends its date. The function adds no header to a request that has a validator of its own.",
      "params": [
        "kept",
        "headers"
      ],
      "input": {
        "type": "object",
        "properties": {
          "kept": {
            "$ref": "#/$defs/Kept"
          },
          "headers": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "string"
            }
          }
        },
        "required": [
          "kept",
          "headers"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "string"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "outcomeResult",
      "path": [
        "crawler",
        "api",
        "outcomeResult"
      ],
      "description": "This function tells how one answer changes the counts of its host. Give the result to `HostStateStore.record`. These are the rules:",
      "params": [
        "facts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "facts": {
            "$ref": "#/$defs/OutcomeFacts"
          }
        },
        "required": [
          "facts"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/HostResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "payloadHash",
      "path": [
        "crawler",
        "api",
        "payloadHash"
      ],
      "description": "This function gives the SHA-256 of a body in lowercase hex, for the field `payloadHash` of `signSigV4`. A string body is encoded as UTF-8.",
      "params": [
        "body"
      ],
      "input": {
        "type": "object",
        "properties": {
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
          "body"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "string"
      },
      "async": true,
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "reactToOutcome",
      "path": [
        "crawler",
        "api",
        "reactToOutcome"
      ],
      "description": "This function gives the reaction of a host to one answer, with the counts that `record` gave for the result of `outcomeResult`. The `Crawler` and the send of `polite-crawler/api` use it. These are the rules, with the times of the policy:",
      "params": [
        "facts",
        "counts",
        "context"
      ],
      "input": {
        "type": "object",
        "properties": {
          "facts": {
            "$ref": "#/$defs/OutcomeFacts"
          },
          "counts": {
            "$ref": "#/$defs/HostCounts"
          },
          "context": {
            "$ref": "#/$defs/ReactionContext"
          }
        },
        "required": [
          "facts",
          "counts",
          "context"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/HostReaction"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readKept",
      "path": [
        "crawler",
        "api",
        "readKept"
      ],
      "description": "This function reads the entries of a store from data, for example from the JSON of the `used` entries of an earlier run. It keeps each entry with a correct shape and drops each other entry. Thus damaged data gives fewer kept answers and no error.",
      "params": [
        "data"
      ],
      "input": {
        "type": "object",
        "properties": {
          "data": {}
        },
        "required": [
          "data"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "prefixItems": [
            {
              "type": "string"
            },
            {
              "$ref": "#/$defs/Kept"
            }
          ],
          "minItems": 2,
          "maxItems": 2
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readQuotaHeaders",
      "path": [
        "crawler",
        "api",
        "readQuotaHeaders"
      ],
      "description": "This function reads the count of a provider from the headers of an answer. `get` gives the value of one header, for example `(name) => response.headers.get(name)` for a `fetch` answer, or `(name) => reply.headers[name]` for a `Reply`. A value that is not a number is not read. A value of `resetAfter` can also be an HTTP date, as in `Retry-After`. The value of `resetAt` can be in each of three forms, which the function tells apart by their size.",
      "params": [
        "get",
        "names",
        "now"
      ],
      "input": {
        "type": "object",
        "properties": {
          "get": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (name: string) => string | null | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: name.",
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
                "anyOf": [
                  {
                    "type": "null"
                  },
                  {
                    "type": "string"
                  }
                ]
              }
            }
          },
          "names": {
            "$ref": "#/$defs/QuotaHeaders"
          },
          "now": {
            "type": "number"
          }
        },
        "required": [
          "get",
          "names",
          "now"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/QuotaReading"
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
      "name": "sigV4Encode",
      "path": [
        "crawler",
        "api",
        "sigV4Encode"
      ],
      "description": "This function encodes a text as RFC 3986 tells, as SigV4 needs it. Only the unreserved characters (`A-Z`, `a-z`, `0-9`, `-`, `.`, `_`, `~`) stay as they are. Each other byte of the UTF-8 gives `%XX` in uppercase hex.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          }
        },
        "required": [
          "text"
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
      "name": "statusLine",
      "path": [
        "crawler",
        "api",
        "statusLine"
      ],
      "description": "This function gives the status line of an answer for a message, with no control character.",
      "params": [
        "reply"
      ],
      "input": {
        "type": "object",
        "properties": {
          "reply": {
            "$ref": "#/$defs/Reply"
          }
        },
        "required": [
          "reply"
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
      "name": "checkLink",
      "reason": "input-not-json",
      "detail": "pace.scheduler: an object with the method run"
    },
    {
      "name": "fetchTransport",
      "reason": "output-not-json",
      "detail": "the function that it gives: signal: AbortSignal"
    },
    {
      "name": "keepAnswer",
      "reason": "input-not-json",
      "detail": "store: an object with the method get"
    },
    {
      "name": "keptFetch",
      "reason": "function-parameter",
      "detail": "fetch: FetchLike"
    },
    {
      "name": "keptReplies",
      "reason": "output-not-json",
      "detail": "an object with the method keep"
    },
    {
      "name": "keptStore",
      "reason": "output-not-json",
      "detail": "an object with the method used"
    },
    {
      "name": "memoryQuotaStore",
      "reason": "output-not-json",
      "detail": "an object with the method changeQuota"
    },
    {
      "name": "openKept",
      "reason": "overlay",
      "detail": "It takes a key or gives a token. A key is not an input of a procedure, and a token is not an output."
    },
    {
      "name": "poll",
      "reason": "input-not-json",
      "detail": "pace.scheduler: an object with the method run"
    },
    {
      "name": "quotaGate",
      "reason": "output-not-json",
      "detail": "an object with the method take"
    },
    {
      "name": "readGrant",
      "reason": "overlay",
      "detail": "It takes a key or gives a token. A key is not an input of a procedure, and a token is not an output."
    },
    {
      "name": "sealKept",
      "reason": "overlay",
      "detail": "It takes a key or gives a token. A key is not an input of a procedure, and a token is not an output."
    },
    {
      "name": "send",
      "reason": "input-not-json",
      "detail": "pace.scheduler: an object with the method run"
    },
    {
      "name": "sendWithToken",
      "reason": "input-not-json",
      "detail": "pace.scheduler: an object with the method run"
    },
    {
      "name": "signSigV4",
      "reason": "overlay",
      "detail": "It takes a key or gives a token. A key is not an input of a procedure, and a token is not an output."
    },
    {
      "name": "signedFetch",
      "reason": "function-parameter",
      "detail": "fetch: FetchLike"
    },
    {
      "name": "tokenStore",
      "reason": "function-parameter",
      "detail": "grant: (signal: S | undefined) => Promise<Grant>"
    },
    {
      "name": "withQuota",
      "reason": "input-not-json",
      "detail": "gate: an object with the method take"
    }
  ],
  "others": {
    "classes": [
      "ApiError",
      "BodyLimitError",
      "QuotaError"
    ],
    "values": 10,
    "types": 59
  }
};
