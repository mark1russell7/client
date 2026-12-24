// The manifest of @mark1russell7/api-report 0.5.40, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/api-report",
  "version": "0.5.40",
  "entry": ".",
  "namespace": [
    "apiReport"
  ],
  "$defs": {
    "ApiDeclaration": {
      "type": "object",
      "properties": {
        "text": {
          "type": "string",
          "description": "The text of the declaration, as the report gives it: without comments and private members."
        },
        "doc": {
          "type": "string",
          "description": "The text of the doc comment of the declaration, without the comment marks. A declaration without a doc comment has no doc."
        }
      },
      "required": [
        "text"
      ]
    },
    "ApiEntry": {
      "type": "object",
      "properties": {
        "subpath": {
          "type": "string",
          "description": "The subpath of the entry in the field `exports`: `.` or `./svg`."
        },
        "names": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ApiName"
          },
          "description": "The names of the entry, in the order of the report. An entry without a declaration file has no names."
        }
      },
      "required": [
        "subpath",
        "names"
      ]
    },
    "ApiModel": {
      "type": "object",
      "properties": {
        "packageName": {
          "type": "string",
          "description": "The name of the package."
        },
        "entries": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ApiEntry"
          },
          "description": "The entry points of the package, in the order of the report."
        },
        "declarations": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/ApiDeclaration"
          },
          "description": "The declaration of each key of the names. Each key has the form `file#name`."
        }
      },
      "required": [
        "packageName",
        "entries",
        "declarations"
      ]
    },
    "ApiName": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The exported name. A member of a namespace has the name of the namespace first: `ns.name`. An ambient declaration has the name `ambient`."
        },
        "key": {
          "type": "string",
          "description": "The key of the declaration of the name in `declarations`. For an external name, the key is the package and the name: `pkg#name`."
        },
        "isType": {
          "type": "boolean",
          "description": "True when the entry exports the name as a type only."
        },
        "kind": {
          "$ref": "#/$defs/ApiNameKind",
          "description": "The kind of the name."
        }
      },
      "required": [
        "name",
        "key",
        "isType",
        "kind"
      ]
    },
    "ApiNameKind": {
      "enum": [
        "ambient",
        "declaration",
        "external",
        "namespace"
      ]
    },
    "ApiPage": {
      "type": "object",
      "properties": {
        "package": {
          "type": "string",
          "description": "The folder of the package, relative to the root."
        },
        "pages": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The Markdown or MDX files of the page, relative to the root. Together they tell the API. The list can be empty when `reference` is present."
        },
        "reference": {
          "type": "string",
          "description": "The file of a page of each export, relative to the root. The command `update` writes it from the report, and the command `check` compares it."
        },
        "frontmatter": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/FrontmatterValue"
          },
          "description": "The fields that the page of each export adds to its front matter, for example the `order` of a site. A field `title` or `description` replaces the default."
        },
        "docs": {
          "type": "boolean",
          "description": "When true, the page of each export puts the doc comment of each declaration above it. The field needs `reference`."
        },
        "except": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The names that the check does not examine, each with its reason."
        }
      },
      "required": [
        "package",
        "pages"
      ]
    },
    "ApiReportConfig": {
      "type": "object",
      "properties": {
        "packages": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The globs of the package folders, relative to the root. A glob that starts with `!` removes folders. The default is the globs of the workspace and a public root package."
        },
        "report": {
          "type": "string",
          "description": "The path of the report in each package folder. The default is `test/api/public-api.txt`."
        },
        "includePrivate": {
          "type": "boolean",
          "description": "When true, each private package also gets a report. The default is false."
        },
        "publishConfig": {
          "type": "boolean",
          "description": "When false, the report reads the fields of `package.json` without `publishConfig`. The default is true."
        },
        "tool": {
          "type": "string",
          "description": "The command that the header of each report names. The default is `api-report`."
        },
        "entriesOnly": {
          "type": "boolean",
          "description": "When true, the commands fail for a package with a declaration outside the declaration files of its entries. A chunk of a bundler is such a file. The default is false."
        },
        "uniqueNames": {
          "type": "boolean",
          "description": "When true, the commands fail for a package with a declaration that the bundler renamed with `$` and a number, for example `Pick$1`. The default is false."
        },
        "pages": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ApiPage"
          },
          "description": "The pages of an API. The command `check` holds their names against the report of each package."
        }
      }
    },
    "Bin": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "path": {
          "type": "string"
        }
      },
      "required": [
        "name",
        "path"
      ]
    },
    "DeclarationInfo": {
      "type": "object",
      "properties": {
        "locals": {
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
          },
          "x-procedures-codec": "map",
          "description": "The declarations of the module by name, exported or not."
        },
        "exported": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "$ref": "#/$defs/LocalExport"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "x-procedures-codec": "map",
          "description": "The names that the module exports from its own scope, by the exported name."
        },
        "reexports": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Reexport"
          },
          "description": "The `export { a as b } from \"x\"` parts."
        },
        "stars": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "from": {
                "type": "string"
              },
              "typeOnly": {
                "type": "boolean"
              }
            },
            "required": [
              "from",
              "typeOnly"
            ]
          },
          "description": "The `export * from \"x\"` statements."
        },
        "namespaces": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "name": {
                "type": "string"
              },
              "from": {
                "type": "string"
              },
              "typeOnly": {
                "type": "boolean"
              }
            },
            "required": [
              "name",
              "from",
              "typeOnly"
            ]
          },
          "description": "The `export * as name from \"x\"` statements."
        },
        "imports": {
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "string"
              },
              {
                "$ref": "#/$defs/ImportBinding"
              }
            ],
            "minItems": 2,
            "maxItems": 2
          },
          "x-procedures-codec": "map",
          "description": "The imports by local name."
        },
        "ambient": {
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
          },
          "x-procedures-codec": "map",
          "description": "The ambient declarations by label: `declare module \"x\"`, `declare global`, `export as namespace X`."
        },
        "references": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "x-procedures-codec": "set",
          "description": "Each module specifier that the file names: the files that it reaches."
        },
        "docs": {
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
          "description": "The text of the doc comment of each declaration of `locals`, by name. A declaration without a doc comment has no item."
        }
      },
      "required": [
        "locals",
        "exported",
        "reexports",
        "stars",
        "namespaces",
        "imports",
        "ambient",
        "references",
        "docs"
      ]
    },
    "DeclarationKind": {
      "enum": [
        "alias",
        "class",
        "enum",
        "function",
        "interface",
        "namespace",
        "other",
        "type",
        "variable"
      ]
    },
    "DiffLine": {
      "type": "object",
      "properties": {
        "kind": {
          "enum": [
            " ",
            "+",
            "-"
          ]
        },
        "text": {
          "type": "string"
        }
      },
      "required": [
        "kind",
        "text"
      ]
    },
    "Entry": {
      "type": "object",
      "properties": {
        "subpath": {
          "type": "string",
          "description": "The subpath of the `exports` field, for example `.` or `./client`."
        },
        "types": {
          "type": "string",
          "description": "The declaration file, relative to the package folder, for example `./build/index.d.ts`."
        },
        "note": {
          "type": "string",
          "description": "This text tells why the entry has no declaration file."
        },
        "files": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/EntryFile"
          },
          "description": "The files that an entry without a declaration file exports, in the order of the subpaths. A removed file changes the report."
        }
      },
      "required": [
        "subpath"
      ]
    },
    "EntryFile": {
      "type": "object",
      "properties": {
        "subpath": {
          "type": "string",
          "description": "The subpath that a consumer imports, for example `./tsconfig/base.json`."
        },
        "path": {
          "type": "string",
          "description": "The file, relative to the package folder, for example `./tsconfig/base.json`."
        }
      },
      "required": [
        "subpath",
        "path"
      ]
    },
    "FrontmatterValue": {
      "anyOf": [
        {
          "type": "boolean"
        },
        {
          "type": "string"
        },
        {
          "type": "number"
        }
      ]
    },
    "ImportBinding": {
      "type": "object",
      "properties": {
        "from": {
          "type": "string",
          "description": "The module specifier."
        },
        "imported": {
          "type": "string",
          "description": "The imported name, or `default`, `export=` or `*`."
        },
        "typeOnly": {
          "type": "boolean"
        }
      },
      "required": [
        "from",
        "imported",
        "typeOnly"
      ]
    },
    "LocalExport": {
      "type": "object",
      "properties": {
        "local": {
          "type": "string",
          "description": "The local name of the exported name."
        },
        "typeOnly": {
          "type": "boolean"
        }
      },
      "required": [
        "local",
        "typeOnly"
      ]
    },
    "Manifest": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "private": {
          "type": "boolean"
        },
        "exports": {},
        "imports": {},
        "types": {},
        "typings": {},
        "main": {},
        "bin": {},
        "publishConfig": {
          "type": "object",
          "properties": {},
          "additionalProperties": {}
        }
      },
      "additionalProperties": {}
    },
    "Mode": {
      "enum": [
        "check",
        "update"
      ]
    },
    "PackageReportOptions": {
      "type": "object",
      "properties": {
        "tool": {
          "type": "string",
          "description": "The command that the header names."
        },
        "publishConfig": {
          "type": "boolean",
          "description": "When true (the default), the fields of `publishConfig` replace the fields of the source, as pnpm publishes them."
        },
        "entriesOnly": {
          "type": "boolean",
          "description": "When true, each declaration of the report is in the declaration file of an entry. Refer to `ReportOptions`. The default is false."
        },
        "uniqueNames": {
          "type": "boolean",
          "description": "When true, a declaration that the bundler renamed with `$` and a number is an error. Refer to `ReportOptions`. The default is false."
        }
      }
    },
    "PackageResult": {
      "type": "object",
      "properties": {
        "folder": {
          "type": "string",
          "description": "The package folder, relative to the root, with `/`."
        },
        "file": {
          "type": "string",
          "description": "The report file, relative to the root, with `/`."
        },
        "status": {
          "enum": [
            "changed",
            "error",
            "new",
            "private",
            "same",
            "stale"
          ],
          "description": "`same`: the report is current. `changed` and `new`: the report differs or is missing (`check`), or the command wrote it (`update`). `stale`: a folder has a report, and the run does not read the package: it is private, excluded by a `!` glob, or removed. `private`: the package has no report. `error`: the command did not make the report."
        },
        "diff": {
          "type": "string",
          "description": "The change from the committed report to the new report, in the unified format."
        },
        "error": {
          "type": "string"
        },
        "pageFaults": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The faults of the hand-written pages of this package against its report."
        },
        "writtenPages": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The pages of each export that the command `update` wrote."
        }
      },
      "required": [
        "folder",
        "file",
        "status"
      ]
    },
    "Reexport": {
      "type": "object",
      "properties": {
        "imported": {
          "type": "string"
        },
        "exported": {
          "type": "string"
        },
        "typeOnly": {
          "type": "boolean"
        },
        "from": {
          "type": "string"
        }
      },
      "required": [
        "imported",
        "exported",
        "typeOnly",
        "from"
      ]
    },
    "ReportOptions": {
      "type": "object",
      "properties": {
        "manifest": {
          "$ref": "#/$defs/Manifest",
          "description": "The manifest of the package: the report reads its `imports` and `bin` fields."
        },
        "tool": {
          "type": "string",
          "description": "The command that the header names, for example `api-report` or `node scripts/api-report.mjs`."
        },
        "entriesOnly": {
          "type": "boolean",
          "description": "When true, each declaration of the report is in the declaration file of an entry. A declaration in a different file, for example a chunk of a bundler, is an error. The default is false."
        },
        "uniqueNames": {
          "type": "boolean",
          "description": "When true, a declaration that the bundler renamed with `$` and a number, for example `Pick$1`, is an error. The bundler adds the number when a different declaration or a global name in the same file has the same name. The default is false."
        }
      }
    },
    "RunOptions": {
      "type": "object",
      "properties": {
        "mode": {
          "$ref": "#/$defs/Mode"
        },
        "root": {
          "type": "string",
          "description": "The root of the repository."
        },
        "folders": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The package folders to examine. They replace the globs, and a named private package gets a report."
        },
        "packages": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The globs of the package folders, relative to the root. A glob that starts with `!` removes folders. The default is the globs of the workspace and a public root package."
        },
        "report": {
          "type": "string",
          "description": "The path of the report in each package folder. The default is `test/api/public-api.txt`."
        },
        "includePrivate": {
          "type": "boolean",
          "description": "When true, each private package also gets a report. The default is false."
        },
        "publishConfig": {
          "type": "boolean",
          "description": "When false, the report reads the fields of `package.json` without `publishConfig`. The default is true."
        },
        "tool": {
          "type": "string",
          "description": "The command that the header of each report names. The default is `api-report`."
        },
        "entriesOnly": {
          "type": "boolean",
          "description": "When true, the commands fail for a package with a declaration outside the declaration files of its entries. A chunk of a bundler is such a file. The default is false."
        },
        "uniqueNames": {
          "type": "boolean",
          "description": "When true, the commands fail for a package with a declaration that the bundler renamed with `$` and a number, for example `Pick$1`. The default is false."
        },
        "pages": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ApiPage"
          },
          "description": "The pages of an API. The command `check` holds their names against the report of each package."
        }
      },
      "required": [
        "mode",
        "root"
      ]
    },
    "RunResult": {
      "type": "object",
      "properties": {
        "mode": {
          "$ref": "#/$defs/Mode"
        },
        "packages": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PackageResult"
          }
        },
        "failed": {
          "type": "boolean",
          "description": "True when the command fails: an error, or (`check` only) a report that is not current."
        }
      },
      "required": [
        "mode",
        "packages",
        "failed"
      ]
    },
    "UnifiedDiffOptions": {
      "type": "object",
      "properties": {
        "context": {
          "type": "number",
          "description": "The number of kept lines around each change. The default is 3."
        },
        "from": {
          "type": "string",
          "description": "The name of the file before the change, after `---`."
        },
        "to": {
          "type": "string",
          "description": "The name of the file after the change, after `+++`."
        }
      }
    }
  },
  "procedures": [
    {
      "name": "apiModel",
      "path": [
        "apiReport",
        "apiModel"
      ],
      "description": "This function gives the model of a report. `docs` gives the text of the doc comment of each key. The report has no doc comments, so without `docs` the model has no doc comments.",
      "params": [
        "report",
        "packageName",
        "docs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "report": {
            "type": "string"
          },
          "packageName": {
            "type": "string"
          },
          "docs": {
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
          "report",
          "packageName"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ApiModel"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "apiReport",
      "path": [
        "apiReport",
        "apiReport"
      ],
      "description": "This function gives the report of the public API of a package. `entries` gives the subpath and the declaration file of each entry, relative to `root`. The report has the exported names of each entry, the bins of the manifest, and then the declaration of each name.",
      "params": [
        "packageName",
        "root",
        "entries",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "packageName": {
            "type": "string"
          },
          "root": {
            "type": "string"
          },
          "entries": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Entry"
            }
          },
          "options": {
            "$ref": "#/$defs/ReportOptions"
          }
        },
        "required": [
          "packageName",
          "root",
          "entries"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "string"
      },
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "refuse": "its entries name files that can be outside the root"
      }
    },
    {
      "name": "binsOf",
      "path": [
        "apiReport",
        "binsOf"
      ],
      "description": "This function gives the commands of the `bin` field, in name order. A string `bin` has the name of the package without its scope.",
      "params": [
        "manifest"
      ],
      "input": {
        "type": "object",
        "properties": {
          "manifest": {
            "$ref": "#/$defs/Manifest"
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
          "$ref": "#/$defs/Bin"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "byCode",
      "path": [
        "apiReport",
        "byCode"
      ],
      "description": "The order of the code units: the same on each machine, with no locale.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "string"
          },
          "b": {
            "type": "string"
          }
        },
        "required": [
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "number"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "declarationKinds",
      "path": [
        "apiReport",
        "declarationKinds"
      ],
      "description": "This function gives the kinds of the statements of the text of one declaration, in their order and with no repeats. An overload repeats `function`, thus it gives one `function`. A function with a merged namespace gives `function` and `namespace`. The text is a declaration of a report or of the model, or a statement of a declaration file.",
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
          "$ref": "#/$defs/DeclarationKind"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "declarationPathOf",
      "path": [
        "apiReport",
        "declarationPathOf"
      ],
      "description": "This function gives the declaration file of a JavaScript or declaration path: `a.js` gives `a.d.ts`, and `a.mjs` gives `a.d.mts`. The result is undefined for a file of another kind.",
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
      "name": "diffLines",
      "path": [
        "apiReport",
        "diffLines"
      ],
      "description": "This function gives the shortest edit script that changes the lines `before` into the lines `after`.",
      "params": [
        "before",
        "after"
      ],
      "input": {
        "type": "object",
        "properties": {
          "before": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "after": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "before",
          "after"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/DiffLine"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "entriesOf",
      "path": [
        "apiReport",
        "entriesOf"
      ],
      "description": "This function gives the entries of a package, in the order of the `exports` field. The `./package.json` entry is not part of the API. A subpath pattern (`./*`) gives one entry for each declaration file that it matches. An entry without a declaration file (for example a JSON or CSS file) lists the files that it exports. `root` is the package folder.",
      "params": [
        "manifest",
        "root"
      ],
      "input": {
        "type": "object",
        "properties": {
          "manifest": {
            "$ref": "#/$defs/Manifest"
          },
          "root": {
            "type": "string"
          }
        },
        "required": [
          "manifest",
          "root"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Entry"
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
        "refuse": "its manifest names files that can be outside the root"
      }
    },
    {
      "name": "formatResult",
      "path": [
        "apiReport",
        "formatResult"
      ],
      "description": "This function gives the text of a result for a terminal or a CI log.",
      "params": [
        "result",
        "tool"
      ],
      "input": {
        "type": "object",
        "properties": {
          "result": {
            "$ref": "#/$defs/RunResult"
          },
          "tool": {
            "type": "string"
          }
        },
        "required": [
          "result"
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
      "name": "globFolders",
      "path": [
        "apiReport",
        "globFolders"
      ],
      "description": "This function gives the folders under `root` that a glob names, as `/` paths relative to `root`, in the order of the code units. It does not go into `node_modules` or a folder that starts with `.`.",
      "params": [
        "root",
        "glob"
      ],
      "input": {
        "type": "object",
        "properties": {
          "root": {
            "type": "string"
          },
          "glob": {
            "type": "string"
          }
        },
        "required": [
          "root",
          "glob"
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
      "name": "packageFolders",
      "path": [
        "apiReport",
        "packageFolders"
      ],
      "description": "This function gives the package folders of the repository at `root`: the folders of the globs that have a `package.json` file. A glob that starts with `!` removes folders, and so does the default ignore of pnpm (`isWorkspaceFolder`). Without globs, the function reads the globs of the workspace, and a repository with no workspace is one package. The result has absolute paths, in the order of the code units.",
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
          "type": "string"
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
      "name": "packageModel",
      "path": [
        "apiReport",
        "packageModel"
      ],
      "description": "This function gives the model of the package in the folder `dir`, with the doc comments of its built `.d.ts` files.",
      "params": [
        "dir",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "dir": {
            "type": "string"
          },
          "options": {
            "$ref": "#/$defs/PackageReportOptions"
          }
        },
        "required": [
          "dir"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ApiModel"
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
          "dir"
        ]
      }
    },
    {
      "name": "packageReport",
      "path": [
        "apiReport",
        "packageReport"
      ],
      "description": "This function gives the report of the package in the folder `dir`.",
      "params": [
        "dir",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "dir": {
            "type": "string"
          },
          "options": {
            "$ref": "#/$defs/PackageReportOptions"
          }
        },
        "required": [
          "dir"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "string"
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
          "dir"
        ]
      }
    },
    {
      "name": "pageFaults",
      "path": [
        "apiReport",
        "pageFaults"
      ],
      "description": "This function gives the faults of the pages of a package against its report.",
      "params": [
        "report",
        "packageName",
        "pages",
        "except",
        "complete"
      ],
      "input": {
        "type": "object",
        "properties": {
          "report": {
            "type": "string"
          },
          "packageName": {
            "type": "string"
          },
          "pages": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "except": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "string"
            }
          },
          "complete": {
            "type": "boolean"
          }
        },
        "required": [
          "report",
          "packageName",
          "pages"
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
      "name": "parseDeclarations",
      "path": [
        "apiReport",
        "parseDeclarations"
      ],
      "description": "This function sorts the statements of the text of one declaration file by their kind. `file` names the file in the errors. An unknown form of statement throws.",
      "params": [
        "source",
        "file"
      ],
      "input": {
        "type": "object",
        "properties": {
          "source": {
            "type": "string"
          },
          "file": {
            "type": "string"
          }
        },
        "required": [
          "source"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/DeclarationInfo"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "patternMatch",
      "path": [
        "apiReport",
        "patternMatch"
      ],
      "description": "This function matches `subpath` with the key `pattern` of an `exports` or `imports` field. It gives the part of the `*`.",
      "params": [
        "pattern",
        "subpath"
      ],
      "input": {
        "type": "object",
        "properties": {
          "pattern": {
            "type": "string"
          },
          "subpath": {
            "type": "string"
          }
        },
        "required": [
          "pattern",
          "subpath"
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
      "name": "publishedManifest",
      "path": [
        "apiReport",
        "publishedManifest"
      ],
      "description": "This function gives the manifest as pnpm publishes it: the fields of `publishConfig` replace the fields of the source.",
      "params": [
        "manifest"
      ],
      "input": {
        "type": "object",
        "properties": {
          "manifest": {
            "$ref": "#/$defs/Manifest"
          }
        },
        "required": [
          "manifest"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Manifest"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readConfig",
      "path": [
        "apiReport",
        "readConfig"
      ],
      "description": "This function reads the field `apiReport` of the `package.json` file at `root`. The result is an empty configuration when the field does not exist.",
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
        "required": [
          "root"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ApiReportConfig"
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
          "root"
        ]
      }
    },
    {
      "name": "reportEntries",
      "path": [
        "apiReport",
        "reportEntries"
      ],
      "description": "This function gives the names of each entry of a report, by the subpath of the entry. The members of a namespace are not in the result.",
      "params": [
        "report"
      ],
      "input": {
        "type": "object",
        "properties": {
          "report": {
            "type": "string"
          }
        },
        "required": [
          "report"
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
              },
              "x-procedures-codec": "set"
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
      "name": "reportFolders",
      "path": [
        "apiReport",
        "reportFolders"
      ],
      "description": "This function gives the folders of the reports when the command names no folder. With `globs`, these are the package folders of the globs. Without `globs`, these are the package folders of the workspace, and also the root when its package is public and the globs leave it out. A repository can publish its root and keep a private site in its workspace. The result has absolute paths, in the order of the code units.",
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
          "type": "string"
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
      "name": "runReports",
      "path": [
        "apiReport",
        "runReports"
      ],
      "description": "This function compares (`check`) or writes (`update`) the report of each package. It writes nothing in `check` mode. Without named folders, a run that finds no package fails: it examined nothing, and that is not a pass. A repository of private packages passes: it has no public API to report. A report in a folder that the run does not read is `stale`.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/RunOptions"
          }
        },
        "required": [
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/RunResult"
      },
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [
          "fs"
        ],
        "destructive": true,
        "idempotent": true
      },
      "fsRoot": {
        "refuse": "its root is a field of the input options, so the host root cannot examine it"
      }
    },
    {
      "name": "statementsOf",
      "path": [
        "apiReport",
        "statementsOf"
      ],
      "description": "This function splits the text of a declaration file into its top-level statements. It removes the comments, the blank lines and the spaces at the ends of the lines.",
      "params": [
        "source"
      ],
      "input": {
        "type": "object",
        "properties": {
          "source": {
            "type": "string"
          }
        },
        "required": [
          "source"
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
      "name": "summaryMarkdown",
      "path": [
        "apiReport",
        "summaryMarkdown"
      ],
      "description": "This function gives the result as Markdown for the summary of a GitHub Actions run. It gives an empty string when all reports are current.",
      "params": [
        "result"
      ],
      "input": {
        "type": "object",
        "properties": {
          "result": {
            "$ref": "#/$defs/RunResult"
          }
        },
        "required": [
          "result"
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
      "name": "targetOf",
      "path": [
        "apiReport",
        "targetOf"
      ],
      "description": "This function gives the target of an `exports` value for a TypeScript consumer: the first known condition, in the order of the object. The result is `null` for an excluded subpath, and undefined when no condition fits.",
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
        "anyOf": [
          {
            "type": "null"
          },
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
      "name": "unifiedDiff",
      "path": [
        "apiReport",
        "unifiedDiff"
      ],
      "description": "This function gives the change from the text `before` to the text `after` in the unified format. The result is an empty string when the texts are the same.",
      "params": [
        "before",
        "after",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "before": {
            "type": "string"
          },
          "after": {
            "type": "string"
          },
          "options": {
            "$ref": "#/$defs/UnifiedDiffOptions"
          }
        },
        "required": [
          "before",
          "after"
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
      "name": "workspaceGlobs",
      "path": [
        "apiReport",
        "workspaceGlobs"
      ],
      "description": "This function gives the globs of the workspace at `root`: the `packages` list of `pnpm-workspace.yaml`, then the `workspaces` field of `package.json`. The result is undefined when the repository has no workspace.",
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
        "required": [
          "root"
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
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "paths": [
          "root"
        ]
      }
    }
  ],
  "exempt": [
    {
      "name": "globToRegExp",
      "reason": "output-not-json",
      "detail": "RegExp"
    },
    {
      "name": "referencePage",
      "reason": "overload",
      "detail": "2 signatures"
    },
    {
      "name": "runCli",
      "reason": "function-parameter",
      "detail": "io.stdout: (text: string) => void"
    }
  ],
  "others": {
    "classes": [],
    "values": 5,
    "types": 26
  }
};
