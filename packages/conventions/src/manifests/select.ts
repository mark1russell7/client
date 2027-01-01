// The manifest of @mark1russell7/conventions 0.75.7, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/conventions",
  "version": "0.75.7",
  "entry": "./select",
  "namespace": [
    "conventions",
    "select"
  ],
  "$defs": {
    "AffectedPackage": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "via": {
          "type": "string"
        }
      },
      "required": [
        "id",
        "via"
      ]
    },
    "Barrel": {
      "type": "object",
      "properties": {
        "sources": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "type": "string"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "x-procedures-codec": "map"
        },
        "all": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "local": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "x-procedures-codec": "set"
        }
      },
      "required": [
        "sources",
        "all",
        "local"
      ]
    },
    "BumpedPackage": {
      "type": "object",
      "properties": {
        "folder": {
          "type": "string"
        },
        "deps": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "via": {
          "type": "string"
        }
      },
      "required": [
        "folder",
        "deps",
        "via"
      ]
    },
    "ChangeReads": {
      "type": "object",
      "properties": {
        "env": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          }
        },
        "readFile": {
          "type": "object",
          "description": "One call of a pure procedure, as data, for the function (path: string) => string. It reads each parameter as {\"$ref\": \"<name>\"}: path.",
          "required": [
            "$proc"
          ],
          "properties": {
            "$proc": {
              "type": "array",
              "items": {
                "type": "string"
              },
              "minItems": 1
            },
            "input": {},
            "$when": {
              "const": "$never"
            }
          },
          "x-procedures-program": {
            "params": [
              "path"
            ],
            "inputs": [
              {
                "type": "string"
              }
            ],
            "output": {
              "type": "string"
            }
          }
        },
        "diff": {
          "type": "object",
          "description": "One call of a pure procedure, as data, for the function (form: DiffForm) => string. It reads each parameter as {\"$ref\": \"<name>\"}: form.",
          "required": [
            "$proc"
          ],
          "properties": {
            "$proc": {
              "type": "array",
              "items": {
                "type": "string"
              },
              "minItems": 1
            },
            "input": {},
            "$when": {
              "const": "$never"
            }
          },
          "x-procedures-program": {
            "params": [
              "form"
            ],
            "inputs": [
              {
                "$ref": "#/$defs/DiffForm"
              }
            ],
            "output": {
              "type": "string"
            }
          }
        }
      },
      "required": [
        "env",
        "readFile",
        "diff"
      ]
    },
    "ChangedFile": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string"
        },
        "status": {
          "type": "string"
        }
      },
      "required": [
        "path",
        "status"
      ]
    },
    "ConfigFacts": {
      "type": "object",
      "properties": {
        "dependencies": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The direct dependencies with a new version, or with a change at a depth. A caller that finds the tests of each one gives them as `users` of the change. With no `users`, one dependency selects each test."
        },
        "scripts": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The scripts of a `package.json` with a new command."
        },
        "fields": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The other fields of a `package.json` that changed: the settings of a tool. A module that reads one can change."
        },
        "words": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The words of the change: the dependencies, the scripts, the fields and the commands of the field `bin`. A workflow gives the name of its file."
        },
        "path": {
          "type": "string"
        },
        "folder": {
          "type": "string",
          "description": "A folder whose module resolution changed. Each test that loads a file of the folder is selected. The value `\"\"` is the root."
        },
        "every": {
          "type": "string",
          "description": "The reason why the change selects each test."
        }
      },
      "required": [
        "dependencies",
        "scripts",
        "fields",
        "words",
        "path"
      ]
    },
    "ConfigTexts": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string"
        },
        "before": {
          "type": "string"
        },
        "after": {
          "type": "string"
        }
      },
      "required": [
        "path"
      ]
    },
    "DiffForm": {
      "enum": [
        "lines",
        "paths"
      ]
    },
    "FileReason": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string"
        },
        "reason": {
          "type": "string"
        }
      },
      "required": [
        "path",
        "reason"
      ]
    },
    "GitSelectInput": {
      "type": "object",
      "properties": {
        "cwd": {
          "type": "string",
          "description": "The folder of the git checkout."
        },
        "base": {
          "type": "string",
          "description": "The base commit. The value `\"\"` is the first parent of HEAD: the checkout of a pull request is a merge commit."
        },
        "head": {
          "type": "string",
          "description": "The head commit. The value `\"\"` is the second parent of HEAD when the base is `\"\"`, else HEAD."
        },
        "root": {
          "type": "string",
          "description": "The workspace root from the repository root. The values `\"\"` and `.` are the repository root."
        },
        "global": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "More global globs, relative to the workspace root."
        },
        "jobs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/JobRule"
          },
          "description": "The rules of the jobs of the repository. The selection gives them after the shared jobs."
        },
        "tests": {
          "$ref": "#/$defs/TestRules",
          "description": "The rules of the test selection. With no rules, the selection has no field `tests`."
        },
        "traced": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "$ref": "#/$defs/TracedInputs"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "x-procedures-codec": "map",
          "description": "The traced inputs of the tests, from the last full run of the default branch."
        },
        "workflow": {
          "type": "string",
          "description": "The path of the workflow of this run from the repository root. With no value, each workflow is a global file."
        }
      },
      "required": [
        "cwd",
        "base",
        "head",
        "root"
      ]
    },
    "GlobalRule": {
      "type": "object",
      "properties": {
        "glob": {
          "type": "string"
        },
        "reason": {
          "type": "string"
        },
        "jobs": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The only jobs that read the file. With no value, a change to it selects everything."
        }
      },
      "required": [
        "glob",
        "reason"
      ]
    },
    "JobChoice": {
      "type": "object",
      "properties": {
        "workflow": {
          "type": "string"
        },
        "job": {
          "type": "string"
        },
        "run": {
          "type": "boolean"
        },
        "because": {
          "$ref": "#/$defs/SelectionCause"
        },
        "packages": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "required": [
        "workflow",
        "job",
        "run",
        "because",
        "packages"
      ]
    },
    "JobRule": {
      "type": "object",
      "properties": {
        "workflow": {
          "type": "string"
        },
        "job": {
          "type": "string"
        },
        "packages": {
          "enum": [
            "all",
            "none",
            "published"
          ],
          "description": "The value `all` is each package, `published` is each package with a release, and `none` is no package."
        },
        "paths": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "required": [
        "workflow",
        "job",
        "packages",
        "paths"
      ]
    },
    "KnownPass": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string"
        },
        "key": {
          "type": "string"
        },
        "pass": {
          "$ref": "#/$defs/TestEvent"
        }
      },
      "required": [
        "path",
        "key",
        "pass"
      ]
    },
    "LockfileChange": {
      "type": "object",
      "properties": {
        "everything": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The reason why the change selects everything, or `null` when `importers` has the full effect."
        },
        "importers": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LockfileImporter"
          }
        }
      },
      "required": [
        "everything",
        "importers"
      ]
    },
    "LockfileImporter": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The folder of the package from the workspace root, as in the lockfile. The root is `.`."
        },
        "deps": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The direct dependencies whose version, or whose own dependencies at a depth, changed."
        }
      },
      "required": [
        "id",
        "deps"
      ]
    },
    "PackageScriptRule": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "paths": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The globs of the files that the script reads in the folder of its package. They start at that folder."
        },
        "reads": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "description": "The globs of the files that the script of a package reads outside its folder, by the id of the package. They start at the repository root."
        }
      },
      "required": [
        "name",
        "paths"
      ]
    },
    "ReachCause": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "files"
            }
          },
          "required": [
            "kind"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "global"
            },
            "files": {
              "type": "array",
              "items": {
                "type": "object",
                "properties": {
                  "path": {
                    "type": "string"
                  },
                  "reason": {
                    "type": "string"
                  }
                },
                "required": [
                  "path",
                  "reason"
                ]
              }
            }
          },
          "required": [
            "kind",
            "files"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "unplaced"
            },
            "files": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "kind",
            "files"
          ]
        }
      ]
    },
    "ReachChange": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string"
        },
        "users": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "x-procedures-codec": "set",
          "description": "The tests that use the changed part of the file, from a graph of the exports. With a value, the import closures have no effect for this change. Give it only for a file that the graph can read."
        },
        "words": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names that the change touches: a package, a program, a script. A test whose text has one as a whole word is selected."
        },
        "folder": {
          "type": "string",
          "description": "A folder whose module resolution changed. Each test that loads a file of the folder is selected. The value `\"\"` is the root."
        },
        "dependencies": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The dependencies that the change gives a new version (`configFacts`). The import closures do not show their tests, and a test can start a dependency as a tool. So with one dependency and no `users`, the change selects each test."
        },
        "every": {
          "type": "string",
          "description": "The reason why the change selects each test."
        }
      },
      "required": [
        "path"
      ]
    },
    "ReachChoice": {
      "type": "object",
      "properties": {
        "everything": {
          "type": "boolean",
          "description": "The value `true` tells that each test runs."
        },
        "because": {
          "$ref": "#/$defs/ReachCause",
          "description": "The cause of the choice."
        },
        "unplaced": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "Each file with no place, also when another file is the cause."
        },
        "count": {
          "type": "number",
          "description": "The count of the tests of the input."
        },
        "selected": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ReachPick"
          },
          "description": "The selected tests, in the order of the input."
        }
      },
      "required": [
        "everything",
        "because",
        "unplaced",
        "count",
        "selected"
      ]
    },
    "ReachGate": {
      "type": "object",
      "properties": {
        "file": {
          "type": "string"
        },
        "globs": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "excludes": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The globs of the files that the test does not read. In the mark, each one starts with `!`."
        }
      },
      "required": [
        "file",
        "globs",
        "excludes"
      ]
    },
    "ReachInput": {
      "type": "object",
      "properties": {
        "tests": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ReachTest"
          }
        },
        "changes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ReachChange"
          }
        },
        "always": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The globs of the files that each test reads. A change to such a file selects each test."
        },
        "known": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The globs of the files that no test reads, except a test with a mark. Such a file has a place, and it selects nothing."
        }
      },
      "required": [
        "tests",
        "changes"
      ]
    },
    "ReachPick": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string",
          "description": "The path of the test file."
        },
        "via": {
          "type": "string",
          "description": "The changed file that selects the test."
        },
        "way": {
          "$ref": "#/$defs/ReachWay",
          "description": "The way from the changed file to the test."
        },
        "match": {
          "type": "string",
          "description": "The glob or the word of the way."
        }
      },
      "required": [
        "path",
        "via",
        "way"
      ]
    },
    "ReachTable": {
      "type": "object",
      "properties": {
        "tests": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The test files, in their order."
        },
        "sets": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "Each distinct set of tests, one time: a bit for each test in base64. The lowest bit of the first byte is the first test."
        },
        "files": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "The number of the set of each path: a test file itself, and each file of an import closure."
        },
        "globs": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "The number of the set of each glob of the inputs."
        },
        "gates": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ReachGate"
          }
        }
      },
      "required": [
        "tests",
        "sets",
        "files",
        "globs",
        "gates"
      ]
    },
    "ReachTest": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string"
        },
        "loads": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "x-procedures-codec": "set",
          "description": "The import closure of the test: each file that it loads."
        },
        "inputs": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The globs of the declared inputs of the test."
        },
        "scans": {
          "$ref": "#/$defs/ScanGlobs",
          "description": "The globs of the files that the test scans as text (`scanGlobs`)."
        },
        "text": {
          "type": "string",
          "description": "The text of the test. Only the words of a change (`ReachChange.words`) read it."
        }
      },
      "required": [
        "path",
        "loads"
      ]
    },
    "ReachWay": {
      "enum": [
        "folder",
        "import",
        "input",
        "scan",
        "snapshot",
        "test",
        "user",
        "word"
      ]
    },
    "Readers": {
      "type": "object",
      "properties": {
        "loaders": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "x-procedures-codec": "set"
        },
        "walkers": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "x-procedures-codec": "set"
        }
      },
      "required": [
        "loaders",
        "walkers"
      ]
    },
    "References": {
      "type": "object",
      "properties": {
        "names": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "x-procedures-codec": "set"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "x-procedures-codec": "map"
        },
        "mentions": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "x-procedures-codec": "set"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "x-procedures-codec": "map"
        },
        "paths": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "x-procedures-codec": "set"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "x-procedures-codec": "map"
        },
        "trees": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "x-procedures-codec": "set"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "x-procedures-codec": "map"
        },
        "folders": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "x-procedures-codec": "set"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "x-procedures-codec": "map"
        },
        "addresses": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "x-procedures-codec": "set"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "x-procedures-codec": "map",
          "description": "The code readers of each address of a site: a literal that starts with \"/\"."
        },
        "through": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "x-procedures-codec": "set"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "x-procedures-codec": "map",
          "description": "The loaders of each barrel that import only its re-exported names. Such a loader also loads the source of each name. So a change that comes to the barrel from another module does not come to the loader through the barrel."
        }
      },
      "required": [
        "names",
        "mentions",
        "paths",
        "trees",
        "folders",
        "addresses",
        "through"
      ]
    },
    "ResultLimits": {
      "type": "object",
      "properties": {
        "now": {
          "type": "number",
          "description": "The time of the read, as milliseconds of the Unix epoch."
        },
        "maxAgeMs": {
          "type": "number",
          "description": "The age at which a result ends. The environment can have a change that the caller does not declare."
        }
      },
      "required": [
        "now",
        "maxAgeMs"
      ]
    },
    "ResultShadow": {
      "type": "object",
      "properties": {
        "tests": {
          "type": "number",
          "description": "The count of the test files with a key and a result in the run."
        },
        "known": {
          "type": "number",
          "description": "The count of these files that had a known pass before the run."
        },
        "ms": {
          "type": "number",
          "description": "The time of the files in this run, and the part of the files with a known pass."
        },
        "savedMs": {
          "type": "number"
        },
        "misses": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/KnownPass"
          },
          "description": "Each test that failed and that had a known pass: a skip by the key hides this failure."
        }
      },
      "required": [
        "tests",
        "known",
        "ms",
        "savedMs",
        "misses"
      ]
    },
    "ScanGlobs": {
      "type": "object",
      "properties": {
        "globs": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "excludes": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The globs of the files that the test does not read. In the mark, each one starts with `!`."
        }
      },
      "required": [
        "globs",
        "excludes"
      ]
    },
    "ScanPick": {
      "type": "object",
      "properties": {
        "glob": {
          "type": "string"
        },
        "path": {
          "type": "string"
        },
        "via": {
          "type": "string"
        }
      },
      "required": [
        "glob",
        "path",
        "via"
      ]
    },
    "ScriptCause": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "none"
            }
          },
          "required": [
            "kind"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "paths"
            },
            "files": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "kind",
            "files"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "enum": [
                "global",
                "unplaced"
              ]
            },
            "files": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "kind",
            "files"
          ]
        }
      ]
    },
    "ScriptChoice": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "package": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The id of the package of a package script, or `null` for a script of the repository."
        },
        "run": {
          "type": "boolean"
        },
        "because": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "none"
                }
              },
              "required": [
                "kind"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "paths"
                },
                "files": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                }
              },
              "required": [
                "kind",
                "files"
              ]
            }
          ]
        }
      },
      "required": [
        "name",
        "package",
        "run",
        "because"
      ]
    },
    "ScriptPick": {
      "type": "object",
      "properties": {
        "because": {
          "$ref": "#/$defs/ScriptCause",
          "description": "The reason why the script runs, or why it does not run."
        },
        "run": {
          "type": "boolean"
        },
        "name": {
          "type": "string"
        },
        "package": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The id of the package of a package script, or `null` for a script of the repository."
        }
      },
      "required": [
        "because",
        "run",
        "name",
        "package"
      ]
    },
    "ScriptRule": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "paths": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "not": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The globs of the files that `paths` names and the script does not read."
        }
      },
      "required": [
        "name",
        "paths"
      ]
    },
    "SelectInput": {
      "type": "object",
      "properties": {
        "base": {
          "type": "string"
        },
        "head": {
          "type": "string"
        },
        "files": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ChangedFile"
          }
        },
        "root": {
          "type": "string",
          "description": "The workspace root from the repository root, with `/`. The value `\"\"` is the repository root."
        },
        "packages": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/WorkspacePackage"
          }
        },
        "jobs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/JobRule"
          }
        },
        "global": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/GlobalRule"
          }
        },
        "repositoryGlobal": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/GlobalRule"
          }
        },
        "lockfile": {
          "$ref": "#/$defs/LockfileChange",
          "description": "The change of the lockfile. With no value, a change to the lockfile selects everything."
        },
        "versions": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The changed manifests, from the repository root, that changed only in versions. `lockfile` has their effect."
        },
        "run": {
          "$ref": "#/$defs/WorkflowClosure",
          "description": "The workflows that this run loads. With no value, a change to each workflow selects everything."
        },
        "unplaced": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/FileReason"
          },
          "description": "The changed files that no rule of the caller places (`selectWork`). Such a file selects everything."
        }
      },
      "required": [
        "base",
        "head",
        "files",
        "root",
        "packages"
      ]
    },
    "SelectScriptsInput": {
      "type": "object",
      "properties": {
        "files": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The changed files. The paths start at the repository root and have `/`."
        },
        "scripts": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ScriptRule"
          }
        },
        "packageScripts": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PackageScriptRule"
          }
        },
        "packages": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the packages: the folder of each package from the repository root, and `.` for the root (`readWorkspace`)."
        }
      },
      "required": [
        "files"
      ]
    },
    "SelectedTest": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string"
        },
        "via": {
          "type": "string"
        }
      },
      "required": [
        "path",
        "via"
      ]
    },
    "Selection": {
      "type": "object",
      "properties": {
        "format": {
          "const": "selection/1"
        },
        "base": {
          "type": "string"
        },
        "head": {
          "type": "string"
        },
        "everything": {
          "type": "boolean",
          "description": "The value `true` tells that a global file, or a file that the selector cannot place, selects everything."
        },
        "global": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/FileReason"
          }
        },
        "unplaced": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/FileReason"
          }
        },
        "tools": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ToolFile"
          }
        },
        "lockfile": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LockfileImporter"
          },
          "description": "The packages whose resolved dependencies changed. It is absent when the lockfile did not change, or has no read."
        },
        "files": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "path": {
                "type": "string"
              },
              "status": {
                "type": "string"
              },
              "package": {
                "anyOf": [
                  {
                    "type": "null"
                  },
                  {
                    "type": "string"
                  }
                ]
              }
            },
            "required": [
              "path",
              "status",
              "package"
            ]
          }
        },
        "packages": {
          "type": "object",
          "properties": {
            "all": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "changed": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "affected": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/AffectedPackage"
              }
            }
          },
          "required": [
            "all",
            "changed",
            "affected"
          ]
        },
        "jobs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/JobChoice"
          }
        },
        "tests": {
          "$ref": "#/$defs/TestChoice",
          "description": "The test files that the change can affect (`select-tests.ts`). It is absent when the caller gives no test rules."
        }
      },
      "required": [
        "format",
        "base",
        "head",
        "everything",
        "global",
        "unplaced",
        "tools",
        "files",
        "packages",
        "jobs"
      ]
    },
    "SelectionCause": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "global"
            },
            "files": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "kind",
            "files"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "none"
            }
          },
          "required": [
            "kind"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "packages"
            },
            "packages": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "kind",
            "packages"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "paths"
            },
            "files": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "kind",
            "files"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "tools"
            },
            "files": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "kind",
            "files"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "unplaced"
            },
            "files": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "kind",
            "files"
          ]
        }
      ]
    },
    "SelectionNoRead": {
      "type": "object",
      "properties": {
        "format": {
          "const": "selection/1"
        },
        "noRead": {
          "type": "string"
        }
      },
      "required": [
        "format",
        "noRead"
      ]
    },
    "TestCause": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "files"
            }
          },
          "required": [
            "kind"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "global"
            },
            "files": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "kind",
            "files"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "loader"
            },
            "file": {
              "type": "string"
            },
            "chain": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "kind",
            "file",
            "chain"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "not-code"
            },
            "files": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "kind",
            "files"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "unplaced"
            },
            "files": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "kind",
            "files"
          ]
        }
      ]
    },
    "TestChange": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string"
        },
        "status": {
          "type": "string"
        },
        "via": {
          "type": "string",
          "description": "The changed file that the record names for the tests of this change. The default is `path`."
        }
      },
      "required": [
        "path",
        "status"
      ]
    },
    "TestChoice": {
      "type": "object",
      "properties": {
        "everything": {
          "type": "boolean"
        },
        "because": {
          "$ref": "#/$defs/TestCause"
        },
        "count": {
          "type": "number",
          "description": "The count of the test files of the tree."
        },
        "traced": {
          "type": "number",
          "description": "The count of the test files with traced inputs. With no value, the selection has no trace."
        },
        "selected": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SelectedTest"
          }
        },
        "scans": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ScanPick"
          },
          "description": "Each scan gate of the change with its reason, also with `everything`. Each of them is also in `selected`, but not with `everything`."
        }
      },
      "required": [
        "everything",
        "because",
        "count",
        "selected",
        "scans"
      ]
    },
    "TestEvent": {
      "type": "object",
      "properties": {
        "run": {
          "type": "string"
        },
        "at": {
          "type": "number"
        },
        "ms": {
          "type": "number"
        }
      },
      "required": [
        "run",
        "at",
        "ms"
      ]
    },
    "TestFacts": {
      "type": "object",
      "properties": {
        "because": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "files"
                }
              },
              "required": [
                "kind"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "global"
                },
                "files": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                }
              },
              "required": [
                "kind",
                "files"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "loader"
                },
                "file": {
                  "type": "string"
                },
                "chain": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                }
              },
              "required": [
                "kind",
                "file",
                "chain"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "not-code"
                },
                "files": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                }
              },
              "required": [
                "kind",
                "files"
              ]
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "const": "unplaced"
                },
                "files": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                }
              },
              "required": [
                "kind",
                "files"
              ]
            }
          ]
        },
        "packages": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/TestPackage"
          }
        },
        "changes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/TestChange"
          }
        },
        "data": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The changed files whose effect the caller knows: the lockfile, a manifest with new versions, and a workflow of another run. Such a file selects only the tests that read it."
        },
        "bumped": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/BumpedPackage"
          },
          "description": "The packages whose resolved dependencies changed. Each test of such a package runs, and each test that loads a file with a changed dependency."
        }
      },
      "required": [
        "packages",
        "changes",
        "data",
        "bumped"
      ]
    },
    "TestKey": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string"
        },
        "key": {
          "type": "string"
        },
        "files": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "required": [
        "path",
        "key",
        "files"
      ]
    },
    "TestKeyInput": {
      "type": "object",
      "properties": {
        "ids": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "type": "string"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "x-procedures-codec": "map",
          "description": "The content id of each path, for example the blob id of git. A path with no id is an error."
        },
        "lockfile": {
          "type": "object",
          "properties": {
            "path": {
              "type": "string"
            },
            "text": {
              "type": "string"
            }
          },
          "required": [
            "path",
            "text"
          ],
          "description": "The path and the text of the lockfile. With no value, the lockfile is a file as each other file."
        },
        "env": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The declared environment: each fact that can change a result, for example the version of Node.js and the system."
        },
        "paths": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "Each path of the tree, from the repository root."
        },
        "texts": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "type": "string"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "x-procedures-codec": "map",
          "description": "The text of each file that is not inert. A file with no text here (a binary file) names no file."
        },
        "packages": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/TestPackage"
          }
        },
        "rules": {
          "$ref": "#/$defs/TestRules"
        },
        "traced": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "$ref": "#/$defs/TracedInputs"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "x-procedures-codec": "map",
          "description": "The files that each test file reads at run time, from a full run. They only add tests to the selection."
        }
      },
      "required": [
        "ids",
        "env",
        "paths",
        "texts",
        "packages",
        "rules"
      ]
    },
    "TestOutcome": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string"
        },
        "passed": {
          "type": "boolean"
        },
        "ms": {
          "type": "number",
          "description": "The time of the test file in milliseconds."
        }
      },
      "required": [
        "path",
        "passed",
        "ms"
      ]
    },
    "TestPackage": {
      "type": "object",
      "properties": {
        "folder": {
          "type": "string"
        },
        "name": {
          "type": "string"
        }
      },
      "required": [
        "folder",
        "name"
      ]
    },
    "TestPick": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string",
          "description": "The path of the test file. It starts at the workspace root, as in the tree and in the graph."
        },
        "via": {
          "type": "string",
          "description": "The changed file that selects the test. It starts at the repository root, as in the input."
        },
        "way": {
          "enum": [
            "everything",
            "folder",
            "graph",
            "import",
            "input",
            "scan",
            "snapshot",
            "test",
            "user",
            "word"
          ],
          "description": "The way from the changed file to the test."
        },
        "match": {
          "type": "string",
          "description": "The glob or the word of the way."
        }
      },
      "required": [
        "path",
        "via",
        "way"
      ]
    },
    "TestResult": {
      "type": "object",
      "properties": {
        "key": {
          "type": "string"
        },
        "path": {
          "type": "string"
        },
        "pass": {
          "$ref": "#/$defs/TestEvent"
        },
        "fail": {
          "$ref": "#/$defs/TestEvent"
        }
      },
      "required": [
        "key",
        "path"
      ]
    },
    "TestRules": {
      "type": "object",
      "properties": {
        "tests": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "inert": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The inert files load no code: a name in them is text. A change to one selects the tests that read it."
        },
        "global": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "More global globs: a change to such a file selects everything."
        },
        "routes": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The routes of the pages of a site, each as `<glob> <address>`. CI.md, \"The test selection\", has an example. Each `*` of the address takes the segment of a `*` of the glob, in order. The graph can follow a page with a route. The tests that name its address, a start of it or a path under it load it."
        }
      },
      "required": [
        "tests",
        "inert",
        "global"
      ]
    },
    "TestSelectInput": {
      "type": "object",
      "properties": {
        "changes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/TestChange"
          }
        },
        "paths": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "Each path of the tree, from the repository root."
        },
        "texts": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "type": "string"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "x-procedures-codec": "map",
          "description": "The text of each file that is not inert. A file with no text here (a binary file) names no file."
        },
        "packages": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/TestPackage"
          }
        },
        "rules": {
          "$ref": "#/$defs/TestRules"
        },
        "data": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The changed files whose effect the caller knows: the lockfile, a manifest with new versions, and a workflow of another run. Such a file selects only the tests that read it."
        },
        "bumped": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/BumpedPackage"
          },
          "description": "The packages whose resolved dependencies changed. Each test of such a package runs, and each test that loads a file with a changed dependency."
        },
        "traced": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "$ref": "#/$defs/TracedInputs"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "x-procedures-codec": "map",
          "description": "The files that each test file reads at run time, from a full run. They only add tests to the selection."
        },
        "refs": {
          "$ref": "#/$defs/References",
          "description": "The references of `referencesOf`, for a caller that asks for more than one change of the same tree."
        }
      },
      "required": [
        "changes",
        "paths",
        "texts",
        "packages",
        "rules"
      ]
    },
    "TextChange": {
      "type": "object",
      "properties": {
        "paths": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "added": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "required": [
        "paths",
        "added"
      ]
    },
    "ToolFile": {
      "type": "object",
      "properties": {
        "jobs": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "path": {
          "type": "string"
        },
        "reason": {
          "type": "string"
        }
      },
      "required": [
        "jobs",
        "path",
        "reason"
      ]
    },
    "TracedInputs": {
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
    "WorkChoice": {
      "type": "object",
      "properties": {
        "everything": {
          "type": "boolean",
          "description": "The value `true` tells that a global file or a file with no place selects everything."
        },
        "unplaced": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/FileReason"
          },
          "description": "The files that no rule places."
        },
        "jobs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/JobChoice"
          },
          "description": "Each job of the rules, with its reason."
        },
        "scripts": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ScriptPick"
          },
          "description": "Each script of the rules, with its reason."
        },
        "tests": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/TestPick"
          },
          "description": "The selected test files, in the order of the tree."
        },
        "testCount": {
          "type": "number",
          "description": "The count of the test files of the input."
        },
        "selection": {
          "$ref": "#/$defs/Selection",
          "description": "The record of `select`: the packages, the global files and the files of the tools."
        }
      },
      "required": [
        "everything",
        "unplaced",
        "jobs",
        "scripts",
        "tests",
        "testCount",
        "selection"
      ]
    },
    "WorkInput": {
      "type": "object",
      "properties": {
        "scripts": {
          "$ref": "#/$defs/WorkScripts"
        },
        "tests": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "reach": {
                  "$ref": "#/$defs/WorkReach"
                }
              },
              "required": [
                "reach"
              ]
            },
            {
              "type": "object",
              "properties": {
                "tree": {
                  "$ref": "#/$defs/WorkTree"
                }
              },
              "required": [
                "tree"
              ]
            }
          ],
          "description": "The test files with the graph of the names, or with the import graph of the caller. With no value, the choice has no test."
        },
        "packages": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/WorkspacePackage"
          }
        },
        "base": {
          "type": "string"
        },
        "head": {
          "type": "string"
        },
        "files": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ChangedFile"
          }
        },
        "root": {
          "type": "string",
          "description": "The workspace root from the repository root, with `/`. The value `\"\"` is the repository root."
        },
        "jobs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/JobRule"
          }
        },
        "global": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/GlobalRule"
          }
        },
        "repositoryGlobal": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/GlobalRule"
          }
        },
        "lockfile": {
          "$ref": "#/$defs/LockfileChange",
          "description": "The change of the lockfile. With no value, a change to the lockfile selects everything."
        },
        "versions": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The changed manifests, from the repository root, that changed only in versions. `lockfile` has their effect."
        },
        "run": {
          "$ref": "#/$defs/WorkflowClosure",
          "description": "The workflows that this run loads. With no value, a change to each workflow selects everything."
        }
      },
      "required": [
        "packages",
        "base",
        "head",
        "files",
        "root"
      ]
    },
    "WorkReach": {
      "type": "object",
      "properties": {
        "facts": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ReachChange"
          },
          "description": "The facts of the changed files that the caller knows (`configFacts`, or a graph of the exports)."
        },
        "tests": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ReachTest"
          }
        },
        "always": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The globs of the files that each test reads. A change to such a file selects each test."
        },
        "known": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The globs of the files that no test reads, except a test with a mark. Such a file has a place, and it selects nothing."
        }
      },
      "required": [
        "tests"
      ]
    },
    "WorkScripts": {
      "type": "object",
      "properties": {
        "unread": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "scripts": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ScriptRule"
          }
        },
        "packageScripts": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PackageScriptRule"
          }
        }
      }
    },
    "WorkTree": {
      "type": "object",
      "properties": {
        "paths": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "Each path of the tree, from the repository root."
        },
        "texts": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "type": "string"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "x-procedures-codec": "map",
          "description": "The text of each file that is not inert. A file with no text here (a binary file) names no file."
        },
        "rules": {
          "$ref": "#/$defs/TestRules"
        },
        "traced": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "$ref": "#/$defs/TracedInputs"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "x-procedures-codec": "map",
          "description": "The files that each test file reads at run time, from a full run. They only add tests to the selection."
        },
        "refs": {
          "$ref": "#/$defs/References",
          "description": "The references of `referencesOf`, for a caller that asks for more than one change of the same tree."
        }
      },
      "required": [
        "paths",
        "texts",
        "rules"
      ]
    },
    "WorkflowClosure": {
      "type": "object",
      "properties": {
        "workflows": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "actions": {
          "type": "boolean",
          "description": "The value `true` tells that a workflow of the run names a local action."
        }
      },
      "required": [
        "workflows",
        "actions"
      ]
    },
    "WorkspacePackage": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "name": {
          "type": "string"
        },
        "private": {
          "type": "boolean",
          "description": "The value `true` tells that the package is private, so it has no release."
        },
        "deps": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ids of the packages of the workspace that this package depends on, in each dependency field."
        }
      },
      "required": [
        "id",
        "name",
        "private",
        "deps"
      ]
    }
  },
  "procedures": [
    {
      "name": "addedLines",
      "path": [
        "conventions",
        "select",
        "addedLines"
      ],
      "description": "This function gives the added lines of a unified diff, with no mark. It counts the lines of each hunk. Thus the added line `++count` is a line, and the header `+++ b/file` is not.",
      "params": [
        "diff"
      ],
      "input": {
        "type": "object",
        "properties": {
          "diff": {
            "type": "string"
          }
        },
        "required": [
          "diff"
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
      "name": "addressReaders",
      "path": [
        "conventions",
        "select",
        "addressReaders"
      ],
      "description": "This function gives each code reader of an address: a literal that starts it, or that is a path under it.",
      "params": [
        "address",
        "refs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "address": {
            "type": "string"
          },
          "refs": {
            "$ref": "#/$defs/References"
          }
        },
        "required": [
          "address",
          "refs"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "x-procedures-codec": "set"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "affectedPackages",
      "path": [
        "conventions",
        "select",
        "affectedPackages"
      ],
      "description": "This function gives the changed packages and each package that depends on one of them. For a dependent, `via` is the first changed package, in the order of the code units, that it depends on.",
      "params": [
        "changed",
        "packages"
      ],
      "input": {
        "type": "object",
        "properties": {
          "changed": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "packages": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/WorkspacePackage"
            }
          }
        },
        "required": [
          "changed",
          "packages"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/AffectedPackage"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "barrelOf",
      "path": [
        "conventions",
        "select",
        "barrelOf"
      ],
      "description": "This function gives the re-exports of a module text, or `undefined` when the text re-exports nothing.",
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
            "$ref": "#/$defs/Barrel"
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
      "name": "buildReferences",
      "path": [
        "conventions",
        "select",
        "buildReferences"
      ],
      "description": "This function gives the references of each reader. A reader is a file with a text. Each reader refers to the names in its text, except a config in code. A code reader also refers to the paths and the folders of its literals. It also refers to the entries of each package that it names, and to the file of each command that it starts. A code reader that lists folders walks its own folder. The `isInert` files are not readers.",
      "params": [
        "input",
        "isInert",
        "isConfig"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "type": "object",
            "properties": {
              "paths": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "description": "Each path of the tree, from the repository root."
              },
              "texts": {
                "type": "array",
                "items": {
                  "type": "array",
                  "prefixItems": [
                    {
                      "type": "string"
                    },
                    {
                      "type": "string"
                    }
                  ],
                  "minItems": 2,
                  "maxItems": 2
                },
                "x-procedures-codec": "map",
                "description": "The text of each file that is not inert. A file with no text here (a binary file) names no file."
              },
              "packages": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/TestPackage"
                }
              }
            },
            "required": [
              "paths",
              "texts",
              "packages"
            ]
          },
          "isInert": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (path: string) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: path.",
            "required": [
              "$proc"
            ],
            "properties": {
              "$proc": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "minItems": 1
              },
              "input": {},
              "$when": {
                "const": "$never"
              }
            },
            "x-procedures-program": {
              "params": [
                "path"
              ],
              "inputs": [
                {
                  "type": "string"
                }
              ],
              "output": {
                "type": "boolean"
              }
            }
          },
          "isConfig": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (path: string) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: path.",
            "required": [
              "$proc"
            ],
            "properties": {
              "$proc": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "minItems": 1
              },
              "input": {},
              "$when": {
                "const": "$never"
              }
            },
            "x-procedures-program": {
              "params": [
                "path"
              ],
              "inputs": [
                {
                  "type": "string"
                }
              ],
              "output": {
                "type": "boolean"
              }
            }
          }
        },
        "required": [
          "input",
          "isInert"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/References"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "changedLists",
      "path": [
        "conventions",
        "select",
        "changedLists"
      ],
      "description": "This function gives the folders whose list a new or a removed file changes. The list of its own folder changes. A folder with no other file is new or gone with the change. Then the list of its parent changes too. `paths` is the tree after the change. The procedure calls the function that it gives with the inputs path, and gives the result.",
      "params": [
        "changes",
        "paths"
      ],
      "secondCall": [
        "path"
      ],
      "input": {
        "type": "object",
        "properties": {
          "changes": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "path": {
                  "type": "string"
                },
                "status": {
                  "type": "string"
                }
              },
              "required": [
                "path",
                "status"
              ]
            },
            "x-procedures-codec": "iterable"
          },
          "paths": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "x-procedures-codec": "iterable"
          },
          "path": {
            "type": "string"
          }
        },
        "required": [
          "changes",
          "paths",
          "path"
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
      "name": "configFacts",
      "path": [
        "conventions",
        "select",
        "configFacts"
      ],
      "description": "This function gives the facts of a changed config, or `undefined` for a file that it does not know as a config. The lockfile gives its changed dependencies. The file `pnpm-workspace.yaml` selects each test. A `package.json` with a change of the module resolution gives its folder. A workflow gives its file name as a word.",
      "params": [
        "texts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "texts": {
            "$ref": "#/$defs/ConfigTexts"
          }
        },
        "required": [
          "texts"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/ConfigFacts"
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
      "name": "dependencyOnly",
      "path": [
        "conventions",
        "select",
        "dependencyOnly"
      ],
      "description": "This function tells that a manifest (`package.json` or `pnpm-workspace.yaml`) changed only in fields that the lockfile resolves. It gives `false` for a text that it cannot read, and for a file that is new or removed.",
      "params": [
        "path",
        "base",
        "head"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string"
          },
          "base": {
            "type": "string"
          },
          "head": {
            "type": "string"
          }
        },
        "required": [
          "path",
          "base",
          "head"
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
      "name": "globTest",
      "path": [
        "conventions",
        "select",
        "globTest"
      ],
      "description": "This function gives a test of a path from globs. The procedure calls the function that it gives with the inputs path, and gives the result.",
      "params": [
        "globs"
      ],
      "secondCall": [
        "path"
      ],
      "input": {
        "type": "object",
        "properties": {
          "globs": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "path": {
            "type": "string"
          }
        },
        "required": [
          "globs",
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
      "name": "isReachTable",
      "path": [
        "conventions",
        "select",
        "isReachTable"
      ],
      "description": "This function tells if a value, for example of a saved file, is a complete reach table. Each number names a set, each set has a bit for each test, and each gate has its globs. A cut table is not a table, so it cannot give fewer tests.",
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
        "type": "boolean"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "joinResults",
      "path": [
        "conventions",
        "select",
        "joinResults"
      ],
      "description": "This function joins stores. Each order of the stores gives the same result.",
      "params": [
        "stores"
      ],
      "input": {
        "type": "object",
        "properties": {
          "stores": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "array",
                "prefixItems": [
                  {
                    "type": "string"
                  },
                  {
                    "$ref": "#/$defs/TestResult"
                  }
                ],
                "minItems": 2,
                "maxItems": 2
              },
              "x-procedures-codec": "map"
            },
            "x-procedures-codec": "iterable"
          }
        },
        "required": [
          "stores"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "prefixItems": [
            {
              "type": "string"
            },
            {
              "$ref": "#/$defs/TestResult"
            }
          ],
          "minItems": 2,
          "maxItems": 2
        },
        "x-procedures-codec": "map"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "knownPasses",
      "path": [
        "conventions",
        "select",
        "knownPasses"
      ],
      "description": "This function gives each test with a known pass, in the order of the keys. A pass that is too old, a pass from a time after `now` and a key with a failure give no known pass.",
      "params": [
        "keys",
        "store",
        "limits"
      ],
      "input": {
        "type": "object",
        "properties": {
          "keys": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/TestKey"
            }
          },
          "store": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "$ref": "#/$defs/TestResult"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map"
          },
          "limits": {
            "$ref": "#/$defs/ResultLimits"
          }
        },
        "required": [
          "keys",
          "store",
          "limits"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/KnownPass"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "listsOf",
      "path": [
        "conventions",
        "select",
        "listsOf"
      ],
      "description": "This function gives the names in each folder that a test lists: the files and the folders of the tree, sorted.",
      "params": [
        "folders",
        "paths"
      ],
      "input": {
        "type": "object",
        "properties": {
          "folders": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "x-procedures-codec": "iterable"
          },
          "paths": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "folders",
          "paths"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "prefixItems": [
            {
              "type": "string"
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ],
          "minItems": 2,
          "maxItems": 2
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "literalsIn",
      "path": [
        "conventions",
        "select",
        "literalsIn"
      ],
      "description": "This function gives each string literal of a code text.",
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
      "name": "lockfileChange",
      "path": [
        "conventions",
        "select",
        "lockfileChange"
      ],
      "description": "This function compares two texts of a lockfile. A package of the workspace is in the result when a direct dependency changed. It is also in the result when its closure has a new package or a changed entry. The closure of the head is sufficient: a package that goes out of a closure changes the entry of its parent. The text `undefined` is a file that is not there.",
      "params": [
        "base",
        "head"
      ],
      "input": {
        "type": "object",
        "properties": {
          "base": {
            "type": "string"
          },
          "head": {
            "type": "string"
          }
        },
        "required": [
          "base",
          "head"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LockfileChange"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "lockfileClosures",
      "path": [
        "conventions",
        "select",
        "lockfileClosures"
      ],
      "description": "This function gives the resolved dependencies of each package of a workspace, at each depth. A dependency is an entry of the lockfile, as JSON text by its key. A setting of the lockfile is an entry of each package. A text that is not a lockfile gives an error.",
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
          "type": "array",
          "prefixItems": [
            {
              "type": "string"
            },
            {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "type": "string"
              }
            }
          ],
          "minItems": 2,
          "maxItems": 2
        },
        "x-procedures-codec": "map"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "namedImports",
      "path": [
        "conventions",
        "select",
        "namedImports"
      ],
      "description": "This function gives the named imports of a code text: the specifier and the imported names of each.",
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
          "type": "object",
          "properties": {
            "spec": {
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
            "spec",
            "names"
          ]
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "namesIn",
      "path": [
        "conventions",
        "select",
        "namesIn"
      ],
      "description": "This function gives each name in a text. A token `a.b.ts` also gives `b.ts`, so a prefix does not hide a name.",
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
        },
        "x-procedures-codec": "set"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "namesOf",
      "path": [
        "conventions",
        "select",
        "namesOf"
      ],
      "description": "The names of a file in the text of a reader. A file `a.ts` is also `a.js`: the import of TypeScript source names it so.",
      "params": [
        "path"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string"
          }
        },
        "required": [
          "path"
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
      "name": "packageEntries",
      "path": [
        "conventions",
        "select",
        "packageEntries"
      ],
      "description": "This function gives the files of an import of a package name, from the fields `PACKAGE_ENTRY_FIELDS` of its `package.json`. It gives `undefined` when it cannot place each entry (no JSON, a pattern with `*`, a missing file): then each file of the package folder is an entry.",
      "params": [
        "text",
        "folder",
        "files"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "folder": {
            "type": "string"
          },
          "files": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "x-procedures-codec": "set"
          }
        },
        "required": [
          "text",
          "folder",
          "files"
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
      "name": "packageFolderOf",
      "path": [
        "conventions",
        "select",
        "packageFolderOf"
      ],
      "description": "This function gives the folder of a package that holds a path, or \"\" for no package.",
      "params": [
        "path",
        "folders"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string"
          },
          "folders": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "path",
          "folders"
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
      "name": "packageLoads",
      "path": [
        "conventions",
        "select",
        "packageLoads"
      ],
      "description": "This function tells if a `package.json` text loads a file by `PACKAGE_LOAD_FIELDS`. A text that is not JSON loads each file.",
      "params": [
        "text",
        "path"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "path": {
            "type": "string"
          }
        },
        "required": [
          "text",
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
      "name": "packageOf",
      "path": [
        "conventions",
        "select",
        "packageOf"
      ],
      "description": "This function gives the id of the package of a path from the workspace root: the deepest package folder that holds it, else the root.",
      "params": [
        "path",
        "ids"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string"
          },
          "ids": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "path",
          "ids"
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
      "name": "pageLoads",
      "path": [
        "conventions",
        "select",
        "pageLoads"
      ],
      "description": "This function tells if a page loads a file. A relative address must come to the path of the file. An address from the root of a site goes by a route that the graph does not see. So one of the names of the file is sufficient.",
      "params": [
        "text",
        "page",
        "path"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "page": {
            "type": "string"
          },
          "path": {
            "type": "string"
          }
        },
        "required": [
          "text",
          "page",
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
      "name": "pageShows",
      "path": [
        "conventions",
        "select",
        "pageShows"
      ],
      "description": "This function tells if a page shows the page of an address, for example in a frame. `own` is the address of the page that holds the text, for its relative addresses. A link (`href`) shows nothing.",
      "params": [
        "text",
        "own",
        "address"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "own": {
            "type": "string"
          },
          "address": {
            "type": "string"
          }
        },
        "required": [
          "text",
          "own",
          "address"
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
      "name": "parseTraced",
      "path": [
        "conventions",
        "select",
        "parseTraced"
      ],
      "description": "This function gives the traced inputs of each test file from the texts of the records. A test file can have more records: one for each child process. A record that is not in the format gives no inputs, because the trace only adds tests.",
      "params": [
        "records"
      ],
      "input": {
        "type": "object",
        "properties": {
          "records": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "x-procedures-codec": "iterable"
          }
        },
        "required": [
          "records"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "prefixItems": [
            {
              "type": "string"
            },
            {
              "$ref": "#/$defs/TracedInputs"
            }
          ],
          "minItems": 2,
          "maxItems": 2
        },
        "x-procedures-codec": "map"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "pruneResults",
      "path": [
        "conventions",
        "select",
        "pruneResults"
      ],
      "description": "This function removes the records whose newest result is older than the limit, and then the oldest records above `maxCount`. A record goes as one part, so a failure does not go before the pass that it refuses.",
      "params": [
        "store",
        "limits"
      ],
      "input": {
        "type": "object",
        "properties": {
          "store": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "$ref": "#/$defs/TestResult"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map"
          },
          "limits": {
            "type": "object",
            "properties": {
              "now": {
                "type": "number",
                "description": "The time of the read, as milliseconds of the Unix epoch."
              },
              "maxAgeMs": {
                "type": "number",
                "description": "The age at which a result ends. The environment can have a change that the caller does not declare."
              },
              "maxCount": {
                "type": "number"
              }
            },
            "required": [
              "now",
              "maxAgeMs",
              "maxCount"
            ]
          }
        },
        "required": [
          "store",
          "limits"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "prefixItems": [
            {
              "type": "string"
            },
            {
              "$ref": "#/$defs/TestResult"
            }
          ],
          "minItems": 2,
          "maxItems": 2
        },
        "x-procedures-codec": "map"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "pullRequestChange",
      "path": [
        "conventions",
        "select",
        "pullRequestChange"
      ],
      "description": "This function gives the change of the pull request of a run. It gives `null` when the run has no pull request, and when a read has no answer. The checkout of such a run is the merge commit, so the change is from its first parent to HEAD. A clone with a depth of 2 has the two commits.",
      "params": [
        "reads"
      ],
      "input": {
        "type": "object",
        "properties": {
          "reads": {
            "$ref": "#/$defs/ChangeReads"
          }
        },
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "null"
          },
          {
            "$ref": "#/$defs/TextChange"
          }
        ]
      },
      "effects": {
        "reads": [
          "fs",
          "process",
          "env"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "refuse": "it reads the event file of its environment and starts git, and both can be outside the root"
      }
    },
    {
      "name": "reachOfTable",
      "path": [
        "conventions",
        "select",
        "reachOfTable"
      ],
      "description": "This function gives a function from a changed path to the tests that it selects. They are the tests of `selectReach` for a change with no facts and with a place. It reads each path one time, so the answer for thousands of paths is fast. The procedure calls the function that it gives with the inputs path, and gives the result.",
      "params": [
        "table"
      ],
      "secondCall": [
        "path"
      ],
      "input": {
        "type": "object",
        "properties": {
          "table": {
            "$ref": "#/$defs/ReachTable"
          },
          "path": {
            "type": "string"
          }
        },
        "required": [
          "table",
          "path"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "x-procedures-codec": "set"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "reachTable",
      "path": [
        "conventions",
        "select",
        "reachTable"
      ],
      "description": "This function makes the table of a list of tests. The tests of the input can be an iterator that makes one test at a time.",
      "params": [
        "tests",
        "always"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tests": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ReachTest"
            },
            "x-procedures-codec": "iterable"
          },
          "always": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "tests"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ReachTable"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readJobRules",
      "path": [
        "conventions",
        "select",
        "readJobRules"
      ],
      "description": "This function gives the job rules of a repository from the text of its JSON file: a list of `JobRule`. It throws on each rule that it cannot read. A rule that reads no package and no path is also an error, because its job does not start.",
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
          "$ref": "#/$defs/JobRule"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readResults",
      "path": [
        "conventions",
        "select",
        "readResults"
      ],
      "description": "This function reads the text of a store. It fails open: a text that is not in the format gives an empty store, and a bad record gives no record. A test with no record runs. A record with a bad failure goes with its pass, because the pass alone is not the full truth.",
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
          "type": "array",
          "prefixItems": [
            {
              "type": "string"
            },
            {
              "$ref": "#/$defs/TestResult"
            }
          ],
          "minItems": 2,
          "maxItems": 2
        },
        "x-procedures-codec": "map"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readTraced",
      "path": [
        "conventions",
        "select",
        "readTraced"
      ],
      "description": "This function reads the records of a folder. A folder that does not exist gives no records.",
      "params": [
        "folder"
      ],
      "input": {
        "type": "object",
        "properties": {
          "folder": {
            "type": "string"
          }
        },
        "required": [
          "folder"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "prefixItems": [
            {
              "type": "string"
            },
            {
              "$ref": "#/$defs/TracedInputs"
            }
          ],
          "minItems": 2,
          "maxItems": 2
        },
        "x-procedures-codec": "map"
      },
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "paths": [
          "folder"
        ]
      }
    },
    {
      "name": "readWorkspace",
      "path": [
        "conventions",
        "select",
        "readWorkspace"
      ],
      "description": "This function gives the packages of a workspace. The input is the text of `pnpm-workspace.yaml` (undefined in a repository of one package) and the text of each `package.json` by its path from the workspace root.",
      "params": [
        "workspaceYaml",
        "manifests"
      ],
      "input": {
        "type": "object",
        "properties": {
          "workspaceYaml": {
            "type": "string"
          },
          "manifests": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "type": "string"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map"
          }
        },
        "required": [
          "workspaceYaml",
          "manifests"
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
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readersOf",
      "path": [
        "conventions",
        "select",
        "readersOf"
      ],
      "description": "This function gives each reader of a path. A reader that loads the path is not also a walker of it.",
      "params": [
        "path",
        "refs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string"
          },
          "refs": {
            "$ref": "#/$defs/References"
          }
        },
        "required": [
          "path",
          "refs"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Readers"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "referencesOf",
      "path": [
        "conventions",
        "select",
        "referencesOf"
      ],
      "description": "This function gives the references between the files of a tree, for the input `refs` of `selectTests`.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "type": "object",
            "properties": {
              "paths": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "description": "Each path of the tree, from the repository root."
              },
              "texts": {
                "type": "array",
                "items": {
                  "type": "array",
                  "prefixItems": [
                    {
                      "type": "string"
                    },
                    {
                      "type": "string"
                    }
                  ],
                  "minItems": 2,
                  "maxItems": 2
                },
                "x-procedures-codec": "map",
                "description": "The text of each file that is not inert. A file with no text here (a binary file) names no file."
              },
              "packages": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/TestPackage"
                }
              },
              "rules": {
                "$ref": "#/$defs/TestRules"
              }
            },
            "required": [
              "paths",
              "texts",
              "packages",
              "rules"
            ]
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/References"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "resultShadow",
      "path": [
        "conventions",
        "select",
        "resultShadow"
      ],
      "description": "This function compares the store before a run with the results of the run. The run started each test, so a miss is a failure that a skip hides. The count of the misses tells if the keys have each input.",
      "params": [
        "keys",
        "store",
        "outcomes",
        "limits"
      ],
      "input": {
        "type": "object",
        "properties": {
          "keys": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/TestKey"
            }
          },
          "store": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "$ref": "#/$defs/TestResult"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map"
          },
          "outcomes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/TestOutcome"
            },
            "x-procedures-codec": "iterable"
          },
          "limits": {
            "$ref": "#/$defs/ResultLimits"
          }
        },
        "required": [
          "keys",
          "store",
          "outcomes",
          "limits"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ResultShadow"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "resultShadowSummary",
      "path": [
        "conventions",
        "select",
        "resultShadowSummary"
      ],
      "description": "This function gives the Markdown lines of a compare for the summary of a job.",
      "params": [
        "shadow"
      ],
      "input": {
        "type": "object",
        "properties": {
          "shadow": {
            "$ref": "#/$defs/ResultShadow"
          }
        },
        "required": [
          "shadow"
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
      "name": "resultsOfRun",
      "path": [
        "conventions",
        "select",
        "resultsOfRun"
      ],
      "description": "This function gives the store of one run. A test file with no key gives no record.",
      "params": [
        "run",
        "keys",
        "outcomes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "run": {
            "type": "object",
            "properties": {
              "run": {
                "type": "string"
              },
              "at": {
                "type": "number"
              }
            },
            "required": [
              "run",
              "at"
            ]
          },
          "keys": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/TestKey"
            }
          },
          "outcomes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/TestOutcome"
            },
            "x-procedures-codec": "iterable"
          }
        },
        "required": [
          "run",
          "keys",
          "outcomes"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "prefixItems": [
            {
              "type": "string"
            },
            {
              "$ref": "#/$defs/TestResult"
            }
          ],
          "minItems": 2,
          "maxItems": 2
        },
        "x-procedures-codec": "map"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "resultsText",
      "path": [
        "conventions",
        "select",
        "resultsText"
      ],
      "description": "This function gives the text of a store. Two equal stores give the same text.",
      "params": [
        "store"
      ],
      "input": {
        "type": "object",
        "properties": {
          "store": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "$ref": "#/$defs/TestResult"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map"
          }
        },
        "required": [
          "store"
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
      "name": "scanGlobs",
      "path": [
        "conventions",
        "select",
        "scanGlobs"
      ],
      "description": "This function gives the globs of the marks in the text of a test file, or `undefined` for a test with no glob.",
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
            "$ref": "#/$defs/ScanGlobs"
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
      "name": "scanPicks",
      "path": [
        "conventions",
        "select",
        "scanPicks"
      ],
      "description": "This function gives the scan gates of the changed files, in the order of their paths. The texts are the texts of the test files by path. A change to the test itself is no reason, because the selection has each changed test file.",
      "params": [
        "changed",
        "texts",
        "isTest"
      ],
      "input": {
        "type": "object",
        "properties": {
          "changed": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "texts": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "type": "string"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map"
          },
          "isTest": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (path: string) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: path.",
            "required": [
              "$proc"
            ],
            "properties": {
              "$proc": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "minItems": 1
              },
              "input": {},
              "$when": {
                "const": "$never"
              }
            },
            "x-procedures-program": {
              "params": [
                "path"
              ],
              "inputs": [
                {
                  "type": "string"
                }
              ],
              "output": {
                "type": "boolean"
              }
            }
          }
        },
        "required": [
          "changed",
          "texts",
          "isTest"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ScanPick"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "select",
      "path": [
        "conventions",
        "select",
        "select"
      ],
      "description": "This function gives the selection of a change. It is a pure function: `selectFromGit` reads git and gives it the data.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/SelectInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Selection"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "selectFromGit",
      "path": [
        "conventions",
        "select",
        "selectFromGit"
      ],
      "description": "This function gives the selection of a change from git. It throws when git cannot read the change.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/GitSelectInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Selection"
      },
      "effects": {
        "reads": [
          "fs",
          "process"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "refuse": "it starts git, and git can read a repository outside the root"
      }
    },
    {
      "name": "selectReach",
      "path": [
        "conventions",
        "select",
        "selectReach"
      ],
      "description": "This function gives the tests that the changes can affect. It is a pure function. The order of the changes has no effect: the change of a pick is the first one in the order of the paths. One more change does not take a test out.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/ReachInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ReachChoice"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "selectScripts",
      "path": [
        "conventions",
        "select",
        "selectScripts"
      ],
      "description": "This function gives the choice of each script of a change: first the scripts in their order, then each package script for each package. It is a pure function. It throws when `reads` names a package that is not in `packages`, because no file can then start that script.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/SelectScriptsInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ScriptChoice"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "selectTests",
      "path": [
        "conventions",
        "select",
        "selectTests"
      ],
      "description": "This function gives the test choice of a change. It is a pure function: `readTestTree` reads git and gives it the data. The caller gives each change that the package selection placed: a global or an unplaced file selects everything first.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/TestSelectInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/TestChoice"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "selectWork",
      "path": [
        "conventions",
        "select",
        "selectWork"
      ],
      "description": "This function gives the jobs, the scripts and the test files that a change can affect, each with its reason.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/WorkInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/WorkChoice"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "selectionSummary",
      "path": [
        "conventions",
        "select",
        "selectionSummary"
      ],
      "description": "This function gives the lines of the summary of a selection, in Markdown.",
      "params": [
        "record"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "anyOf": [
              {
                "$ref": "#/$defs/Selection"
              },
              {
                "$ref": "#/$defs/SelectionNoRead"
              }
            ]
          }
        },
        "required": [
          "record"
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
      "name": "skippedJobs",
      "path": [
        "conventions",
        "select",
        "skippedJobs"
      ],
      "description": "This function gives the jobs of a workflow that the selection skips. A record with no read, and a selection of everything, skip no job.",
      "params": [
        "record",
        "workflow"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "anyOf": [
              {
                "$ref": "#/$defs/Selection"
              },
              {
                "$ref": "#/$defs/SelectionNoRead"
              }
            ]
          },
          "workflow": {
            "type": "string"
          }
        },
        "required": [
          "record"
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
      "name": "testFacts",
      "path": [
        "conventions",
        "select",
        "testFacts"
      ],
      "description": "This function gives the facts of a selection for `selectTests`. The paths start at the workspace root: `prefix` is that root with a `/`, or `\"\"`. The value `versions` has the changed manifests that changed only in versions.",
      "params": [
        "selection",
        "packages",
        "prefix",
        "versions"
      ],
      "input": {
        "type": "object",
        "properties": {
          "selection": {
            "$ref": "#/$defs/Selection"
          },
          "packages": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/WorkspacePackage"
            }
          },
          "prefix": {
            "type": "string"
          },
          "versions": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "selection",
          "packages",
          "prefix"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/TestFacts"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "testKeys",
      "path": [
        "conventions",
        "select",
        "testKeys"
      ],
      "description": "This function gives the key of each test file of a tree, in the order of the paths.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {
            "$ref": "#/$defs/TestKeyInput"
          }
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/TestKey"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "testOfSnapshot",
      "path": [
        "conventions",
        "select",
        "testOfSnapshot"
      ],
      "description": "This function gives the test file of a snapshot file, or `undefined` for a path that is not a snapshot.",
      "params": [
        "path"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string"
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
      "name": "testSummary",
      "path": [
        "conventions",
        "select",
        "testSummary"
      ],
      "description": "This function gives the lines of the summary of a test choice, in Markdown: the test files, then the scan gates.",
      "params": [
        "choice"
      ],
      "input": {
        "type": "object",
        "properties": {
          "choice": {
            "$ref": "#/$defs/TestChoice"
          }
        },
        "required": [
          "choice"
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
      "name": "toolJobs",
      "path": [
        "conventions",
        "select",
        "toolJobs"
      ],
      "description": "This function gives the jobs that read a set of root dependencies, or `undefined` when one of them is not a known tool.",
      "params": [
        "deps"
      ],
      "input": {
        "type": "object",
        "properties": {
          "deps": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "deps"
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
      "name": "workflowClosure",
      "path": [
        "conventions",
        "select",
        "workflowClosure"
      ],
      "description": "This function gives the workflows that the run of one workflow loads: the workflow, and each local reusable workflow at each depth. The input is the path of the workflow from the repository root, and the text of each workflow by its path. It gives `undefined` when a workflow has no text.",
      "params": [
        "start",
        "texts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "start": {
            "type": "string"
          },
          "texts": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "type": "string"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map"
          }
        },
        "required": [
          "start",
          "texts"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/WorkflowClosure"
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
      "name": "workflowPath",
      "path": [
        "conventions",
        "select",
        "workflowPath"
      ],
      "description": "This function gives the path of the workflow of a run from the variable `GITHUB_WORKFLOW_REF`, or `undefined`.",
      "params": [
        "ref"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ref": {
            "type": "string"
          }
        },
        "required": [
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
    }
  ],
  "exempt": [
    {
      "name": "changeCause",
      "reason": "input-not-json",
      "detail": "rules.added: RegExp"
    },
    {
      "name": "changeReads",
      "reason": "output-not-json",
      "detail": "readFile: a function"
    },
    {
      "name": "pageAddress",
      "reason": "input-not-json",
      "detail": "routes.pattern: RegExp"
    },
    {
      "name": "parseRoutes",
      "reason": "output-not-json",
      "detail": "pattern: RegExp"
    },
    {
      "name": "pullRequestSkip",
      "reason": "input-not-json",
      "detail": "rules.added: RegExp"
    },
    {
      "name": "runSelect",
      "reason": "overlay",
      "detail": "It is the entry of the GitHub action: it reads its environment and writes files. The procedure conventions.select.selectWork gives the choice."
    }
  ],
  "others": {
    "classes": [],
    "values": 19,
    "types": 70
  }
};
