// The manifest of @mark1russell7/cue 2.1.9, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/cue",
  "version": "2.1.9",
  "entry": ".",
  "namespace": [
    "cue"
  ],
  "$defs": {
    "CueOutput": {
      "type": "object",
      "properties": {
        "packageJson": {
          "$ref": "#/$defs/PackageJson",
          "description": "The `package.json` that CUE gave (`output`)."
        },
        "patterns": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The patterns of the `.gitignore` that CUE gave (`patterns`)."
        }
      },
      "required": [
        "packageJson",
        "patterns"
      ]
    },
    "CueTarget": {
      "enum": [
        "ignore",
        "package"
      ]
    },
    "Feature": {
      "type": "object",
      "properties": {
        "dependencies": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the other features that this feature needs."
        }
      },
      "required": [
        "dependencies"
      ]
    },
    "FeaturesManifest": {
      "type": "object",
      "properties": {
        "features": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Feature"
          },
          "description": "The features, by name."
        },
        "presets": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "description": "The presets, by name. Each preset is the list of its features."
        }
      },
      "required": [
        "features",
        "presets"
      ]
    },
    "PackageJson": {
      "type": "object",
      "properties": {
        "$schema": {
          "type": "string",
          "description": "The address of the JSON Schema of the file. An editor uses it to check the file."
        },
        "name": {
          "type": "string",
          "description": "The name of the package."
        },
        "version": {
          "type": "string",
          "description": "The version of the package, as `MAJOR.MINOR.PATCH`."
        }
      },
      "additionalProperties": {}
    }
  },
  "procedures": [
    {
      "name": "cueEvalArgs",
      "path": [
        "cue",
        "cueEvalArgs"
      ],
      "description": "This function gives the arguments of `cue eval` for the CUE files of a target. CUE starts in the folder of the target.",
      "params": [
        "files",
        "target"
      ],
      "input": {
        "type": "object",
        "properties": {
          "files": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "The names of the CUE files, from `cueFiles`."
          },
          "target": {
            "$ref": "#/$defs/CueTarget",
            "description": "The output of CUE that the command gives: `package` or `ignore`."
          }
        },
        "required": [
          "files",
          "target"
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
      "name": "cueFileOf",
      "path": [
        "cue",
        "cueFileOf"
      ],
      "description": "This function gives the name of the CUE file of a feature in the folder of a target.",
      "params": [
        "feature",
        "target"
      ],
      "input": {
        "type": "object",
        "properties": {
          "feature": {
            "type": "string",
            "description": "The name of a feature, for example `vite-react`."
          },
          "target": {
            "$ref": "#/$defs/CueTarget",
            "description": "The output of CUE that the file is for: `package` or `ignore`."
          }
        },
        "required": [
          "feature",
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
      "name": "cueFiles",
      "path": [
        "cue",
        "cueFiles"
      ],
      "description": "This function gives the CUE files that `generate` evaluates for the resolved features: `base.cue`, then the file of each feature that has one. `has` tells if the folder of the target has a file.",
      "params": [
        "resolvedFeatures",
        "target",
        "has"
      ],
      "input": {
        "type": "object",
        "properties": {
          "resolvedFeatures": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "The names of the features, with all the features that they need."
          },
          "target": {
            "$ref": "#/$defs/CueTarget",
            "description": "The output of CUE that the files are for: `package` or `ignore`."
          },
          "has": {
            "type": "object",
            "description": "The function that tells if the folder of the target has a file. One call of a pure procedure, as data, for the function (file: string) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: file.",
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
                "file"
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
          "resolvedFeatures",
          "target",
          "has"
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
      "name": "dependenciesJsonText",
      "path": [
        "cue",
        "dependenciesJsonText"
      ],
      "description": "This function gives the text of the `dependencies.json` that `init` and `add` write for the requested features.",
      "params": [
        "dependencies"
      ],
      "input": {
        "type": "object",
        "properties": {
          "dependencies": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "The names of the features that the project asks for."
          }
        },
        "required": [
          "dependencies"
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
      "name": "featureToFieldName",
      "path": [
        "cue",
        "featureToFieldName"
      ],
      "description": "This function gives the CUE field name of a feature (`vite-react` is `viteReact`, `node-cjs` is `nodeCjs`).",
      "params": [
        "feature"
      ],
      "input": {
        "type": "object",
        "properties": {
          "feature": {
            "type": "string",
            "description": "The name of a feature, for example `vite-react`."
          }
        },
        "required": [
          "feature"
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
      "name": "generateFiles",
      "path": [
        "cue",
        "generateFiles"
      ],
      "description": "This function gives the files that `generate` writes, by file name, in the sequence of the CLI: `package.json`, the tsconfig files, then `.gitignore`.",
      "params": [
        "resolvedFeatures",
        "cue",
        "existingPkg"
      ],
      "input": {
        "type": "object",
        "properties": {
          "resolvedFeatures": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "The names of the features, with all the features that they need."
          },
          "cue": {
            "$ref": "#/$defs/CueOutput",
            "description": "The output of CUE for the features."
          },
          "existingPkg": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "$ref": "#/$defs/PackageJson"
              }
            ],
            "description": "The `package.json` of the project, or null when the project has none."
          }
        },
        "required": [
          "resolvedFeatures",
          "cue",
          "existingPkg"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "string"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "generateTsconfigFiles",
      "path": [
        "cue",
        "generateTsconfigFiles"
      ],
      "description": "This function gives the tsconfig files that `generate` writes for the resolved features, by file name. Without the `ts` feature, it gives no file. The `test` feature (opt-in) adds `tsconfig.test.json`: it extends `tsconfig.json` and the preset `test.json`, which includes the tests and emits nothing.",
      "params": [
        "resolvedFeatures"
      ],
      "input": {
        "type": "object",
        "properties": {
          "resolvedFeatures": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "The names of the features, with all the features that they need."
          }
        },
        "required": [
          "resolvedFeatures"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "string"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "gitignoreText",
      "path": [
        "cue",
        "gitignoreText"
      ],
      "description": "This function gives the text of the `.gitignore` for the patterns that CUE gave.",
      "params": [
        "patterns"
      ],
      "input": {
        "type": "object",
        "properties": {
          "patterns": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "The patterns of the `.gitignore`, one for each line."
          }
        },
        "required": [
          "patterns"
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
      "name": "mergePackageJson",
      "path": [
        "cue",
        "mergePackageJson"
      ],
      "description": "This function merges the `package.json` that CUE generated into the existing `package.json` of a project. The result starts with `$schema`.",
      "params": [
        "generated",
        "existingPkg"
      ],
      "input": {
        "type": "object",
        "properties": {
          "generated": {
            "$ref": "#/$defs/PackageJson",
            "description": "The `package.json` that CUE gave."
          },
          "existingPkg": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "$ref": "#/$defs/PackageJson"
              }
            ],
            "description": "The `package.json` of the project, or null when the project has none."
          }
        },
        "required": [
          "generated",
          "existingPkg"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PackageJson"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "presetFeatures",
      "path": [
        "cue",
        "presetFeatures"
      ],
      "description": "This function gives the features of a preset (for example `lib`) with all the features that they need. It throws for an unknown preset.",
      "params": [
        "preset",
        "manifest"
      ],
      "input": {
        "type": "object",
        "properties": {
          "preset": {
            "type": "string",
            "description": "The name of the preset, for example `lib`."
          },
          "manifest": {
            "$ref": "#/$defs/FeaturesManifest",
            "description": "The content of `features.json`. The default is the file of the package."
          }
        },
        "required": [
          "preset"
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
      "fsRoot": {}
    },
    {
      "name": "readFeatures",
      "path": [
        "cue",
        "readFeatures"
      ],
      "description": "This function reads `features.json` of the package. It throws when the file is missing.",
      "params": [],
      "input": {
        "type": "object",
        "properties": {},
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/FeaturesManifest"
      },
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {}
    },
    {
      "name": "resolveFeatures",
      "path": [
        "cue",
        "resolveFeatures"
      ],
      "description": "This function gives the requested features and all the features that they need (a flood fill). `onUnknown` gets each requested name that is not an own key of `manifest.features`, for example `constructor` or `toString` of the prototype.",
      "params": [
        "requested",
        "manifest",
        "onUnknown"
      ],
      "input": {
        "type": "object",
        "properties": {
          "requested": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "The names of the features that the project asks for."
          },
          "manifest": {
            "$ref": "#/$defs/FeaturesManifest",
            "description": "The content of `features.json`: the features and the presets."
          }
        },
        "required": [
          "requested",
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
      "omitted": [
        "onUnknown"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "tsconfigPresetOf",
      "path": [
        "cue",
        "tsconfigPresetOf"
      ],
      "description": "This function gives the name of the tsconfig preset of the features (`ts` when no other one applies).",
      "params": [
        "resolvedFeatures"
      ],
      "input": {
        "type": "object",
        "properties": {
          "resolvedFeatures": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "The names of the features, with all the features that they need."
          }
        },
        "required": [
          "resolvedFeatures"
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
      "name": "tsconfigPresetPath",
      "path": [
        "cue",
        "tsconfigPresetPath"
      ],
      "description": "This function gives the absolute path of a tsconfig preset of the package.",
      "params": [
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "enum": [
              "base",
              "cjs",
              "esm",
              "lib",
              "node",
              "node-cjs",
              "react",
              "test",
              "ts",
              "vite"
            ],
            "description": "The name of the tsconfig preset, for example `lib`."
          }
        },
        "required": [
          "name"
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
  "exempt": [],
  "others": {
    "classes": [],
    "values": 3,
    "types": 6
  }
};
