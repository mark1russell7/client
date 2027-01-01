// The manifest of @mark1russell7/conventions 0.75.7, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/conventions",
  "version": "0.75.7",
  "entry": "./permissions",
  "namespace": [
    "conventions",
    "permissions"
  ],
  "$defs": {
    "Access": {
      "enum": [
        "none",
        "read",
        "write"
      ]
    },
    "GapWalk": {
      "type": "object",
      "properties": {
        "gaps": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PermissionGap"
          }
        },
        "needs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/TemplateFile"
          },
          "description": "The files to read before the next walk. When it is empty, `gaps` is the full result."
        }
      },
      "required": [
        "gaps",
        "needs"
      ]
    },
    "Grant": {
      "type": "object",
      "properties": {
        "base": {
          "$ref": "#/$defs/Access",
          "description": "The access of each scope that the block does not name. `read-all` gives `read`, `write-all` gives `write`, a map gives `none`."
        },
        "scopes": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Access"
          }
        }
      },
      "required": [
        "base",
        "scopes"
      ]
    },
    "MissingPermission": {
      "type": "object",
      "properties": {
        "scope": {
          "type": "string"
        },
        "asked": {
          "$ref": "#/$defs/Access"
        },
        "granted": {
          "$ref": "#/$defs/Access"
        }
      },
      "required": [
        "scope",
        "asked",
        "granted"
      ]
    },
    "PermissionGap": {
      "type": "object",
      "properties": {
        "job": {
          "type": "string",
          "description": "The job of the caller workflow."
        },
        "workflow": {
          "type": "string",
          "description": "The path of the called workflow in the template."
        },
        "sha": {
          "type": "string",
          "description": "The commit of the called workflow."
        },
        "calledJob": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The job of the called workflow that asks, with the jobs of the nested calls before it (`a > b`). Null for the file of the caller job."
        },
        "missing": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/MissingPermission"
          }
        },
        "unread": {
          "type": "boolean",
          "description": "This value is true when the train cannot read the called file (`workflow` at `sha`). Then the gate cannot check it, so it holds."
        }
      },
      "required": [
        "job",
        "workflow",
        "sha",
        "calledJob",
        "missing",
        "unread"
      ]
    },
    "TemplateCall": {
      "type": "object",
      "properties": {
        "job": {
          "type": "string"
        },
        "path": {
          "type": "string"
        },
        "sha": {
          "type": "string"
        },
        "grant": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/Grant"
            }
          ],
          "description": "The cap of the call: the `permissions` of the job, else of the workflow. Null when the file sets none: the cap is the default of the repository."
        }
      },
      "required": [
        "job",
        "path",
        "sha",
        "grant"
      ]
    },
    "TemplateFile": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string"
        },
        "sha": {
          "type": "string"
        }
      },
      "required": [
        "path",
        "sha"
      ]
    }
  },
  "procedures": [
    {
      "name": "checkedCalls",
      "path": [
        "conventions",
        "permissions",
        "checkedCalls"
      ],
      "description": "This function gives the calls of a workflow text that a gap walk examines: each template call with a cap in the file.",
      "params": [
        "text",
        "owner",
        "template"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "owner": {
            "type": "string"
          },
          "template": {
            "type": "string"
          }
        },
        "required": [
          "text",
          "owner"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "job": {
              "type": "string"
            },
            "path": {
              "type": "string"
            },
            "sha": {
              "type": "string"
            },
            "grant": {
              "$ref": "#/$defs/Grant",
              "description": "The cap of the call: the `permissions` of the job, else of the workflow. Null when the file sets none: the cap is the default of the repository."
            }
          },
          "required": [
            "job",
            "path",
            "sha",
            "grant"
          ]
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkedLocalCalls",
      "path": [
        "conventions",
        "permissions",
        "checkedLocalCalls"
      ],
      "description": "This function gives the local calls of a workflow text that a gap walk examines: each local call with a cap in the file. A call with no `permissions` in the job or in the workflow gets the default of the repository. The walk does not know this default, so it does not examine such a call.",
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
            "job": {
              "type": "string"
            },
            "path": {
              "type": "string"
            },
            "sha": {
              "type": "string"
            },
            "grant": {
              "$ref": "#/$defs/Grant",
              "description": "The cap of the call: the `permissions` of the job, else of the workflow. Null when the file sets none: the cap is the default of the repository."
            }
          },
          "required": [
            "job",
            "path",
            "sha",
            "grant"
          ]
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "fileKey",
      "path": [
        "conventions",
        "permissions",
        "fileKey"
      ],
      "description": "This function gives the key of a file of the template at a commit in a map of known files: `<path>@<sha>`.",
      "params": [
        "file"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "$ref": "#/$defs/TemplateFile"
          }
        },
        "required": [
          "file"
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
      "name": "gapLine",
      "path": [
        "conventions",
        "permissions",
        "gapLine"
      ],
      "description": "This function gives one line of a gap for the report: the caller job, the called workflow and each missing permission.",
      "params": [
        "path",
        "g"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string"
          },
          "g": {
            "$ref": "#/$defs/PermissionGap"
          }
        },
        "required": [
          "path",
          "g"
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
      "name": "grantOf",
      "path": [
        "conventions",
        "permissions",
        "grantOf"
      ],
      "description": "This function reads a `permissions` value of a workflow or of a job. It gives null when the value is absent: then the job inherits. `{}` gives no access. An unknown text gives no access.",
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
            "$ref": "#/$defs/Grant"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "localCalls",
      "path": [
        "conventions",
        "permissions",
        "localCalls"
      ],
      "description": "This function gives each job of a workflow text that calls a workflow file of the same repository (`uses: ./.github/workflows/<file>`). Its `sha` is `LOCAL`. A ref of a composite action has no permissions, so it is not in the list. The cap is the `permissions` of the job, else of the workflow, else null.",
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
          "$ref": "#/$defs/TemplateCall"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "missingPermissions",
      "path": [
        "conventions",
        "permissions",
        "missingPermissions"
      ],
      "description": "This function gives each scope that `asked` asks for and that `granted` does not cover, in the order of the scope names. `write` covers `read`. An empty list is a pass.",
      "params": [
        "granted",
        "asked"
      ],
      "input": {
        "type": "object",
        "properties": {
          "granted": {
            "$ref": "#/$defs/Grant"
          },
          "asked": {
            "$ref": "#/$defs/Grant"
          }
        },
        "required": [
          "granted",
          "asked"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/MissingPermission"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "templateCalls",
      "path": [
        "conventions",
        "permissions",
        "templateCalls"
      ],
      "description": "This function gives each job of a workflow text that calls a shared workflow of the template at a commit. A ref of a composite action (`.github/actions/...`) has no permissions, so it is not in the list.",
      "params": [
        "text",
        "owner",
        "template"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "owner": {
            "type": "string"
          },
          "template": {
            "type": "string"
          }
        },
        "required": [
          "text",
          "owner"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/TemplateCall"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "walkGaps",
      "path": [
        "conventions",
        "permissions",
        "walkGaps"
      ],
      "description": "This function gives the gaps of calls over the files that `known` gives. A gap is a job of a called workflow, or of its nested calls, that asks for more than the cap of its call. A called file that is null in `known` is one gap with no missing permission (`unread`), so a gate holds. A called file that is not in `known` goes to `needs`. The walk reads no file, so a synchronous rule and an asynchronous reader use it the same way: read the needs, then walk again. Each walk goes one level of calls further, so the needs are empty after `CALL_DEPTH` reads at the most.",
      "params": [
        "calls",
        "owner",
        "known",
        "template"
      ],
      "input": {
        "type": "object",
        "properties": {
          "calls": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "job": {
                  "type": "string"
                },
                "path": {
                  "type": "string"
                },
                "sha": {
                  "type": "string"
                },
                "grant": {
                  "$ref": "#/$defs/Grant",
                  "description": "The cap of the call: the `permissions` of the job, else of the workflow. Null when the file sets none: the cap is the default of the repository."
                }
              },
              "required": [
                "job",
                "path",
                "sha",
                "grant"
              ]
            }
          },
          "owner": {
            "type": "string"
          },
          "known": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "anyOf": [
                    {
                      "type": "null"
                    },
                    {
                      "type": "string"
                    }
                  ]
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map"
          },
          "template": {
            "type": "string"
          }
        },
        "required": [
          "calls",
          "owner",
          "known"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/GapWalk"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "callGaps",
      "reason": "function-parameter",
      "detail": "read: ReadAt"
    },
    {
      "name": "workflowGaps",
      "reason": "function-parameter",
      "detail": "read: ReadAt"
    }
  ],
  "others": {
    "classes": [],
    "values": 2,
    "types": 9
  }
};
