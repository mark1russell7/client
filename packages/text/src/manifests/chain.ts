// The manifest of @mark1russell7/text 0.0.36, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.36",
  "entry": "./chain",
  "namespace": [
    "text",
    "chain"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "errorChain",
      "path": [
        "text",
        "chain",
        "errorChain"
      ],
      "description": "This function gives the text of a thrown value and of each `cause` after it, for a log line. It does not throw. The function `fetch` of Node.js throws `fetch failed`, and only its `cause` tells the fault, for example `getaddrinfo ENOTFOUND` or a TLS error.",
      "params": [
        "error"
      ],
      "input": {
        "type": "object",
        "properties": {
          "error": {
            "description": "The thrown value. It can be any value."
          }
        },
        "required": [
          "error"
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
  "exempt": [],
  "others": {
    "classes": [],
    "values": 1,
    "types": 0
  }
};
