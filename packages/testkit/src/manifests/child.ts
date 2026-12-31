// The manifest of @mark1russell7/rigor-testkit 0.3.10, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/rigor-testkit",
  "version": "0.3.10",
  "entry": "./child",
  "namespace": [
    "testkit",
    "child"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "portOfText",
      "path": [
        "testkit",
        "child",
        "portOfText"
      ],
      "description": "This function gives the port in the text of a ready file: a number alone, or a JSON object with a number field `port`. It gives `undefined` for other text, and for a file that the child did not write completely.",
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
  "exempt": [
    {
      "name": "childServerGroup",
      "reason": "output-not-json",
      "detail": "an object with the method start"
    },
    {
      "name": "startChildServer",
      "reason": "output-not-json",
      "detail": "child: an instance of the class ChildProcess"
    }
  ],
  "others": {
    "classes": [
      "ChildServerError"
    ],
    "values": 1,
    "types": 5
  }
};
