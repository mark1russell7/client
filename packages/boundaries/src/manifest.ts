// The manifest of @mark1russell7/boundaries 0.4.3, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/boundaries",
  "version": "0.4.3",
  "entry": ".",
  "namespace": [
    "boundaries"
  ],
  "$defs": {
    "BoundaryOptions": {
      "type": "object",
      "properties": {
        "packages": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "Globs of the package folders, for example `[\"packages/*\"]`. The default is the `packages` list of pnpm-workspace.yaml, or `[\"packages/*\"]` when the file does not exist."
        },
        "apps": {
          "anyOf": [
            {
              "const": "private"
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ],
          "description": "The apps: the leaves of the graph, which no other package imports. \"private\" means each private package."
        },
        "reference": {
          "type": "string",
          "description": "A text before each comment, for example the decision record of the rules. The comments of `forbidden` get it too."
        },
        "scopes": {
          "anyOf": [
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            {
              "type": "object",
              "properties": {
                "add": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                },
                "remove": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                }
              }
            }
          ],
          "description": "The scopes (for example \"@x\") in which an import that does not resolve must name a workspace package or a declared dependency. The default is the scopes of the workspace package names."
        },
        "buildFolders": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The build folders of each package, for example `[\"dist\", \"build\"]` (the default). The analysis does not follow the imports of their files, and it does not start from them."
        },
        "bundled": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the packages whose build holds each import, for example a site that vite builds. The rule run-time-import-of-a-dev-dependency does not apply to them. The default is each package with a config file of a bundler: vite, tsdown, tsup, rollup, rolldown or webpack."
        },
        "sourceFolders": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The source folders of each package, for example `[\"src\"]` (the default). The rule run-time-import-of-a-dev-dependency applies to their files. A test, a config file and a script outside these folders can import a dev dependency."
        },
        "cycles": {
          "enum": [
            "error",
            "off",
            "warn"
          ],
          "description": "The severity of the rule no-import-cycle: a source file imports itself through other files, also through a type-only import. The default is \"warn\", so a repository sees its cycles and fails on none. \"error\" makes each cycle fail the check. \"off\" turns off the rule."
        },
        "spaces": {
          "$ref": "#/$defs/SpacePolicy",
          "description": "The spaces of the packages. The rule dependency-on-a-less-strict-space then refuses an import of a package whose space lacks a guard of this repository. A vet of each version in pnpm-lock.yaml, pinned by its hash, permits the import."
        },
        "forbidden": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Rule"
          },
          "description": "More rules, after the rules of the boundaries."
        },
        "options": {
          "type": "object",
          "properties": {},
          "additionalProperties": {},
          "description": "More options of dependency-cruiser. They replace the default options with the same key."
        }
      }
    },
    "Config": {
      "type": "object",
      "properties": {
        "forbidden": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Rule"
          }
        },
        "options": {
          "type": "object",
          "properties": {},
          "additionalProperties": {}
        }
      },
      "required": [
        "forbidden",
        "options"
      ]
    },
    "DefaultOptionsInput": {
      "type": "object",
      "properties": {
        "packages": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/WorkspacePackage"
          },
          "description": "The packages of the workspace. The default is `workspacePackages(root)`."
        },
        "buildFolders": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The build folders of each package. The default is `[\"dist\", \"build\"]`."
        }
      }
    },
    "LessStrictPackages": {
      "type": "object",
      "properties": {
        "key": {
          "type": "string",
          "description": "The key of the policy: a name, or a pattern with a final `*`."
        },
        "space": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The space of the key, or `null`."
        },
        "missing": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The guards of this repository that the space does not have."
        },
        "except": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The more exact keys of the policy that this key also matches. They have their own answer."
        },
        "vetted": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The packages of the key with a vet for each version in the lockfile."
        }
      },
      "required": [
        "key",
        "space",
        "missing",
        "except",
        "vetted"
      ]
    },
    "LockedVersion": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "version": {
          "type": "string"
        },
        "integrity": {
          "type": "string"
        }
      },
      "required": [
        "name",
        "version"
      ]
    },
    "Rule": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "severity": {
          "enum": [
            "error",
            "ignore",
            "info",
            "warn"
          ]
        },
        "comment": {
          "type": "string"
        },
        "from": {
          "type": "object",
          "properties": {},
          "additionalProperties": {}
        },
        "to": {
          "type": "object",
          "properties": {},
          "additionalProperties": {}
        }
      },
      "required": [
        "name",
        "severity",
        "from",
        "to"
      ]
    },
    "RuleOptions": {
      "type": "object",
      "properties": {
        "dependencies": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "More declared dependencies, for example the dependencies of the root package.json."
        },
        "locked": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LockedVersion"
          },
          "description": "The versions of the lockfile, for the vets of the option `spaces`. With no list, no vet permits an import."
        },
        "apps": {
          "anyOf": [
            {
              "const": "private"
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ],
          "description": "The apps: the leaves of the graph, which no other package imports. \"private\" means each private package."
        },
        "reference": {
          "type": "string",
          "description": "A text before each comment, for example the decision record of the rules. The comments of `forbidden` get it too."
        },
        "scopes": {
          "anyOf": [
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            {
              "type": "object",
              "properties": {
                "add": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                },
                "remove": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                }
              }
            }
          ],
          "description": "The scopes (for example \"@x\") in which an import that does not resolve must name a workspace package or a declared dependency. The default is the scopes of the workspace package names."
        },
        "bundled": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the packages whose build holds each import, for example a site that vite builds. The rule run-time-import-of-a-dev-dependency does not apply to them. The default is each package with a config file of a bundler: vite, tsdown, tsup, rollup, rolldown or webpack."
        },
        "sourceFolders": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The source folders of each package, for example `[\"src\"]` (the default). The rule run-time-import-of-a-dev-dependency applies to their files. A test, a config file and a script outside these folders can import a dev dependency."
        },
        "cycles": {
          "enum": [
            "error",
            "off",
            "warn"
          ],
          "description": "The severity of the rule no-import-cycle: a source file imports itself through other files, also through a type-only import. The default is \"warn\", so a repository sees its cycles and fails on none. \"error\" makes each cycle fail the check. \"off\" turns off the rule."
        },
        "spaces": {
          "$ref": "#/$defs/SpacePolicy",
          "description": "The spaces of the packages. The rule dependency-on-a-less-strict-space then refuses an import of a package whose space lacks a guard of this repository. A vet of each version in pnpm-lock.yaml, pinned by its hash, permits the import."
        }
      }
    },
    "SpacePolicy": {
      "type": "object",
      "properties": {
        "space": {
          "type": "string",
          "description": "The name of the space of this repository."
        },
        "guards": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "description": "The guards of each space, by the name of the space."
        },
        "packages": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "type": "string"
              }
            ]
          },
          "description": "The space of each package, by the name of the package or by a pattern with a final `*`, for example `@x/*`. The most exact key applies. `null` is no space: such a package has no guard. The rules do not examine a package that no key names."
        },
        "vets": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SpaceVet"
          },
          "description": "The vets of versions of packages in less strict spaces."
        }
      },
      "required": [
        "space",
        "guards",
        "packages"
      ]
    },
    "SpaceVet": {
      "type": "object",
      "properties": {
        "package": {
          "type": "string",
          "description": "The name of the package."
        },
        "version": {
          "type": "string"
        },
        "integrity": {
          "type": "string",
          "description": "The hash of the archive, in the form of the field `integrity` of pnpm-lock.yaml, for example `sha512-...`."
        },
        "guards": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The guards that passed on this version."
        }
      },
      "required": [
        "package",
        "version",
        "integrity",
        "guards"
      ]
    },
    "WorkspacePackage": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name in package.json."
        },
        "dir": {
          "type": "string",
          "description": "The folder, relative to the root, with \"/\"."
        },
        "private": {
          "type": "boolean"
        },
        "entries": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "RegExp sources of the files that other packages can import."
        },
        "dependencies": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the dependencies in package.json: dependencies, devDependencies, peerDependencies and optionalDependencies."
        },
        "devOnly": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names that are only in devDependencies of package.json: not in dependencies, peerDependencies or optionalDependencies."
        },
        "bundled": {
          "type": "boolean",
          "description": "True when the folder has a config file of a bundler: the build holds each import, also an import of a dev dependency."
        }
      },
      "required": [
        "name",
        "dir",
        "private",
        "entries"
      ]
    }
  },
  "procedures": [
    {
      "name": "boundaries",
      "path": [
        "boundaries",
        "boundaries"
      ],
      "description": "The dependency-cruiser configuration of the boundaries for the workspace in the folder `root`.",
      "params": [
        "root",
        "opts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "root": {
            "type": "string"
          },
          "opts": {
            "$ref": "#/$defs/BoundaryOptions"
          }
        },
        "required": [
          "root"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Config"
      },
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "refuse": "its option packages can name a folder outside the root"
      }
    },
    {
      "name": "boundaryRules",
      "path": [
        "boundaries",
        "boundaryRules"
      ],
      "description": "The rules of the boundaries for a list of packages. `boundaries()` reads the list from the workspace.",
      "params": [
        "packages",
        "opts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "packages": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/WorkspacePackage"
            }
          },
          "opts": {
            "$ref": "#/$defs/RuleOptions"
          }
        },
        "required": [
          "packages"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Rule"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "declaredDependencies",
      "path": [
        "boundaries",
        "declaredDependencies"
      ],
      "description": "The names of the dependencies of a package.json, from each dependency field.",
      "params": [
        "manifest"
      ],
      "input": {
        "type": "object",
        "properties": {
          "manifest": {
            "type": "object",
            "properties": {},
            "additionalProperties": {}
          }
        },
        "required": [
          "manifest"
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
      "name": "defaultOptions",
      "path": [
        "boundaries",
        "defaultOptions"
      ],
      "description": "The default options: the source of the packages, with type-only imports, resolved as Node resolves an ESM import. There is no `includeOnly`, because it also removes the imports that do not resolve, and the rule not-a-declared-export needs them. The analysis does not follow node_modules and the build folders of the packages: an import of a package stops at its entry. The \"types\" condition is not used: it resolves to a declaration file, and the analysis excludes declaration files, so a deep import does not show. The `require` condition is not used: an ESM import does not resolve to an entry that is only for `require`.",
      "params": [
        "root",
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "root": {
            "type": "string"
          },
          "input": {
            "$ref": "#/$defs/DefaultOptionsInput"
          }
        },
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      },
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "cwd": "root"
      }
    },
    {
      "name": "devOnlyDependencies",
      "path": [
        "boundaries",
        "devOnlyDependencies"
      ],
      "description": "The names that are only in devDependencies of a package.json. An install with --prod does not have them.",
      "params": [
        "manifest"
      ],
      "input": {
        "type": "object",
        "properties": {
          "manifest": {
            "type": "object",
            "properties": {},
            "additionalProperties": {}
          }
        },
        "required": [
          "manifest"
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
      "name": "doNotFollowPaths",
      "path": [
        "boundaries",
        "doNotFollowPaths"
      ],
      "description": "The RegExp sources of the paths that the analysis does not follow: node_modules and the build folders of each package.",
      "params": [
        "packages",
        "buildFolders"
      ],
      "input": {
        "type": "object",
        "properties": {
          "packages": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "dir": {
                  "type": "string",
                  "description": "The folder, relative to the root, with \"/\"."
                }
              },
              "required": [
                "dir"
              ]
            }
          },
          "buildFolders": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "packages"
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
      "name": "entryPattern",
      "path": [
        "boundaries",
        "entryPattern"
      ],
      "description": "The RegExp source of an entry target of a package. The extension can change, because dependency-cruiser resolves \"./x.js\" to the source file x.ts, and \"*\" of a subpath pattern matches each path.",
      "params": [
        "dir",
        "target"
      ],
      "input": {
        "type": "object",
        "properties": {
          "dir": {
            "type": "string"
          },
          "target": {
            "type": "string"
          }
        },
        "required": [
          "dir",
          "target"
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
      "name": "excludedSourceFolders",
      "path": [
        "boundaries",
        "excludedSourceFolders"
      ],
      "description": "This function gives the source folders of the packages that a list of exclude patterns removes from the analysis. It reads one probe file, `<package>/<source folder>/index.ts`, for each package. An excluded source folder is a fault: the rules do not see its files, and the check passes with no read of them.",
      "params": [
        "packages",
        "exclude",
        "sourceFolders"
      ],
      "input": {
        "type": "object",
        "properties": {
          "packages": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "dir": {
                  "type": "string",
                  "description": "The folder, relative to the root, with \"/\"."
                }
              },
              "required": [
                "dir"
              ]
            }
          },
          "exclude": {},
          "sourceFolders": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "packages",
          "exclude"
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
      "name": "lessStrictPackages",
      "path": [
        "boundaries",
        "lessStrictPackages"
      ],
      "description": "The packages of the policy that this repository cannot import without a vet. A vet counts only for its package, its version and its hash, and it has each missing guard. With two versions of a package in the lockfile, each needs a vet.",
      "params": [
        "policy",
        "locked"
      ],
      "input": {
        "type": "object",
        "properties": {
          "policy": {
            "$ref": "#/$defs/SpacePolicy"
          },
          "locked": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/LockedVersion"
            }
          }
        },
        "required": [
          "policy",
          "locked"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/LessStrictPackages"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "lockedVersions",
      "path": [
        "boundaries",
        "lockedVersions"
      ],
      "description": "The versions in the `packages` section of a pnpm-lock.yaml. It reads only that section, with no YAML library. The lockfile of pnpm 12 has two documents, and the function reads both.",
      "params": [
        "yaml"
      ],
      "input": {
        "type": "object",
        "properties": {
          "yaml": {
            "type": "string"
          }
        },
        "required": [
          "yaml"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/LockedVersion"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "packageEntries",
      "path": [
        "boundaries",
        "packageEntries"
      ],
      "description": "The entries of a package.json: the files that other packages can import.",
      "params": [
        "dir",
        "manifest"
      ],
      "input": {
        "type": "object",
        "properties": {
          "dir": {
            "type": "string"
          },
          "manifest": {
            "type": "object",
            "properties": {},
            "additionalProperties": {}
          }
        },
        "required": [
          "dir",
          "manifest"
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
      "name": "parserOptions",
      "path": [
        "boundaries",
        "parserOptions"
      ],
      "description": "The parser of the TypeScript source. dependency-cruiser reads TypeScript with the TypeScript compiler of the repository only for TypeScript 2 to 6. With TypeScript 7 or no TypeScript, it reads TypeScript with swc when",
      "params": [
        "root"
      ],
      "input": {
        "type": "object",
        "properties": {
          "root": {
            "type": "string"
          }
        },
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      },
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "cwd": "root"
      }
    },
    {
      "name": "testFolders",
      "path": [
        "boundaries",
        "testFolders"
      ],
      "description": "This function gives the pattern of the test folders: a whole path segment with a name of `TEST_FOLDER_NAMES`, for example `packages/core/test/`. The folder of a package is not a test folder, also if its name is `bench` or `test`. So for each such package, the pattern does not match the segment of the package folder: `packages/bench/src/a.ts` is a source file.",
      "params": [
        "packages"
      ],
      "input": {
        "type": "object",
        "properties": {
          "packages": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "dir": {
                  "type": "string",
                  "description": "The folder, relative to the root, with \"/\"."
                }
              },
              "required": [
                "dir"
              ]
            }
          }
        },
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
      "name": "workspaceGlobs",
      "path": [
        "boundaries",
        "workspaceGlobs"
      ],
      "description": "The `packages` list of a pnpm-workspace.yaml file. It reads only that list, with no YAML library.",
      "params": [
        "yaml"
      ],
      "input": {
        "type": "object",
        "properties": {
          "yaml": {
            "type": "string"
          }
        },
        "required": [
          "yaml"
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
      "name": "workspacePackages",
      "path": [
        "boundaries",
        "workspacePackages"
      ],
      "description": "The packages of the workspace in the folder `root`.",
      "params": [
        "root",
        "globs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "root": {
            "type": "string"
          },
          "globs": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "root"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/WorkspacePackage"
        }
      },
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "refuse": "its globs can name a folder outside the root"
      }
    },
    {
      "name": "workspaceScopes",
      "path": [
        "boundaries",
        "workspaceScopes"
      ],
      "description": "The scopes of the package names, for example \"@x\" for \"@x/a\", changed by the option `scopes`. A name with no scope gives no scope.",
      "params": [
        "packages",
        "opts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "packages": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "name": {
                  "type": "string",
                  "description": "The name in package.json."
                }
              },
              "required": [
                "name"
              ]
            }
          },
          "opts": {
            "anyOf": [
              {
                "type": "array",
                "items": {
                  "type": "string"
                }
              },
              {
                "type": "object",
                "properties": {
                  "add": {
                    "type": "array",
                    "items": {
                      "type": "string"
                    }
                  },
                  "remove": {
                    "type": "array",
                    "items": {
                      "type": "string"
                    }
                  }
                }
              }
            ]
          }
        },
        "required": [
          "packages"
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
    }
  ],
  "exempt": [],
  "others": {
    "classes": [],
    "values": 0,
    "types": 11
  }
};
