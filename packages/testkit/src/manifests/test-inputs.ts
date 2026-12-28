// The manifest of @mark1russell7/rigor-testkit 0.3.10, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/rigor-testkit",
  "version": "0.3.10",
  "entry": "./test-inputs",
  "namespace": [
    "testkit",
    "testInputs"
  ],
  "$defs": {
    "TestInputsSettings": {
      "type": "object",
      "properties": {
        "folder": {
          "type": "string"
        },
        "root": {
          "type": "string"
        }
      },
      "required": [
        "folder",
        "root"
      ]
    }
  },
  "procedures": [
    {
      "name": "pathFromRoot",
      "path": [
        "testkit",
        "testInputs",
        "pathFromRoot"
      ],
      "description": "This function gives a path from the root, with the separator `/`. It gives `undefined` for a path outside of the root, in `.git` or in `node_modules`. A package of the workspace is a link in `node_modules`, so it gets its true path.",
      "params": [
        "root",
        "path"
      ],
      "input": {
        "type": "object",
        "properties": {
          "root": {
            "type": "string"
          },
          "path": {
            "type": "string"
          }
        },
        "required": [
          "root",
          "path"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "string"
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
      "name": "testInputsSettings",
      "path": [
        "testkit",
        "testInputs",
        "testInputsSettings"
      ],
      "description": "This function reads the settings of the trace. It gives `undefined` when `CI_TEST_INPUTS` has no value.",
      "params": [
        "env"
      ],
      "input": {
        "type": "object",
        "properties": {
          "env": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "string"
            }
          }
        },
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/TestInputsSettings"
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
      "name": "writeTestInputs",
      "path": [
        "testkit",
        "testInputs",
        "writeTestInputs"
      ],
      "description": "This function writes the record of a process to the folder. It gives the path of the record. `path` writes the same record again, with more inputs. Each record has a name of its own, so two processes do not write one file.",
      "params": [
        "folder",
        "test",
        "trace",
        "path"
      ],
      "input": {
        "type": "object",
        "properties": {
          "folder": {
            "type": "string"
          },
          "test": {
            "type": "string"
          },
          "trace": {
            "type": "object",
            "properties": {
              "files": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "x-procedures-codec": "set"
              },
              "folders": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "x-procedures-codec": "set"
              }
            },
            "required": [
              "files",
              "folders"
            ]
          },
          "path": {
            "type": "string"
          }
        },
        "required": [
          "folder",
          "test",
          "trace"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "string"
      },
      "effects": {
        "reads": [
          "process"
        ],
        "writes": [
          "fs"
        ]
      }
    }
  ],
  "exempt": [
    {
      "name": "traceChild",
      "reason": "overlay",
      "detail": "It starts the trace of its own process, before the program of the process loads."
    },
    {
      "name": "traceChildren",
      "reason": "overlay",
      "detail": "It changes the environment object of its caller. A change of a copy has no result."
    },
    {
      "name": "traceInputs",
      "reason": "output-not-json",
      "detail": "an object with the method addFile"
    }
  ],
  "others": {
    "classes": [],
    "values": 2,
    "types": 3
  }
};
