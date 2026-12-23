// The manifest of polite-crawler 0.7.14, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "polite-crawler",
  "version": "0.7.14",
  "entry": "./robots",
  "namespace": [
    "crawler",
    "robots"
  ],
  "$defs": {
    "Robots": {
      "type": "object",
      "properties": {
        "groups": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RobotsGroup"
          }
        },
        "sitemaps": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "signals": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "These lines state usage preferences (`content-signal: …`, `content-usage: …`), as written, from each group."
        },
        "fileSignals": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RobotsSignal"
          },
          "description": "These usage lines come before the first group, so they apply to each crawler."
        },
        "unreachable": {
          "type": "string",
          "description": "This text tells why the crawler could not read robots.txt: a dead domain, a broken certificate or a server error. Then no path is permitted, and the note of a skip gives this reason. It does not name a rule of the site."
        }
      },
      "required": [
        "groups",
        "sitemaps",
        "signals"
      ]
    },
    "RobotsDecision": {
      "type": "object",
      "properties": {
        "allowed": {
          "type": "boolean"
        },
        "by": {
          "type": "string",
          "description": "This value is the product token whose rules refused the path."
        },
        "crawlDelaySeconds": {
          "type": "number"
        },
        "rule": {
          "$ref": "#/$defs/RobotsRule",
          "description": "This rule decided. When no rule matches the path, the path is permitted and this value is empty."
        },
        "groups": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RobotsGroup"
          },
          "description": "These groups applied to the decision: the groups that name the token, or the group `*`."
        }
      },
      "required": [
        "allowed"
      ]
    },
    "RobotsGroup": {
      "type": "object",
      "properties": {
        "agents": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "These values are the user agents of the group, in lowercase."
        },
        "line": {
          "type": "number",
          "description": "This value is the number of the first `user-agent` line of the group, from 1."
        },
        "rules": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RobotsRule"
          }
        },
        "crawlDelaySeconds": {
          "type": "number",
          "description": "This value is the nonstandard `crawl-delay` in seconds, when the group sets one."
        },
        "signals": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RobotsSignal"
          },
          "description": "These usage lines are in the group. They apply when the group applies."
        }
      },
      "required": [
        "agents",
        "rules"
      ]
    },
    "RobotsRule": {
      "type": "object",
      "properties": {
        "allow": {
          "type": "boolean"
        },
        "pattern": {
          "type": "string",
          "description": "This value is the path pattern, normalized for comparison."
        },
        "line": {
          "type": "number",
          "description": "This value is the number of the line in robots.txt, from 1. A rule that the code makes has none."
        }
      },
      "required": [
        "allow",
        "pattern"
      ]
    },
    "RobotsSignal": {
      "type": "object",
      "properties": {
        "key": {
          "type": "string",
          "description": "This value is the name of the line, in lowercase."
        },
        "value": {
          "type": "string",
          "description": "This text is the value of the line, after the path."
        },
        "path": {
          "type": "string",
          "description": "This value is the normalized path pattern of the line. A line with no path applies to each path."
        },
        "line": {
          "type": "number",
          "description": "This value is the number of the line in robots.txt, from 1."
        }
      },
      "required": [
        "key",
        "value",
        "line"
      ]
    }
  },
  "procedures": [
    {
      "name": "decide",
      "path": [
        "crawler",
        "robots",
        "decide"
      ],
      "description": "This function tells if these tokens can fetch `pathAndQuery`. Each token becomes its product token (`productToken`), so `MyBot/1.0` matches the group `mybot`. The first token is the token of the crawler, and `*` applies when no group names it. A further token, for example `Claude-User`, applies only when the site names it. A site that writes rules for an agent means them for the fetches of that agent.",
      "params": [
        "robots",
        "tokens",
        "pathAndQuery"
      ],
      "input": {
        "type": "object",
        "properties": {
          "robots": {
            "$ref": "#/$defs/Robots"
          },
          "tokens": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "pathAndQuery": {
            "type": "string"
          }
        },
        "required": [
          "robots",
          "tokens",
          "pathAndQuery"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RobotsDecision"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "isHtmlRobots",
      "path": [
        "crawler",
        "robots",
        "isHtmlRobots"
      ],
      "description": "This function tells if the body of a robots.txt is a web page. A server can send a challenge, a login or an error page with a 200. Such a body starts with `<!doctype`, `<html`, `<head` or `<body`. With the content type `text/html`, a tag of a page in the first 4 KB is enough. A plain robots.txt that a server sends as `text/html` stays a file.",
      "params": [
        "contentType",
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "contentType": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "type": "string"
              }
            ]
          },
          "text": {
            "type": "string"
          }
        },
        "required": [
          "contentType",
          "text"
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
      "name": "isProductToken",
      "path": [
        "crawler",
        "robots",
        "isProductToken"
      ],
      "description": "This function tells if a text is a product token: letters, `_` and `-` only, and one or more (RFC 9309, section 2.2.1).",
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
        "type": "boolean"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "matchesPattern",
      "path": [
        "crawler",
        "robots",
        "matchesPattern"
      ],
      "description": "This function tells if a normalized path matches the pattern of a rule. A `*` matches any sequence, and a `$` at the end anchors the end. The function finds the parts between the stars in sequence, each at its first position. No pattern makes it slow: its time is linear in the length of the path for each part, and it uses no regular expression.",
      "params": [
        "pattern",
        "path"
      ],
      "input": {
        "type": "object",
        "properties": {
          "pattern": {
            "type": "string"
          },
          "path": {
            "type": "string"
          }
        },
        "required": [
          "pattern",
          "path"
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
      "name": "normalizePath",
      "path": [
        "crawler",
        "robots",
        "normalizePath"
      ],
      "description": "This function normalizes a path, or the pattern of a rule, for comparison, as §2.2.2 asks. It encodes the characters outside US-ASCII, and the ASCII characters that the URL parser encodes (a space, `\"`, `<`, `{`). It decodes an escape of an unreserved character, so `/%7Efoo` and `/~foo` are equal. The other escapes stay, with uppercase hexadecimal digits.",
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
        "type": "string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseRobots",
      "path": [
        "crawler",
        "robots",
        "parseRobots"
      ],
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "type": "string"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Robots"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "productToken",
      "path": [
        "crawler",
        "robots",
        "productToken"
      ],
      "description": "This function gives the product token that robots.txt rules match, in lowercase. `MyBot/1.0` gives `mybot`. The full header `Mozilla/5.0 (compatible; MyBot/1.0; +https://…)` also gives `mybot`. The token is the name after `compatible;`, or else the first product that is not a part of a browser.",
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
        "type": "string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "robotsFromResponse",
      "path": [
        "crawler",
        "robots",
        "robotsFromResponse"
      ],
      "description": "This function reads the answer of a robots.txt fetch: the status, the content type and the body. A 2xx with a web page in place of the file is unreadable. Thus no path is permitted (fail closed), as for a body that does not decode. The other statuses follow `robotsFromStatus`.",
      "params": [
        "status",
        "contentType",
        "body"
      ],
      "input": {
        "type": "object",
        "properties": {
          "status": {
            "type": "number"
          },
          "contentType": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "type": "string"
              }
            ]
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
          "contentType",
          "body"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Robots"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "robotsFromStatus",
      "path": [
        "crawler",
        "robots",
        "robotsFromStatus"
      ],
      "description": "This function gives the meaning of the status of a robots.txt fetch (RFC 9309 §2.3.1).",
      "params": [
        "status",
        "body"
      ],
      "input": {
        "type": "object",
        "properties": {
          "status": {
            "type": "number"
          },
          "body": {
            "type": "string"
          }
        },
        "required": [
          "status",
          "body"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Robots"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "signalsFor",
      "path": [
        "crawler",
        "robots",
        "signalsFor"
      ],
      "description": "This function gives the usage lines that apply to these tokens and this path, as `key: value` texts. The lines come from three places:",
      "params": [
        "robots",
        "tokens",
        "pathAndQuery"
      ],
      "input": {
        "type": "object",
        "properties": {
          "robots": {
            "$ref": "#/$defs/Robots"
          },
          "tokens": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "pathAndQuery": {
            "type": "string"
          }
        },
        "required": [
          "robots",
          "tokens",
          "pathAndQuery"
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
      "name": "unreachableRobots",
      "path": [
        "crawler",
        "robots",
        "unreachableRobots"
      ],
      "description": "This function gives the robots of a site whose robots.txt the crawler cannot read. No path is permitted, and the reason stays.",
      "params": [
        "reason"
      ],
      "input": {
        "type": "object",
        "properties": {
          "reason": {
            "type": "string"
          }
        },
        "required": [
          "reason"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Robots"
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
    "values": 4,
    "types": 5
  }
};
