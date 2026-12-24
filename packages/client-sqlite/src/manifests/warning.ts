// The manifest of @mark1russell7/sqlite 0.10.8, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/sqlite",
  "version": "0.10.8",
  "entry": "./warning",
  "namespace": [
    "sqlite",
    "warning"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "isSqliteWarning",
      "path": [
        "sqlite",
        "warning",
        "isSqliteWarning"
      ],
      "description": "This function tells if the arguments of `process.emitWarning` give the experimental warning of `node:sqlite`. The type of the warning is the second argument, the field `type` of the options, or the name of an `Error`.",
      "params": [
        "warning"
      ],
      "rest": "rest",
      "input": {
        "type": "object",
        "properties": {
          "warning": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "object",
                "properties": {
                  "name": {
                    "type": "string",
                    "description": "The name of the class of the error, for example TypeError."
                  },
                  "message": {
                    "type": "string"
                  },
                  "code": {
                    "type": [
                      "string",
                      "number"
                    ],
                    "description": "The code of the error, for example ENOENT."
                  },
                  "errno": {
                    "type": [
                      "string",
                      "number"
                    ],
                    "description": "The number of the error of the system."
                  },
                  "errcode": {
                    "type": "number",
                    "description": "The extended result code of SQLite."
                  },
                  "cause": {
                    "description": "The cause: a record of the same form for an error, or a text, a number or a boolean."
                  }
                },
                "required": [
                  "name",
                  "message"
                ],
                "x-procedures-codec": "error"
              }
            ]
          },
          "rest": {
            "type": "array",
            "items": {}
          }
        },
        "required": [
          "warning"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
      },
      "effects": {
        "reads": [],
        "writes": []
      },
      "fsRoot": {}
    }
  ],
  "exempt": [
    {
      "name": "quietSqliteWarning",
      "reason": "overlay",
      "detail": "It changes emitWarning of its own process, and it gives a function that puts the earlier one back. A procedure cannot keep that function for its caller."
    }
  ],
  "others": {
    "classes": [],
    "values": 1,
    "types": 1
  }
};
