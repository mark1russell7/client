// The manifest of @mark1russell7/rigor-bench 0.3.38, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/rigor-bench",
  "version": "0.3.38",
  "entry": "./code-stamp",
  "namespace": [
    "bench",
    "codeStamp"
  ],
  "$defs": {
    "CodeStamp": {
      "type": "object",
      "properties": {
        "hash": {
          "type": "string"
        },
        "parts": {
          "$ref": "#/$defs/CodeStampParts"
        },
        "inputs": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The source files that put at least one byte in the bundle, with paths from `cwd`."
        },
        "reads": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The words of `CODE_STAMP_READ_WORDS` in the bundle."
        },
        "engines": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/EngineClosure"
          }
        }
      },
      "required": [
        "hash",
        "parts",
        "inputs",
        "reads",
        "engines"
      ]
    },
    "CodeStampEngines": {
      "type": "object",
      "properties": {
        "names": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The package names. A subpath of a name also stays outside the bundle."
        },
        "lockFile": {
          "type": "string",
          "description": "The path of the `pnpm-lock.yaml`, from `cwd`."
        },
        "importer": {
          "type": "string",
          "description": "The key of the package in `importers` of the lock file, for example `packages/joint`."
        }
      },
      "required": [
        "names",
        "lockFile",
        "importer"
      ]
    },
    "CodeStampOptions": {
      "type": "object",
      "properties": {
        "cwd": {
          "type": "string"
        },
        "entries": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The source files that a run starts from. Each export of these files stays in the bundle, so a new export of an entry moves the stamp."
        },
        "engines": {
          "$ref": "#/$defs/CodeStampEngines"
        },
        "dataFiles": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The files that the code reads when it runs, for example a corpus or a table. A bundle cannot see them, so each has its own hash. The hash of a text file reads each line end as LF, so a checkout with CRLF gives the same stamp. A file with a NUL byte hashes as its bytes."
        },
        "reads": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The words of `CODE_STAMP_READ_WORDS` that the caller expects in the bundle. A difference in either direction refuses the stamp."
        },
        "node": {
          "type": "string",
          "description": "The Node major of the stamp. The default is the major of this process."
        }
      },
      "required": [
        "cwd",
        "entries"
      ]
    },
    "CodeStampParts": {
      "type": "object",
      "properties": {
        "code": {
          "type": "string"
        },
        "engines": {
          "type": "string"
        },
        "data": {
          "type": "string"
        },
        "bundler": {
          "type": "string",
          "description": "The name and the version of the bundler, for example `esbuild@0.28.2`. It tells the cause of a change of `code`, and it is not in the hash."
        },
        "node": {
          "type": "string"
        }
      },
      "required": [
        "code",
        "engines",
        "data",
        "bundler",
        "node"
      ]
    },
    "EngineClosure": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "version": {
          "type": "string"
        },
        "closure": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "required": [
        "name",
        "version",
        "closure"
      ]
    }
  },
  "procedures": [
    {
      "name": "codeStamp",
      "path": [
        "bench",
        "codeStamp",
        "codeStamp"
      ],
      "description": "This function gives the stamp of the code of a run. Only the options, the source files and the data files decide it, so another folder gives the same stamp. A change in comments, blank space, line ends or types alone keeps the stamp. A new export that the entries do not reach also keeps it. A change in a token that the entries reach moves `parts.code`. Identifiers stay as they are, so a rename also moves it. This gives a false rerun, not a false keep. A bundle cannot see a file that the code reads when it runs. So a word of `CODE_STAMP_READ_WORDS` that `reads` does not state refuses the stamp, and `dataFiles` lists the files.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/CodeStampOptions"
          }
        },
        "required": [
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/CodeStamp"
      },
      "async": true,
      "effects": {
        "reads": [
          "fs",
          "process"
        ],
        "writes": []
      },
      "fsRoot": {
        "refuse": "its entries can import a file outside the root"
      }
    },
    {
      "name": "lockClosure",
      "path": [
        "bench",
        "codeStamp",
        "lockClosure"
      ],
      "description": "This function gives the closure of each engine from the text of a pnpm lock file of version 9, in the order of `names`. A closure holds each package that the engine pulls in, with its peers, in sorted order. It refuses another lock version, an unknown importer or name, and a workspace package, which belongs in the bundle.",
      "params": [
        "lockText",
        "importer",
        "names"
      ],
      "input": {
        "type": "object",
        "properties": {
          "lockText": {
            "type": "string"
          },
          "importer": {
            "type": "string"
          },
          "names": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "lockText",
          "importer",
          "names"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/EngineClosure"
        }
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
    "types": 5
  }
};
