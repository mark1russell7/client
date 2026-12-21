// The manifest of @mark1russell7/rigor-testkit 0.2.16, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/rigor-testkit",
  "version": "0.2.16",
  "entry": ".",
  "namespace": [
    "testkit"
  ],
  "$defs": {
    "FencedBlock": {
      "type": "object",
      "properties": {
        "lang": {
          "type": "string",
          "description": "The first word of the info string, in lower case. It is empty when the fence has no info string."
        },
        "flags": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The words of the info string after the first word."
        },
        "line": {
          "type": "number",
          "description": "The line of the opening fence, from 1."
        },
        "code": {
          "type": "string",
          "description": "The code of the block."
        }
      },
      "required": [
        "lang",
        "flags",
        "line",
        "code"
      ]
    }
  },
  "procedures": [
    {
      "name": "fencedBlocks",
      "path": [
        "testkit",
        "fencedBlocks"
      ],
      "description": "This function gives each fenced code block of a Markdown text, in the order of the text. A block with no closing fence goes to the end of the text, as in CommonMark. This function removes the indent of the opening fence from each line of the block.",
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
        "type": "array",
        "items": {
          "$ref": "#/$defs/FencedBlock"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "mapImports",
      "path": [
        "testkit",
        "mapImports"
      ],
      "description": "This function changes each import specifier of `code` that `imports` maps to the file URL of its source file. It keeps each other specifier as it is.",
      "params": [
        "code",
        "imports",
        "root"
      ],
      "input": {
        "type": "object",
        "properties": {
          "code": {
            "type": "string"
          },
          "imports": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "string"
            }
          },
          "root": {
            "type": "string"
          }
        },
        "required": [
          "code",
          "imports",
          "root"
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
      "name": "markdownExamples",
      "reason": "output-not-json",
      "detail": "run: () => Promise<void>"
    },
    {
      "name": "rejects",
      "reason": "function-parameter",
      "detail": "start: () => PromiseLike<unknown>"
    }
  ],
  "others": {
    "classes": [],
    "values": 0,
    "types": 3
  }
};
