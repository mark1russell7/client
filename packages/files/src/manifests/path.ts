// The manifest of @mark1russell7/files 0.2.0, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/files",
  "version": "0.2.0",
  "entry": "./path",
  "namespace": [
    "files",
    "path"
  ],
  "$defs": {},
  "procedures": [
    {
      "name": "isPrefixPath",
      "path": [
        "files",
        "path",
        "isPrefixPath"
      ],
      "description": "This function tells if `path` starts with each step of `prefix`. The empty path is a prefix of each path, and each path is a prefix of itself. The function compares full steps, so `[\"doc\"]` is not a prefix of `[\"docs\"]`.",
      "params": [
        "prefix",
        "path"
      ],
      "input": {
        "type": "object",
        "properties": {
          "prefix": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "path": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "prefix",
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
      "name": "joinPaths",
      "path": [
        "files",
        "path",
        "joinPaths"
      ],
      "description": "This function joins paths: the steps of the first path, then the steps of the next one. With no argument, it gives the empty path.",
      "params": [],
      "rest": "paths",
      "input": {
        "type": "object",
        "properties": {
          "paths": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          }
        },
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
      "name": "parentPath",
      "path": [
        "files",
        "path",
        "parentPath"
      ],
      "description": "This function gives the path with no last step. The empty path has no parent, and the result is then `undefined`.",
      "params": [
        "path"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "path"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "array",
            "items": {
              "type": "string"
            }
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
      "name": "readPath",
      "path": [
        "files",
        "path",
        "readPath"
      ],
      "description": "This function reads the value of a document at a path. The result is `undefined` when the document has no value there. A read at the join of two paths is the same as two reads, one after the other.",
      "params": [
        "document",
        "path"
      ],
      "input": {
        "type": "object",
        "properties": {
          "document": {},
          "path": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "document",
          "path"
        ],
        "additionalProperties": false
      },
      "output": {},
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [],
  "others": {
    "classes": [],
    "values": 6,
    "types": 3
  }
};
