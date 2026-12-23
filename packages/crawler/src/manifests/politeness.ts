// The manifest of polite-crawler 0.7.14, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "polite-crawler",
  "version": "0.7.14",
  "entry": "./politeness",
  "namespace": [
    "crawler",
    "politeness"
  ],
  "$defs": {
    "PolicyOptions": {
      "type": "object",
      "properties": {
        "hosts": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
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
            }
          }
        },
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
      }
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
    "Rest": {
      "type": "object",
      "properties": {
        "ms": {
          "type": "number"
        },
        "reason": {
          "enum": [
            "crawl-delay",
            "pace",
            "retry-after",
            "slow"
          ]
        }
      },
      "required": [
        "ms",
        "reason"
      ]
    },
    "RestInput": {
      "type": "object",
      "properties": {
        "kind": {
          "enum": [
            "api",
            "page",
            "render"
          ],
          "description": "This value is the kind of the request: a web page, a documented API, or a render in the browser."
        },
        "elapsedMs": {
          "type": "number",
          "description": "This value is the duration of the request, in milliseconds."
        },
        "crawlDelaySeconds": {
          "type": "number",
          "description": "This value is the `crawl-delay` of robots.txt, in seconds."
        },
        "minIntervalMs": {
          "type": "number",
          "description": "This value is the documented pace of the source. It replaces the interval of the policy for the kind."
        },
        "retryAfterMs": {
          "type": "number",
          "description": "This value is the wait that the server asked for (`Retry-After`)."
        }
      },
      "required": [
        "kind",
        "elapsedMs"
      ]
    },
    "ValidatorAnswer": {
      "enum": [
        "changed",
        "not-modified",
        "same"
      ]
    },
    "ValidatorMemo": {
      "type": "object",
      "properties": {
        "skipEtag": {
          "type": "boolean",
          "description": "This value is true when the crawler leaves out `If-None-Match` for the host and sends only `If-Modified-Since`."
        },
        "etag": {
          "$ref": "#/$defs/ValidatorVerdict",
          "description": "This value tells if a request with `If-None-Match` got a 304 (`works`) or the stored body again (`fails`)."
        },
        "lastModified": {
          "$ref": "#/$defs/ValidatorVerdict",
          "description": "This value tells the same for a request with only `If-Modified-Since`."
        },
        "etagMisses": {
          "type": "number",
          "description": "This value counts the stored bodies in sequence that came back to a request with `If-None-Match`."
        },
        "dateMisses": {
          "type": "number",
          "description": "This value counts the stored bodies in sequence that came back to a request with only `If-Modified-Since`."
        },
        "sinceProbe": {
          "type": "number",
          "description": "This value counts the requests with only `If-Modified-Since` since the crawler stopped the ETag, or since the last probe."
        },
        "changedAt": {
          "type": "number",
          "description": "This time (milliseconds since the epoch) is the last time that the crawler stopped or started the ETag, or probed it."
        }
      },
      "required": [
        "skipEtag",
        "etag",
        "lastModified",
        "etagMisses",
        "dateMisses",
        "sinceProbe",
        "changedAt"
      ]
    },
    "ValidatorReport": {
      "type": "object",
      "properties": {
        "etag": {
          "type": "boolean",
          "description": "This value is true when the request sent `If-None-Match`."
        },
        "lastModified": {
          "type": "boolean",
          "description": "This value is true when the request sent `If-Modified-Since`."
        },
        "answer": {
          "$ref": "#/$defs/ValidatorAnswer"
        }
      },
      "required": [
        "etag",
        "lastModified",
        "answer"
      ]
    },
    "ValidatorVerdict": {
      "enum": [
        "fails",
        "unknown",
        "works"
      ]
    }
  },
  "procedures": [
    {
      "name": "backoffMs",
      "path": [
        "crawler",
        "politeness",
        "backoffMs"
      ],
      "description": "This function gives an exponential backoff with full jitter, from the analysis of AWS. The wait is random, up to base × 2^(try − 1), with a maximum. The jitter keeps retries apart.",
      "params": [
        "attempt",
        "baseMs",
        "capMs",
        "random"
      ],
      "input": {
        "type": "object",
        "properties": {
          "attempt": {
            "type": "number"
          },
          "baseMs": {
            "type": "number"
          },
          "capMs": {
            "type": "number"
          },
          "random": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function () => number.",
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
          "attempt",
          "baseMs",
          "capMs",
          "random"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "number"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkPolicy",
      "path": [
        "crawler",
        "politeness",
        "checkPolicy"
      ],
      "description": "This function examines the options of a policy. It throws a `RangeError` for a value that is not a valid number.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/PolicyOptions"
          }
        },
        "required": [
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "null"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "equalJitterMs",
      "path": [
        "crawler",
        "politeness",
        "equalJitterMs"
      ],
      "description": "This function gives an exponential backoff with equal jitter. The wait is half of base × 2^(try − 1), with a maximum, and a random part up to the other half. Thus each backoff is at least half of its step, and it is not lost under the rest of the host.",
      "params": [
        "attempt",
        "baseMs",
        "capMs",
        "random"
      ],
      "input": {
        "type": "object",
        "properties": {
          "attempt": {
            "type": "number"
          },
          "baseMs": {
            "type": "number"
          },
          "capMs": {
            "type": "number"
          },
          "random": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function () => number.",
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
          "attempt",
          "baseMs",
          "capMs",
          "random"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "number"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "nextValidatorMemo",
      "path": [
        "crawler",
        "politeness",
        "nextValidatorMemo"
      ],
      "description": "This function adds one conditional request to the memo of a host, and gives the new memo. These are the rules, with the limits of `VALIDATOR_MEMO`:",
      "params": [
        "memo",
        "report",
        "now"
      ],
      "input": {
        "type": "object",
        "properties": {
          "memo": {
            "$ref": "#/$defs/ValidatorMemo"
          },
          "report": {
            "$ref": "#/$defs/ValidatorReport"
          },
          "now": {
            "type": "number"
          }
        },
        "required": [
          "memo",
          "report",
          "now"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ValidatorMemo"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "policyFor",
      "path": [
        "crawler",
        "politeness",
        "policyFor"
      ],
      "description": "This function gives the policy of one host: the defaults, then the general options, then the entries for the host.",
      "params": [
        "options",
        "host"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/PolicyOptions"
          },
          "host": {
            "type": "string"
          }
        },
        "required": [
          "options",
          "host"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PolitenessPolicy"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "restAfter",
      "path": [
        "crawler",
        "politeness",
        "restAfter"
      ],
      "description": "This function gives the rest of a host after one request, as the crawler calculates it. These are the parts:",
      "params": [
        "policy",
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "policy": {
            "$ref": "#/$defs/PolitenessPolicy"
          },
          "input": {
            "$ref": "#/$defs/RestInput"
          }
        },
        "required": [
          "policy",
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Rest"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "validatorsToSend",
      "path": [
        "crawler",
        "politeness",
        "validatorsToSend"
      ],
      "description": "This function tells which validators the next conditional request to a host sends. It sends each validator of the stored copy, except when the memo stopped the ETag and the copy has a `Last-Modified` date. Then it sends only `If-Modified-Since`, and the ETag too for a probe. A probe comes after `probeEvery` requests or after `probeAgeMs`.",
      "params": [
        "memo",
        "stored",
        "now"
      ],
      "input": {
        "type": "object",
        "properties": {
          "memo": {
            "$ref": "#/$defs/ValidatorMemo"
          },
          "stored": {
            "type": "object",
            "properties": {
              "etag": {
                "type": "boolean"
              },
              "lastModified": {
                "type": "boolean"
              }
            },
            "required": [
              "etag",
              "lastModified"
            ]
          },
          "now": {
            "type": "number"
          }
        },
        "required": [
          "memo",
          "stored",
          "now"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "etag": {
            "type": "boolean"
          },
          "lastModified": {
            "type": "boolean"
          }
        },
        "required": [
          "etag",
          "lastModified"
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
    "classes": [
      "HostScheduler",
      "HostStopped",
      "MemoryHostStateStore"
    ],
    "values": 4,
    "types": 18
  }
};
