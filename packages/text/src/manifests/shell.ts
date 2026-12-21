// The manifest of @mark1russell7/text 0.0.36, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/text",
  "version": "0.0.36",
  "entry": "./shell",
  "namespace": [
    "text",
    "shell"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "escapeShell",
      "path": [
        "text",
        "shell",
        "escapeShell"
      ],
      "description": "This function escapes a text for one word of a POSIX shell command, for example an argument of a command in a script. The shell reads the word as the text, with no expansion and no split into words.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The plain text."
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
    }
  ],
  "exempt": [],
  "others": {
    "classes": [],
    "values": 0,
    "types": 0
  }
};
