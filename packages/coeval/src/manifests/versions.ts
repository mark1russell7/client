// The manifest of @mark1russell7/coeval 0.43.1, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/coeval",
  "version": "0.43.1",
  "entry": "./versions",
  "namespace": [
    "coeval",
    "versions"
  ],
  "$defs": {
    "ChangeAlgebra_D_C_P": {
      "type": "object",
      "properties": {
        "empty": {
          "type": "object",
          "description": "This function gives the document before version 1. One call of a pure procedure, as data, for the function () => D.",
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
            "params": [],
            "inputs": [],
            "output": {}
          }
        },
        "diff": {
          "type": "object",
          "description": "This function gives the changes from `before` to `after`. Their apply to `before` gives `after`. One call of a pure procedure, as data, for the function (before: D, after: D) => readonly C[]. It reads each parameter as {\"$ref\": \"<name>\"}: before, after.",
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
              "before",
              "after"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {
              "type": "array",
              "items": {}
            }
          }
        },
        "apply": {
          "type": "object",
          "description": "This function applies the changes in order, or gives the problems of the first change that does not fit. One call of a pure procedure, as data, for the function (doc: D, changes: readonly C[]) => Result<D, readonly P[]>. It reads each parameter as {\"$ref\": \"<name>\"}: doc, changes.",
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
              "doc",
              "changes"
            ],
            "inputs": [
              {},
              {
                "type": "array",
                "items": {}
              }
            ],
            "output": {
              "$ref": "#/$defs/Result_D_readonly_P"
            }
          }
        },
        "read": {
          "type": "object",
          "description": "This function reads a document from data, or gives its problems. One call of a pure procedure, as data, for the function (data: unknown) => Result<D, readonly P[]>. It reads each parameter as {\"$ref\": \"<name>\"}: data.",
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
              "data"
            ],
            "inputs": [
              {}
            ],
            "output": {
              "$ref": "#/$defs/Result_D_readonly_P"
            }
          }
        },
        "changeText": {
          "type": "object",
          "description": "This function gives the words of one change for a person. `before` is the document that the change applies to. The words read the target of the change from `before`. Thus a change by position names the item that it changes in `before`. One call of a pure procedure, as data, for the function (change: C, before: D) => string. It reads each parameter as {\"$ref\": \"<name>\"}: change, before.",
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
              "change",
              "before"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {
              "type": "string"
            }
          }
        },
        "problemText": {
          "type": "object",
          "description": "This function gives the words of one problem for a person. One call of a pure procedure, as data, for the function (problem: P) => string. It reads each parameter as {\"$ref\": \"<name>\"}: problem.",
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
              "problem"
            ],
            "inputs": [
              {}
            ],
            "output": {
              "type": "string"
            }
          }
        },
        "isChange": {
          "type": "object",
          "description": "This function tells if a value has the form of a change. With no function, each object is a change. One call of a pure procedure, as data, for the function (value: unknown) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
              "value"
            ],
            "inputs": [
              {}
            ],
            "output": {
              "type": "boolean"
            }
          }
        }
      },
      "required": [
        "empty",
        "diff",
        "apply",
        "read",
        "changeText",
        "problemText"
      ]
    },
    "CheckpointFields_D": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "`<subject>-c<version>`."
        },
        "at": {
          "type": "string",
          "description": "The time when the host made the checkpoint."
        },
        "version": {
          "type": "number"
        },
        "doc": {}
      },
      "required": [
        "id",
        "at",
        "version"
      ]
    },
    "DecideProblem_P": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "base"
            },
            "base": {
              "type": "number"
            },
            "head": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "base",
            "head"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "decided"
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
              "const": "misfit"
            },
            "problems": {
              "type": "array",
              "items": {}
            }
          },
          "required": [
            "kind",
            "problems"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "position"
            },
            "positions": {
              "type": "array",
              "items": {
                "type": "number"
              }
            },
            "count": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "positions",
            "count"
          ]
        }
      ]
    },
    "DecideProposal_C": {
      "type": "object",
      "properties": {
        "base": {
          "type": "number",
          "description": "The version that the changes apply to."
        },
        "changes": {
          "type": "array",
          "items": {}
        },
        "decided": {
          "$ref": "#/$defs/ProposalEnd"
        }
      },
      "required": [
        "base",
        "changes"
      ]
    },
    "Decision_D_C": {
      "type": "object",
      "properties": {
        "doc": {
          "description": "The document after the kept changes. It is the head document when the decide keeps no change."
        },
        "kept": {
          "type": "array",
          "items": {},
          "description": "The kept changes, in the order of the proposal."
        },
        "decisions": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ProposalDecision"
          },
          "description": "One decision for each change of the proposal: kept or dropped."
        },
        "changes": {
          "type": "array",
          "items": {},
          "description": "The changes of the new version: the diff from the head document. An empty list makes no version."
        },
        "rebased": {
          "$ref": "#/$defs/Rebase",
          "description": "The mark of a proposal on an old base. A proposal on the head version has no mark."
        }
      },
      "required": [
        "kept",
        "decisions",
        "changes"
      ]
    },
    "DocAt_D": {
      "type": "object",
      "properties": {
        "version": {
          "type": "number"
        },
        "doc": {}
      },
      "required": [
        "version"
      ]
    },
    "DocCheckOptions_K": {
      "type": "object",
      "properties": {
        "subject": {
          "type": "string",
          "description": "The name of the field of the subject. The default is `subject`."
        },
        "isChange": {
          "type": "object",
          "description": "This function tells if a value has the form of a change. The default accepts each object. One call of a pure procedure, as data, for the function (value: unknown) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
              "value"
            ],
            "inputs": [
              {}
            ],
            "output": {
              "type": "boolean"
            }
          }
        }
      }
    },
    "EditHistory_D": {
      "type": "object",
      "properties": {
        "past": {
          "type": "array",
          "items": {},
          "description": "The documents before the present document, the oldest first."
        },
        "present": {
          "description": "The open document."
        },
        "future": {
          "type": "array",
          "items": {},
          "description": "The documents that redo gives back, the next one first."
        },
        "clean": {
          "description": "The document of the last save or load. The present document is clean when it is this document."
        },
        "limit": {
          "type": "number",
          "description": "The maximum number of documents in `past`. An older document goes out."
        },
        "group": {
          "type": "string",
          "description": "The group of the last edit. A next edit of the same group in the time window joins it."
        },
        "at": {
          "type": "number",
          "description": "The time of the last edit, in milliseconds."
        }
      },
      "required": [
        "past",
        "future",
        "limit"
      ]
    },
    "EditOptions": {
      "type": "object",
      "properties": {
        "group": {
          "type": "string",
          "description": "The group of the edit, for example one field. An edit with no group is always a new step."
        },
        "at": {
          "type": "number",
          "description": "The time of the edit, in milliseconds."
        },
        "window": {
          "type": "number",
          "description": "The time window of a group, in milliseconds. The default is 1000."
        }
      }
    },
    "Err_DecideProblem_P": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "err",
          "description": "The mark of a result with an error."
        },
        "error": {
          "$ref": "#/$defs/DecideProblem_P",
          "description": "The error."
        }
      },
      "required": [
        "tag",
        "error"
      ]
    },
    "Err_ReplayProblem_P": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "err",
          "description": "The mark of a result with an error."
        },
        "error": {
          "$ref": "#/$defs/ReplayProblem_P",
          "description": "The error."
        }
      },
      "required": [
        "tag",
        "error"
      ]
    },
    "Err_readonly_FieldProblem": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "err",
          "description": "The mark of a result with an error."
        },
        "error": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/FieldProblem"
          },
          "description": "The error."
        }
      },
      "required": [
        "tag",
        "error"
      ]
    },
    "Err_readonly_P": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "err",
          "description": "The mark of a result with an error."
        },
        "error": {
          "type": "array",
          "items": {},
          "description": "The error."
        }
      },
      "required": [
        "tag",
        "error"
      ]
    },
    "FieldProblem": {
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
      ]
    },
    "Ok_CheckpointDoc_D_K": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "$ref": "#/$defs/CheckpointFields_D",
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_D": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "description": "The value."
        }
      },
      "required": [
        "tag"
      ]
    },
    "Ok_Decision_D_C": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "$ref": "#/$defs/Decision_D_C",
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_ProposalDoc_C_K": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "$ref": "#/$defs/ProposalFields_C",
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_VersionDoc_C_K": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "$ref": "#/$defs/VersionFields_C",
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "Ok_readonly_C": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "ok",
          "description": "The mark of a result with a value."
        },
        "value": {
          "type": "array",
          "items": {},
          "description": "The value."
        }
      },
      "required": [
        "tag",
        "value"
      ]
    },
    "ProposalDecision": {
      "enum": [
        "dropped",
        "kept",
        "open"
      ]
    },
    "ProposalEnd": {
      "type": "object",
      "properties": {
        "at": {
          "type": "string"
        },
        "by": {
          "type": "string"
        },
        "version": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ]
        }
      },
      "required": [
        "at",
        "by",
        "version"
      ]
    },
    "ProposalFields_C": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "`<subject>-p<number>`."
        },
        "number": {
          "type": "number",
          "description": "The number of the proposal: 1 for the first proposal of the subject."
        },
        "base": {
          "type": "number",
          "description": "The version that the changes apply to."
        },
        "at": {
          "type": "string"
        },
        "by": {
          "type": "string",
          "description": "The id of the sender of the proposal."
        },
        "note": {
          "type": "string",
          "description": "The words of the proposal for the person."
        },
        "changes": {
          "type": "array",
          "items": {}
        },
        "decisions": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ProposalDecision"
          },
          "description": "One decision for each change, in the order of the changes."
        },
        "decided": {
          "$ref": "#/$defs/ProposalEnd",
          "description": "The end of the proposal. An open proposal has no end."
        }
      },
      "required": [
        "id",
        "number",
        "base",
        "at",
        "by",
        "note",
        "changes",
        "decisions"
      ]
    },
    "Rebase": {
      "type": "object",
      "properties": {
        "base": {
          "type": "number",
          "description": "The version that the changes were made against."
        },
        "head": {
          "type": "number",
          "description": "The head version, which the kept changes apply to."
        },
        "words": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The words of each change of the proposal, against the head document."
        },
        "meets": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The positions of the changes that meet a later edit of the same part of the document, in order. The mark has this list only when the host gives the document of the base version."
        }
      },
      "required": [
        "base",
        "head",
        "words"
      ]
    },
    "ReplayProblem_P": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "bad"
            },
            "problems": {
              "type": "array",
              "items": {}
            }
          },
          "required": [
            "kind",
            "problems"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "checkpoint"
            },
            "version": {
              "type": "number"
            },
            "problems": {
              "type": "array",
              "items": {}
            }
          },
          "required": [
            "kind",
            "version",
            "problems"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "misfit"
            },
            "version": {
              "type": "number"
            },
            "problems": {
              "type": "array",
              "items": {}
            }
          },
          "required": [
            "kind",
            "version",
            "problems"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "missing"
            },
            "version": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "version"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "range"
            },
            "version": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "version"
          ]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "twice"
            },
            "version": {
              "type": "number"
            }
          },
          "required": [
            "kind",
            "version"
          ]
        }
      ]
    },
    "Result_CheckpointDoc_D_K_readonly_FieldProblem": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_readonly_FieldProblem"
        },
        {
          "$ref": "#/$defs/Ok_CheckpointDoc_D_K"
        }
      ]
    },
    "Result_D_ReplayProblem_P": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_ReplayProblem_P"
        },
        {
          "$ref": "#/$defs/Ok_D"
        }
      ]
    },
    "Result_D_readonly_P": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_readonly_P"
        },
        {
          "$ref": "#/$defs/Ok_D"
        }
      ]
    },
    "Result_Decision_D_C_DecideProblem_P": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_DecideProblem_P"
        },
        {
          "$ref": "#/$defs/Ok_Decision_D_C"
        }
      ]
    },
    "Result_ProposalDoc_C_K_readonly_FieldProblem": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_readonly_FieldProblem"
        },
        {
          "$ref": "#/$defs/Ok_ProposalDoc_C_K"
        }
      ]
    },
    "Result_VersionDoc_C_K_readonly_FieldProblem": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_readonly_FieldProblem"
        },
        {
          "$ref": "#/$defs/Ok_VersionDoc_C_K"
        }
      ]
    },
    "Result_readonly_C_ReplayProblem_P": {
      "anyOf": [
        {
          "$ref": "#/$defs/Err_ReplayProblem_P"
        },
        {
          "$ref": "#/$defs/Ok_readonly_C"
        }
      ]
    },
    "VersionConflict": {
      "type": "object",
      "properties": {
        "code": {
          "const": "CONFLICT"
        },
        "read": {
          "type": "number"
        },
        "head": {
          "type": "number"
        }
      },
      "required": [
        "code",
        "read",
        "head"
      ]
    },
    "VersionFields_C": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "`<subject>-v<version>`."
        },
        "at": {
          "type": "string"
        },
        "by": {
          "type": "string",
          "description": "The id of the sender of the save."
        },
        "version": {
          "type": "number"
        },
        "changes": {
          "type": "array",
          "items": {}
        }
      },
      "required": [
        "id",
        "at",
        "by",
        "version",
        "changes"
      ]
    },
    "VersionStep_C": {
      "type": "object",
      "properties": {
        "version": {
          "type": "number"
        },
        "changes": {
          "type": "array",
          "items": {}
        }
      },
      "required": [
        "version",
        "changes"
      ]
    }
  },
  "procedures": [
    {
      "name": "canRedo",
      "path": [
        "coeval",
        "versions",
        "canRedo"
      ],
      "description": "This function tells if the history has a document for redo.",
      "params": [
        "history"
      ],
      "input": {
        "type": "object",
        "properties": {
          "history": {
            "$ref": "#/$defs/EditHistory_D"
          }
        },
        "required": [
          "history"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
      },
      "generics": [
        "D"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "canUndo",
      "path": [
        "coeval",
        "versions",
        "canUndo"
      ],
      "description": "This function tells if the history has a document for undo.",
      "params": [
        "history"
      ],
      "input": {
        "type": "object",
        "properties": {
          "history": {
            "$ref": "#/$defs/EditHistory_D"
          }
        },
        "required": [
          "history"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
      },
      "generics": [
        "D"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "changeWords",
      "path": [
        "coeval",
        "versions",
        "changeWords"
      ],
      "description": "This function gives the words of each change of a list, for a person. Each change gets the document before it: `before`, then each change before it. A change that does not fit leaves the document as it is. A list comes from a store or from a program, thus a value that is not a change also gets words. The algebra does not read that value.",
      "params": [
        "algebra",
        "before",
        "changes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "algebra": {
            "$ref": "#/$defs/ChangeAlgebra_D_C_P"
          },
          "before": {},
          "changes": {
            "type": "array",
            "items": {}
          }
        },
        "required": [
          "algebra",
          "before",
          "changes"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "generics": [
        "D",
        "C",
        "P"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "changesThatMeet",
      "path": [
        "coeval",
        "versions",
        "changesThatMeet"
      ],
      "description": "This function gives the positions of the changes that meet a later edit. `base` is the document that the changes were made against, and `head` is the document with the later edits.",
      "params": [
        "algebra",
        "base",
        "head",
        "changes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "algebra": {
            "$ref": "#/$defs/ChangeAlgebra_D_C_P"
          },
          "base": {},
          "head": {},
          "changes": {
            "type": "array",
            "items": {}
          }
        },
        "required": [
          "algebra",
          "base",
          "head",
          "changes"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "number"
        }
      },
      "generics": [
        "D",
        "C",
        "P"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkpointDrift",
      "path": [
        "coeval",
        "versions",
        "checkpointDrift"
      ],
      "description": "This function checks a checkpoint against the versions. It gives the changes from the replay to the document of the checkpoint, and an empty list for a good checkpoint. The replay starts at an earlier checkpoint, or from the empty document. The reader of the algebra reads the document of the checkpoint first, and a bad document gives the problem `checkpoint`.",
      "params": [
        "algebra",
        "versions",
        "checkpoint",
        "checkpoints"
      ],
      "input": {
        "type": "object",
        "properties": {
          "algebra": {
            "$ref": "#/$defs/ChangeAlgebra_D_C_P"
          },
          "versions": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/VersionStep_C"
            }
          },
          "checkpoint": {
            "$ref": "#/$defs/DocAt_D"
          },
          "checkpoints": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/DocAt_D"
            }
          }
        },
        "required": [
          "algebra",
          "versions",
          "checkpoint"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_readonly_C_ReplayProblem_P"
      },
      "generics": [
        "D",
        "C",
        "P"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkpointId",
      "path": [
        "coeval",
        "versions",
        "checkpointId"
      ],
      "description": "This function gives the id of the document of a checkpoint.",
      "params": [
        "subject",
        "version"
      ],
      "input": {
        "type": "object",
        "properties": {
          "subject": {
            "type": "string"
          },
          "version": {
            "type": "number"
          }
        },
        "required": [
          "subject",
          "version"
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
      "name": "checkpointProblems",
      "path": [
        "coeval",
        "versions",
        "checkpointProblems"
      ],
      "description": "This function gives the problems of a checkpoint document, one for each bad field. The algebra reads the document in the field `doc`.",
      "params": [
        "algebra",
        "data",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "algebra": {
            "$ref": "#/$defs/ChangeAlgebra_D_C_P"
          },
          "data": {},
          "options": {
            "type": "object",
            "properties": {
              "subject": {
                "type": "string",
                "description": "The name of the field of the subject. The default is `subject`."
              }
            }
          }
        },
        "required": [
          "algebra",
          "data"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/FieldProblem"
        }
      },
      "generics": [
        "D",
        "C",
        "P",
        "K"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "conflictOf",
      "path": [
        "coeval",
        "versions",
        "conflictOf"
      ],
      "description": "This function applies the conflict rule. A write names the version that it read. When the head version is not that version, the write gives `CONFLICT`, and the writer reads again. A good write gives `undefined`.",
      "params": [
        "read",
        "head"
      ],
      "input": {
        "type": "object",
        "properties": {
          "read": {
            "type": "number"
          },
          "head": {
            "type": "number"
          }
        },
        "required": [
          "read",
          "head"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/VersionConflict"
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
      "name": "decide",
      "path": [
        "coeval",
        "versions",
        "decide"
      ],
      "description": "This function keeps the changes at the positions `keep` and drops the others. The kept changes apply to the head document, not to the base version of the proposal. When the head moved after the base, the result has the mark `rebased`. The new document can then differ from the document that the proposal showed. A decide that keeps no change, or whose changes change nothing, makes no version.",
      "params": [
        "algebra",
        "head",
        "proposal",
        "keep",
        "baseDoc"
      ],
      "input": {
        "type": "object",
        "properties": {
          "algebra": {
            "$ref": "#/$defs/ChangeAlgebra_D_C_P"
          },
          "head": {
            "$ref": "#/$defs/DocAt_D"
          },
          "proposal": {
            "$ref": "#/$defs/DecideProposal_C"
          },
          "keep": {
            "type": "array",
            "items": {
              "type": "number"
            },
            "x-procedures-codec": "iterable"
          },
          "baseDoc": {}
        },
        "required": [
          "algebra",
          "head",
          "proposal",
          "keep"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_Decision_D_C_DecideProblem_P"
      },
      "generics": [
        "D",
        "C",
        "P"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "decideProblemText",
      "path": [
        "coeval",
        "versions",
        "decideProblemText"
      ],
      "description": "This function gives the words of a problem of a decide.",
      "params": [
        "algebra",
        "problem"
      ],
      "input": {
        "type": "object",
        "properties": {
          "algebra": {
            "$ref": "#/$defs/ChangeAlgebra_D_C_P"
          },
          "problem": {
            "$ref": "#/$defs/DecideProblem_P"
          }
        },
        "required": [
          "algebra",
          "problem"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "string"
      },
      "generics": [
        "D",
        "C",
        "P"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "firstChanges",
      "path": [
        "coeval",
        "versions",
        "firstChanges"
      ],
      "description": "The changes of version 1: the changes from the empty document to `doc`.",
      "params": [
        "algebra",
        "doc"
      ],
      "input": {
        "type": "object",
        "properties": {
          "algebra": {
            "$ref": "#/$defs/ChangeAlgebra_D_C_P"
          },
          "doc": {}
        },
        "required": [
          "algebra",
          "doc"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {}
      },
      "generics": [
        "D",
        "C",
        "P"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "historyOf",
      "path": [
        "coeval",
        "versions",
        "historyOf"
      ],
      "description": "This function gives the edit history of a document that a person opens: no undo, no redo, and the document is clean.",
      "params": [
        "doc",
        "limit"
      ],
      "input": {
        "type": "object",
        "properties": {
          "doc": {},
          "limit": {
            "type": "number"
          }
        },
        "required": [
          "doc"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/EditHistory_D"
      },
      "generics": [
        "D"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "isCheckpointVersion",
      "path": [
        "coeval",
        "versions",
        "isCheckpointVersion"
      ],
      "description": "This function tells if a host makes a checkpoint after this version: one after each `every` versions.",
      "params": [
        "version",
        "every"
      ],
      "input": {
        "type": "object",
        "properties": {
          "version": {
            "type": "number"
          },
          "every": {
            "type": "number"
          }
        },
        "required": [
          "version"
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
      "name": "isDirty",
      "path": [
        "coeval",
        "versions",
        "isDirty"
      ],
      "description": "This function tells if the present document has changes after the last save or load.",
      "params": [
        "history"
      ],
      "input": {
        "type": "object",
        "properties": {
          "history": {
            "$ref": "#/$defs/EditHistory_D"
          }
        },
        "required": [
          "history"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
      },
      "generics": [
        "D"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "mapHistory",
      "path": [
        "coeval",
        "versions",
        "mapHistory"
      ],
      "description": "This function changes each document of the history, for example for a move of the open document to another place. The change is not an edit: it adds no step of undo, and a clean document stays clean. Each document changes one time only.",
      "params": [
        "history",
        "change"
      ],
      "input": {
        "type": "object",
        "properties": {
          "history": {
            "$ref": "#/$defs/EditHistory_D"
          },
          "change": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (doc: D) => D. It reads each parameter as {\"$ref\": \"<name>\"}: doc.",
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
                "doc"
              ],
              "inputs": [
                {}
              ],
              "output": {}
            }
          }
        },
        "required": [
          "history",
          "change"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/EditHistory_D"
      },
      "generics": [
        "D"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "markSaved",
      "path": [
        "coeval",
        "versions",
        "markSaved"
      ],
      "description": "This function marks a save. The saved document becomes the present document and the clean document. A save can change the document, for example with the hashes of its catalogs. The next edit is a new step.",
      "params": [
        "history",
        "saved"
      ],
      "input": {
        "type": "object",
        "properties": {
          "history": {
            "$ref": "#/$defs/EditHistory_D"
          },
          "saved": {}
        },
        "required": [
          "history"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/EditHistory_D"
      },
      "generics": [
        "D"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "nearestCheckpoint",
      "path": [
        "coeval",
        "versions",
        "nearestCheckpoint"
      ],
      "description": "This function gives the latest checkpoint at or before a version, or `undefined`. A replay to that version needs only the version documents after this checkpoint, thus a host loads only these.",
      "params": [
        "checkpoints",
        "version"
      ],
      "input": {
        "type": "object",
        "properties": {
          "checkpoints": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "version": {
                  "type": "number"
                }
              },
              "required": [
                "version"
              ]
            }
          },
          "version": {
            "type": "number"
          }
        },
        "required": [
          "checkpoints",
          "version"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "version": {
                "type": "number"
              }
            },
            "required": [
              "version"
            ]
          },
          {
            "type": "null"
          }
        ]
      },
      "generics": [
        "T"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "proposalId",
      "path": [
        "coeval",
        "versions",
        "proposalId"
      ],
      "description": "This function gives the id of the document of a proposal.",
      "params": [
        "subject",
        "number"
      ],
      "input": {
        "type": "object",
        "properties": {
          "subject": {
            "type": "string"
          },
          "number": {
            "type": "number"
          }
        },
        "required": [
          "subject",
          "number"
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
      "name": "proposalProblems",
      "path": [
        "coeval",
        "versions",
        "proposalProblems"
      ],
      "description": "This function gives the problems of a proposal document, one for each bad field. It does not apply the changes.",
      "params": [
        "data",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "data": {},
          "options": {
            "$ref": "#/$defs/DocCheckOptions_K"
          }
        },
        "required": [
          "data"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/FieldProblem"
        }
      },
      "generics": [
        "K"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readCheckpoint",
      "path": [
        "coeval",
        "versions",
        "readCheckpoint"
      ],
      "description": "This function gives the checkpoint document of the data, or the problems of each bad field.",
      "params": [
        "algebra",
        "data",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "algebra": {
            "$ref": "#/$defs/ChangeAlgebra_D_C_P"
          },
          "data": {},
          "options": {
            "type": "object",
            "properties": {
              "subject": {
                "type": "string",
                "description": "The name of the field of the subject. The default is `subject`."
              }
            }
          }
        },
        "required": [
          "algebra",
          "data"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_CheckpointDoc_D_K_readonly_FieldProblem"
      },
      "generics": [
        "D",
        "C",
        "P",
        "K"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readProposal",
      "path": [
        "coeval",
        "versions",
        "readProposal"
      ],
      "description": "This function gives the proposal document of the data, or the problems of each bad field.",
      "params": [
        "data",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "data": {},
          "options": {
            "$ref": "#/$defs/DocCheckOptions_K"
          }
        },
        "required": [
          "data"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_ProposalDoc_C_K_readonly_FieldProblem"
      },
      "generics": [
        "C",
        "K"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readVersion",
      "path": [
        "coeval",
        "versions",
        "readVersion"
      ],
      "description": "This function gives the version document of the data, or the problems of each bad field.",
      "params": [
        "data",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "data": {},
          "options": {
            "$ref": "#/$defs/DocCheckOptions_K"
          }
        },
        "required": [
          "data"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_VersionDoc_C_K_readonly_FieldProblem"
      },
      "generics": [
        "C",
        "K"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "rebaseOf",
      "path": [
        "coeval",
        "versions",
        "rebaseOf"
      ],
      "description": "This function tells if the head moved after the base of a proposal. It gives the words of each change against the head document, or `undefined` when the base is the head version. A host shows these words before the person decides.",
      "params": [
        "algebra",
        "head",
        "proposal",
        "baseDoc"
      ],
      "input": {
        "type": "object",
        "properties": {
          "algebra": {
            "$ref": "#/$defs/ChangeAlgebra_D_C_P"
          },
          "head": {
            "$ref": "#/$defs/DocAt_D"
          },
          "proposal": {
            "type": "object",
            "properties": {
              "base": {
                "type": "number",
                "description": "The version that the changes apply to."
              },
              "changes": {
                "type": "array",
                "items": {}
              }
            },
            "required": [
              "base",
              "changes"
            ]
          },
          "baseDoc": {}
        },
        "required": [
          "algebra",
          "head",
          "proposal"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Rebase"
          },
          {
            "type": "null"
          }
        ]
      },
      "generics": [
        "D",
        "C",
        "P"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "recordEdit",
      "path": [
        "coeval",
        "versions",
        "recordEdit"
      ],
      "description": "This function adds an edit to the history. The edit removes each document of redo. An edit that gives the present document is no edit. An edit of the group of the last edit, in its time window, replaces the present document and adds no step.",
      "params": [
        "history",
        "next",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "history": {
            "$ref": "#/$defs/EditHistory_D"
          },
          "next": {},
          "options": {
            "$ref": "#/$defs/EditOptions"
          }
        },
        "required": [
          "history",
          "next"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/EditHistory_D"
      },
      "generics": [
        "D"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "redo",
      "path": [
        "coeval",
        "versions",
        "redo"
      ],
      "description": "This function gives back the document that the last undo took away. With no document for redo, the history stays the same.",
      "params": [
        "history"
      ],
      "input": {
        "type": "object",
        "properties": {
          "history": {
            "$ref": "#/$defs/EditHistory_D"
          }
        },
        "required": [
          "history"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/EditHistory_D"
      },
      "generics": [
        "D"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "replayAt",
      "path": [
        "coeval",
        "versions",
        "replayAt"
      ],
      "description": "This function gives the document at a version from the version documents of the subject, in any order. It starts from the nearest checkpoint at or before `version`, or from the empty document when there is none. Then it applies the changes of each later version up to `version` in order. It does not read the versions before the start. The checkpoint and the result go through the reader of the algebra, because they come from a store.",
      "params": [
        "algebra",
        "versions",
        "version",
        "checkpoints"
      ],
      "input": {
        "type": "object",
        "properties": {
          "algebra": {
            "$ref": "#/$defs/ChangeAlgebra_D_C_P"
          },
          "versions": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/VersionStep_C"
            }
          },
          "version": {
            "type": "number"
          },
          "checkpoints": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/DocAt_D"
            }
          }
        },
        "required": [
          "algebra",
          "versions",
          "version"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_D_ReplayProblem_P"
      },
      "generics": [
        "D",
        "C",
        "P"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "replayProblemText",
      "path": [
        "coeval",
        "versions",
        "replayProblemText"
      ],
      "description": "This function gives the words of a problem of a replay.",
      "params": [
        "algebra",
        "problem"
      ],
      "input": {
        "type": "object",
        "properties": {
          "algebra": {
            "$ref": "#/$defs/ChangeAlgebra_D_C_P"
          },
          "problem": {
            "$ref": "#/$defs/ReplayProblem_P"
          }
        },
        "required": [
          "algebra",
          "problem"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "string"
      },
      "generics": [
        "D",
        "C",
        "P"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "undo",
      "path": [
        "coeval",
        "versions",
        "undo"
      ],
      "description": "This function gives back the document before the present one. With no document for undo, the history stays the same.",
      "params": [
        "history"
      ],
      "input": {
        "type": "object",
        "properties": {
          "history": {
            "$ref": "#/$defs/EditHistory_D"
          }
        },
        "required": [
          "history"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/EditHistory_D"
      },
      "generics": [
        "D"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "versionId",
      "path": [
        "coeval",
        "versions",
        "versionId"
      ],
      "description": "This function gives the id of the document of a version.",
      "params": [
        "subject",
        "version"
      ],
      "input": {
        "type": "object",
        "properties": {
          "subject": {
            "type": "string"
          },
          "version": {
            "type": "number"
          }
        },
        "required": [
          "subject",
          "version"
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
      "name": "versionProblems",
      "path": [
        "coeval",
        "versions",
        "versionProblems"
      ],
      "description": "This function gives the problems of a version document, one for each bad field. It does not apply the changes.",
      "params": [
        "data",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "data": {},
          "options": {
            "$ref": "#/$defs/DocCheckOptions_K"
          }
        },
        "required": [
          "data"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/FieldProblem"
        }
      },
      "generics": [
        "K"
      ],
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
    "types": 21
  }
};
