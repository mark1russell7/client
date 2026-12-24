// The manifest of @mark1russell7/rigor-bench 0.3.38, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/rigor-bench",
  "version": "0.3.38",
  "entry": "./stamp-gate",
  "namespace": [
    "bench",
    "stampGate"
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
    },
    "StampConfig": {
      "type": "object",
      "properties": {
        "schema": {
          "const": "stamp-config/1"
        },
        "package": {
          "type": "string",
          "description": "The package folder of the bench, from the root of the checkout, for example `packages/joint`. The root is `.`."
        },
        "entries": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The source files that each timed child runs, from the package folder."
        },
        "reads": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The words of `CODE_STAMP_READ_WORDS` that the timed code holds. The default is no word."
        },
        "dataFiles": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The files that the timed code reads when it runs, from the package folder. The default is no file."
        },
        "lockFile": {
          "type": "string",
          "description": "The pnpm lock file, from the root of the checkout. The default is `pnpm-lock.yaml`."
        },
        "importer": {
          "type": "string",
          "description": "The key of the package in `importers` of the lock file. The default is the package folder."
        }
      },
      "required": [
        "schema",
        "package",
        "entries"
      ]
    },
    "StampManifest": {
      "type": "object",
      "properties": {
        "dependencies": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          }
        },
        "devDependencies": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          }
        }
      }
    },
    "StampRecord": {
      "type": "object",
      "properties": {
        "schema": {
          "const": "bench-stamp/1"
        },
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
          }
        },
        "engines": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "Each engine as `name@version`."
        }
      },
      "required": [
        "schema",
        "hash",
        "parts",
        "inputs",
        "engines"
      ]
    }
  },
  "procedures": [
    {
      "name": "configStamp",
      "path": [
        "bench",
        "stampGate",
        "configStamp"
      ],
      "description": "This function gives the stamp of the timed code of a config in the checkout at `root`. The lock file and the installed packages of that checkout decide it. The first pass keeps each package of the manifest outside the bundle, and it gives the source files of the bundle. The second pass keeps only the packages that these files import, with their lock closure.",
      "params": [
        "root",
        "config"
      ],
      "input": {
        "type": "object",
        "properties": {
          "root": {
            "type": "string"
          },
          "config": {
            "$ref": "#/$defs/StampConfig"
          }
        },
        "required": [
          "root",
          "config"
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
        "refuse": "the timed code can import a file outside the root"
      }
    },
    {
      "name": "enginesOf",
      "path": [
        "bench",
        "stampGate",
        "enginesOf"
      ],
      "description": "The engines of a stamp: each package of the manifest that a source file of the bundle imports. A package that the manifest has and the timed code does not import stays out, so a change of its lock lines moves no stamp. A workspace package (`workspace:`) enters the bundle, and its code is in the stamp.",
      "params": [
        "manifest",
        "sources"
      ],
      "input": {
        "type": "object",
        "properties": {
          "manifest": {
            "$ref": "#/$defs/StampManifest"
          },
          "sources": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "manifest",
          "sources"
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
      "name": "importSpecifiers",
      "path": [
        "bench",
        "stampGate",
        "importSpecifiers"
      ],
      "description": "The specifiers of the static imports and re-exports of a source text. A match in a comment also counts, so the list can only say too much.",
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
          "type": "string"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "packageOf",
      "path": [
        "bench",
        "stampGate",
        "packageOf"
      ],
      "description": "The name of the package of an import specifier, or undefined for a relative path or a `node:` module.",
      "params": [
        "specifier"
      ],
      "input": {
        "type": "object",
        "properties": {
          "specifier": {
            "type": "string"
          }
        },
        "required": [
          "specifier"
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
      "name": "stampChanges",
      "path": [
        "bench",
        "stampGate",
        "stampChanges"
      ],
      "description": "This function gives the parts of the stamp that differ between two records: `code`, `engines`, `data` or `node`. When these parts are the same and the hashes differ, it gives `hash`. The version of the bundler is not in the hash, so it gives no part. A value that is not a stamp record gives `record`, so the caller times again. An empty list means the same timed code.",
      "params": [
        "base",
        "head"
      ],
      "input": {
        "type": "object",
        "properties": {
          "base": {},
          "head": {}
        },
        "required": [
          "base",
          "head"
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
      "name": "stampConfig",
      "path": [
        "bench",
        "stampGate",
        "stampConfig"
      ],
      "description": "This function reads a stamp config from a parsed JSON value.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {}
        },
        "required": [
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/StampConfig"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "stampRecord",
      "path": [
        "bench",
        "stampGate",
        "stampRecord"
      ],
      "description": "This function gives the record of a stamp.",
      "params": [
        "stamp"
      ],
      "input": {
        "type": "object",
        "properties": {
          "stamp": {
            "$ref": "#/$defs/CodeStamp"
          }
        },
        "required": [
          "stamp"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/StampRecord"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "stampCli",
      "reason": "function-parameter",
      "detail": "io.writeFile: (path: string, text: string) => void"
    }
  ],
  "others": {
    "classes": [],
    "values": 3,
    "types": 4
  }
};
