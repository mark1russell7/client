// The manifest of polite-crawler 0.7.14, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "polite-crawler",
  "version": "0.7.14",
  "entry": "./signals",
  "namespace": [
    "crawler",
    "signals"
  ],
  "$defs": {
    "AiInput": {
      "enum": [
        "no",
        "unset",
        "yes"
      ]
    },
    "Signals": {
      "type": "object",
      "properties": {
        "ai_input": {
          "$ref": "#/$defs/AiInput"
        },
        "raw": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "the raw lines and headers the verdict came from, for the audit trail"
        },
        "ai_train": {
          "enum": [
            "no",
            "unset",
            "yes"
          ],
          "description": "This value is the training preference. The crawler records it, and it does not change what the crawler does."
        },
        "deciding": {
          "type": "string",
          "description": "This line of `raw` decided `ai_input`. When no line states AI input, there is no line."
        }
      },
      "required": [
        "ai_input",
        "raw"
      ]
    }
  },
  "procedures": [
    {
      "name": "metaSignals",
      "path": [
        "crawler",
        "signals",
        "metaSignals"
      ],
      "description": "This function reads the TDMRep tags of a page (`<meta name=\"tdm-reservation\" content=\"1\">` and `tdm-policy`) as lines for `readSignals`, for example `meta tdm-reservation: 1`. It reads the first 64 KB of the page, and its time grows in proportion to that length.",
      "params": [
        "html"
      ],
      "input": {
        "type": "object",
        "properties": {
          "html": {
            "type": "string"
          }
        },
        "required": [
          "html"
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
      "name": "readSignals",
      "path": [
        "crawler",
        "signals",
        "readSignals"
      ],
      "description": "Read the signals from a site's robots.txt lines (`content-signal: …`, `content-usage: …`) and the response's own headers. A \"no\" anywhere wins: the most specific statement a site made is the one to respect.",
      "params": [
        "robotsLines",
        "header",
        "pageLines"
      ],
      "input": {
        "type": "object",
        "properties": {
          "robotsLines": {
            "type": "array",
            "items": {
              "type": "string"
            }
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
          "pageLines": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "robotsLines",
          "header"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Signals"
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
