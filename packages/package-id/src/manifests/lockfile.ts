// The manifest of @mark1russell7/package-id 0.1.4, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/package-id",
  "version": "0.1.4",
  "entry": "./lockfile",
  "namespace": [
    "packageId",
    "lockfile"
  ],
  "$defs": {
    "ClosureChange": {
      "type": "object",
      "properties": {
        "settings": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The fields of `LOCK_SETTINGS` and `ENVIRONMENT_SETTING` that the change alters. Each of them alters the whole closure."
        },
        "importers": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The importers of the closure whose entry the change alters, adds or removes."
        },
        "packages": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LockChange"
          },
          "description": "The packages of the closure that the change adds, removes or alters, in the order of their keys."
        }
      },
      "required": [
        "settings",
        "importers",
        "packages"
      ]
    },
    "LockChange": {
      "type": "object",
      "properties": {
        "purl": {
          "type": "string"
        },
        "key": {
          "type": "string",
          "description": "The key of the package in `snapshots`."
        },
        "kind": {
          "enum": [
            "added",
            "changed",
            "removed"
          ]
        }
      },
      "required": [
        "purl",
        "key",
        "kind"
      ]
    },
    "LockImporter": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string",
          "description": "The path of the importer, for example `.` or `packages/rig`."
        },
        "packages": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The keys of the packages of each dependency of the importer, its dev and optional dependencies included."
        },
        "links": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The paths of the importers that the importer links (`link:` versions, normally `workspace:` dependencies)."
        },
        "fingerprint": {
          "type": "string",
          "description": "The canonical JSON text of the entry of the importer."
        }
      },
      "required": [
        "path",
        "packages",
        "links",
        "fingerprint"
      ]
    },
    "LockPackage": {
      "type": "object",
      "properties": {
        "key": {
          "type": "string",
          "description": "The key of the package in `snapshots`, for example `ws@8.18.0(bufferutil@4.0.8)`."
        },
        "purl": {
          "type": "string",
          "description": "The purl of the package with its version. It has no peers: two keys can have the same purl."
        },
        "dependencies": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The keys of the packages that this package depends on, its optional dependencies included."
        },
        "fingerprint": {
          "type": "string",
          "description": "The canonical JSON text of the entry of the package and of its snapshot. A change of the text alters the install."
        }
      },
      "required": [
        "key",
        "purl",
        "dependencies",
        "fingerprint"
      ]
    },
    "PnpmLock": {
      "type": "object",
      "properties": {
        "settings": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The canonical JSON text of each field of `LOCK_SETTINGS` and of the environment document (`ENVIRONMENT_SETTING`)."
        },
        "importers": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "$ref": "#/$defs/LockImporter"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "x-procedures-codec": "map"
        },
        "packages": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "$ref": "#/$defs/LockPackage"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "x-procedures-codec": "map"
        }
      },
      "required": [
        "settings",
        "importers",
        "packages"
      ]
    }
  },
  "procedures": [
    {
      "name": "closureChange",
      "path": [
        "packageId",
        "lockfile",
        "closureChange"
      ],
      "description": "This function gives the change of the closure of `roots` from the lockfile `before` to the lockfile `after`. A package counts when it is in the closure before or after the change, and the change adds it, removes it or alters its entry. A field of `LOCK_SETTINGS` counts when its text changes. An importer counts when its entry changes. An empty change tells that the install of the closure is the same.",
      "params": [
        "before",
        "after",
        "roots"
      ],
      "input": {
        "type": "object",
        "properties": {
          "before": {
            "$ref": "#/$defs/PnpmLock"
          },
          "after": {
            "$ref": "#/$defs/PnpmLock"
          },
          "roots": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "before",
          "after",
          "roots"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ClosureChange"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "closureChanged",
      "path": [
        "packageId",
        "lockfile",
        "closureChanged"
      ],
      "description": "This function tells if a change of a closure alters the install of the closure.",
      "params": [
        "change"
      ],
      "input": {
        "type": "object",
        "properties": {
          "change": {
            "$ref": "#/$defs/ClosureChange"
          }
        },
        "required": [
          "change"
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
      "name": "dependencyKey",
      "path": [
        "packageId",
        "lockfile",
        "dependencyKey"
      ],
      "description": "This function gives the key of the package of a dependency `name` with the version `ref`, as pnpm writes it in `snapshots`. A `link:` version gives `undefined`. An alias (`string-width@4.2.3`) and a scoped alias keep their key.",
      "params": [
        "name",
        "ref"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "ref": {
            "type": "string"
          }
        },
        "required": [
          "name",
          "ref"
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
      "name": "lockClosure",
      "path": [
        "packageId",
        "lockfile",
        "lockClosure"
      ],
      "description": "This function gives the closure of the importers `roots`: the importers that they link, and the keys of each package that one of them reaches. An importer that the lockfile does not have adds nothing. The reach is the query `filterDAGFromRoot` of `@mark1russell7/collections`. A cycle of packages is no problem for it.",
      "params": [
        "lock",
        "roots"
      ],
      "input": {
        "type": "object",
        "properties": {
          "lock": {
            "$ref": "#/$defs/PnpmLock"
          },
          "roots": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "lock",
          "roots"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "importers": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "x-procedures-codec": "set"
          },
          "packages": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "x-procedures-codec": "set"
          }
        },
        "required": [
          "importers",
          "packages"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "lockPurl",
      "path": [
        "packageId",
        "lockfile",
        "lockPurl"
      ],
      "description": "This function gives the purl of a key of a lockfile, with no peers. A version that is not a plain version stays as it is.",
      "params": [
        "key"
      ],
      "input": {
        "type": "object",
        "properties": {
          "key": {
            "type": "string"
          }
        },
        "required": [
          "key"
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
    },
    {
      "name": "packageKey",
      "path": [
        "packageId",
        "lockfile",
        "packageKey"
      ],
      "description": "This function gives the key of a package with no peers: `ws@8.18.0(bufferutil@4.0.8)` gives `ws@8.18.0`.",
      "params": [
        "key"
      ],
      "input": {
        "type": "object",
        "properties": {
          "key": {
            "type": "string"
          }
        },
        "required": [
          "key"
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
    },
    {
      "name": "parsePnpmLock",
      "path": [
        "packageId",
        "lockfile",
        "parsePnpmLock"
      ],
      "description": "This function reads the text of a `pnpm-lock.yaml`: one main document, or an environment document and then the main document. It throws when the text is not a lockfile of a version of `PNPM_LOCK_VERSIONS`.",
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
        "$ref": "#/$defs/PnpmLock"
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
    "values": 3,
    "types": 5
  }
};
