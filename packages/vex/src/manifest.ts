// The manifest of @mark1russell7/vex 0.20.5, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/vex",
  "version": "0.20.5",
  "entry": ".",
  "namespace": [
    "vex"
  ],
  "$defs": {
    "Axis": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "all"
            }
          },
          "required": [
            "t"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "ancestors"
            }
          },
          "required": [
            "t"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "children"
            }
          },
          "required": [
            "t"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "descendants"
            }
          },
          "required": [
            "t"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "list"
            },
            "list": {
              "$ref": "#/$defs/Expr"
            }
          },
          "required": [
            "t",
            "list"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "neighbors"
            },
            "n": {
              "enum": [
                4,
                8
              ]
            }
          },
          "required": [
            "t",
            "n"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "other"
            }
          },
          "required": [
            "t"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "others"
            }
          },
          "required": [
            "t"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "predecessors"
            }
          },
          "required": [
            "t"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "reachable"
            }
          },
          "required": [
            "t"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "reverse"
            },
            "axis": {
              "$ref": "#/$defs/Axis"
            }
          },
          "required": [
            "t",
            "axis"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "siblings"
            }
          },
          "required": [
            "t"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "successors"
            }
          },
          "required": [
            "t"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "table"
            },
            "name": {
              "type": "string"
            }
          },
          "required": [
            "t",
            "name"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "where"
            },
            "axis": {
              "$ref": "#/$defs/Axis"
            },
            "test": {
              "$ref": "#/$defs/Expr"
            }
          },
          "required": [
            "t",
            "axis",
            "test"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "window"
            },
            "from": {
              "type": "number"
            },
            "to": {
              "type": "number"
            }
          },
          "required": [
            "t",
            "from",
            "to"
          ]
        }
      ]
    },
    "DataLimit": {
      "type": "object",
      "properties": {
        "axis": {
          "$ref": "#/$defs/Axis"
        }
      },
      "required": [
        "axis"
      ]
    },
    "Dependency": {
      "type": "object",
      "properties": {
        "at": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Move"
          },
          "description": "The address of the read. The empty address is the focus."
        },
        "path": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The field path of the read."
        },
        "axes": {
          "type": "array",
          "items": {
            "enum": [
              "all",
              "ancestors",
              "children",
              "descendants",
              "list",
              "neighbors",
              "other",
              "others",
              "predecessors",
              "reachable",
              "reverse",
              "siblings",
              "successors",
              "table",
              "where",
              "window"
            ]
          },
          "description": "The axes around the read, from the outside to the inside. Inside an axis, the focus is the target."
        },
        "axisAt": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Move"
            }
          },
          "description": "The address of each axis in `axes`, in the same order. The empty address is the focus."
        }
      },
      "required": [
        "at",
        "path",
        "axes",
        "axisAt"
      ]
    },
    "Direction": {
      "enum": [
        "after",
        "before",
        "down"
      ]
    },
    "Envelope": {
      "type": "object",
      "properties": {
        "type": {
          "$ref": "#/$defs/TypeRef",
          "description": "The type: a reference to a kind of the world."
        },
        "value": {
          "$ref": "#/$defs/Json",
          "description": "The value."
        },
        "name": {
          "type": "string",
          "description": "The name of a binding. A sequence gives the result of this document to the later steps under this name."
        },
        "own": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The own entries: one evaluator name for each verb. An own entry changes only this document."
        }
      },
      "required": [
        "type",
        "value"
      ]
    },
    "ErrorCode": {
      "enum": [
        "#ARGS",
        "#CALC!",
        "#CYCLE!",
        "#DEPTH!",
        "#N/A",
        "#NAME?",
        "#NUM!",
        "#REF!",
        "#VALUE!"
      ]
    },
    "ErrorDetails": {
      "type": "object",
      "properties": {
        "path": {
          "type": "array",
          "items": {
            "type": "number"
          }
        },
        "origin": {
          "type": "string"
        },
        "focus": {
          "type": "string"
        },
        "op": {
          "type": "string"
        },
        "causes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/VexError"
          }
        },
        "thrown": {}
      }
    },
    "ErrorExtra": {
      "type": "object",
      "properties": {
        "causes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/VexError"
          }
        },
        "thrown": {}
      }
    },
    "ErrorKind": {
      "enum": [
        "args",
        "bad-expression",
        "cycle",
        "depth",
        "empty",
        "invalid-value",
        "kind-mismatch",
        "limit",
        "missing-field",
        "no-graph",
        "no-grid",
        "no-offset",
        "no-table",
        "no-tree",
        "not-a-pair",
        "not-finite",
        "not-instance",
        "out-of-bounds",
        "threw",
        "unbound",
        "undefined-result",
        "unknown-key",
        "unknown-op"
      ]
    },
    "ErrorText": {
      "type": "object",
      "properties": {
        "kind": {
          "$ref": "#/$defs/ErrorKind"
        },
        "message": {
          "type": "string"
        },
        "op": {
          "type": "string"
        }
      },
      "required": [
        "kind",
        "message"
      ]
    },
    "EvalError": {
      "type": "object",
      "properties": {
        "code": {
          "type": "string"
        },
        "reason": {
          "type": "string"
        },
        "place": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          }
        },
        "cause": {}
      },
      "required": [
        "code",
        "reason"
      ]
    },
    "Expr": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "app"
            },
            "op": {
              "type": "string"
            },
            "args": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Expr"
              }
            }
          },
          "required": [
            "tag",
            "op",
            "args"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "call"
            },
            "fn": {
              "type": "string"
            },
            "args": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Expr"
              }
            }
          },
          "required": [
            "tag",
            "fn",
            "args"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "each"
            },
            "axis": {
              "$ref": "#/$defs/Axis"
            },
            "body": {
              "$ref": "#/$defs/Expr"
            },
            "at": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Move"
              }
            },
            "as": {
              "anyOf": [
                {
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
                {
                  "type": "array",
                  "prefixItems": [
                    {
                      "type": "string"
                    }
                  ],
                  "minItems": 1,
                  "maxItems": 1
                }
              ]
            }
          },
          "required": [
            "tag",
            "axis",
            "body"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "ext"
            },
            "kind": {
              "type": "string"
            },
            "data": {}
          },
          "required": [
            "tag",
            "kind"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "fix"
            },
            "name": {
              "type": "string"
            },
            "join": {
              "$ref": "#/$defs/FixJoin"
            },
            "init": {
              "$ref": "#/$defs/Expr"
            },
            "step": {
              "$ref": "#/$defs/Expr"
            }
          },
          "required": [
            "tag",
            "name",
            "join",
            "init",
            "step"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "fn"
            },
            "params": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "body": {
              "$ref": "#/$defs/Expr"
            }
          },
          "required": [
            "tag",
            "params",
            "body"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "fold"
            },
            "axis": {
              "$ref": "#/$defs/Axis"
            },
            "init": {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "$ref": "#/$defs/Expr"
              }
            },
            "step": {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "$ref": "#/$defs/Expr"
              }
            },
            "result": {
              "$ref": "#/$defs/Expr"
            },
            "at": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Move"
              }
            },
            "as": {
              "anyOf": [
                {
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
                {
                  "type": "array",
                  "prefixItems": [
                    {
                      "type": "string"
                    }
                  ],
                  "minItems": 1,
                  "maxItems": 1
                }
              ]
            }
          },
          "required": [
            "tag",
            "axis",
            "init",
            "step",
            "result"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "iterate"
            },
            "limit": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "$ref": "#/$defs/DataLimit"
                }
              ]
            },
            "init": {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "$ref": "#/$defs/Expr"
              }
            },
            "step": {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "$ref": "#/$defs/Expr"
              }
            },
            "until": {
              "$ref": "#/$defs/Expr"
            },
            "result": {
              "$ref": "#/$defs/Expr"
            }
          },
          "required": [
            "tag",
            "limit",
            "init",
            "step",
            "result"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "last"
            },
            "name": {
              "type": "string"
            }
          },
          "required": [
            "tag",
            "name"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "let"
            },
            "bind": {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "$ref": "#/$defs/Expr"
              }
            },
            "body": {
              "$ref": "#/$defs/Expr"
            }
          },
          "required": [
            "tag",
            "bind",
            "body"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "lit"
            },
            "value": {}
          },
          "required": [
            "tag"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "rec"
            },
            "fields": {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "$ref": "#/$defs/Expr"
              }
            }
          },
          "required": [
            "tag",
            "fields"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "ref"
            },
            "path": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "at": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Move"
              }
            }
          },
          "required": [
            "tag",
            "path"
          ]
        },
        {
          "type": "object",
          "properties": {
            "tag": {
              "const": "var"
            },
            "name": {
              "type": "string"
            }
          },
          "required": [
            "tag",
            "name"
          ]
        }
      ]
    },
    "FixJoin": {
      "enum": [
        "and",
        "max",
        "min",
        "or"
      ]
    },
    "FixedMove": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "index"
            },
            "i": {
              "type": "number"
            }
          },
          "required": [
            "t",
            "i"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "key"
            },
            "key": {
              "type": "string"
            }
          },
          "required": [
            "t",
            "key"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "offset"
            },
            "d": {
              "type": "array",
              "items": {
                "type": "number"
              }
            }
          },
          "required": [
            "t",
            "d"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "origin"
            }
          },
          "required": [
            "t"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "other"
            }
          },
          "required": [
            "t"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "parent"
            }
          },
          "required": [
            "t"
          ]
        }
      ]
    },
    "Json": {
      "anyOf": [
        {
          "type": "boolean"
        },
        {
          "type": "null"
        },
        {
          "type": "string"
        },
        {
          "type": "number"
        },
        {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Json"
          }
        },
        {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Json"
          }
        }
      ]
    },
    "Key": {
      "anyOf": [
        {
          "type": "string"
        },
        {
          "type": "number"
        }
      ]
    },
    "ListItem_T": {
      "type": "object",
      "properties": {
        "key": {
          "type": "string"
        },
        "result": {
          "$ref": "#/$defs/Result_T"
        }
      },
      "required": [
        "key",
        "result"
      ]
    },
    "Move": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "index"
            },
            "i": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "$ref": "#/$defs/Expr"
                }
              ]
            }
          },
          "required": [
            "t",
            "i"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "key"
            },
            "key": {
              "anyOf": [
                {
                  "type": "string"
                },
                {
                  "$ref": "#/$defs/Expr"
                }
              ]
            }
          },
          "required": [
            "t",
            "key"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "offset"
            },
            "d": {
              "type": "array",
              "items": {
                "type": "number"
              }
            }
          },
          "required": [
            "t",
            "d"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "origin"
            }
          },
          "required": [
            "t"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "other"
            }
          },
          "required": [
            "t"
          ]
        },
        {
          "type": "object",
          "properties": {
            "t": {
              "const": "parent"
            }
          },
          "required": [
            "t"
          ]
        }
      ]
    },
    "None": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "none"
        }
      },
      "required": [
        "tag"
      ]
    },
    "Optional_T": {
      "anyOf": [
        {
          "$ref": "#/$defs/None"
        },
        {
          "$ref": "#/$defs/Some_T"
        }
      ]
    },
    "Position": {
      "type": "object",
      "properties": {
        "origin": {
          "type": "string"
        },
        "focus": {
          "type": "string"
        }
      },
      "required": [
        "origin",
        "focus"
      ]
    },
    "ProgramStep": {
      "type": "object",
      "properties": {
        "step": {
          "$ref": "#/$defs/VexStep"
        },
        "reason": {
          "type": "string",
          "description": "The reason as text."
        },
        "construct": {
          "type": "string",
          "description": "The construct that needs the step. A program of step A has none."
        },
        "path": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The path of the node of the construct, as child indexes (EVAL.LOCATION). A program of step A has none."
        }
      },
      "required": [
        "step",
        "reason"
      ]
    },
    "Read": {
      "type": "object",
      "properties": {
        "key": {
          "type": "string"
        },
        "path": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "ok": {
          "type": "boolean"
        }
      },
      "required": [
        "key",
        "path",
        "ok"
      ]
    },
    "Result": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "error": {
              "$ref": "#/$defs/EvalError"
            }
          },
          "required": [
            "ok",
            "error"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "value": {}
          },
          "required": [
            "ok"
          ]
        }
      ]
    },
    "Result_Envelope": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "error": {
              "$ref": "#/$defs/VexError"
            }
          },
          "required": [
            "ok",
            "error"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "value": {
              "$ref": "#/$defs/Envelope"
            }
          },
          "required": [
            "ok",
            "value"
          ]
        }
      ]
    },
    "Result_Expr": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "error": {
              "$ref": "#/$defs/VexError"
            }
          },
          "required": [
            "ok",
            "error"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "value": {
              "$ref": "#/$defs/Expr"
            }
          },
          "required": [
            "ok",
            "value"
          ]
        }
      ]
    },
    "Result_T": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "error": {
              "$ref": "#/$defs/VexError"
            }
          },
          "required": [
            "ok",
            "error"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "value": {}
          },
          "required": [
            "ok"
          ]
        }
      ]
    },
    "Result_readonly_FixedMove": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "error": {
              "$ref": "#/$defs/VexError"
            }
          },
          "required": [
            "ok",
            "error"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "value": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/FixedMove"
              }
            }
          },
          "required": [
            "ok",
            "value"
          ]
        }
      ]
    },
    "Result_string": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "error": {
              "$ref": "#/$defs/VexError"
            }
          },
          "required": [
            "ok",
            "error"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "value": {
              "type": "string"
            }
          },
          "required": [
            "ok",
            "value"
          ]
        }
      ]
    },
    "Some_T": {
      "type": "object",
      "properties": {
        "tag": {
          "const": "some"
        },
        "value": {}
      },
      "required": [
        "tag"
      ]
    },
    "StepOptions": {
      "type": "object",
      "properties": {
        "maxStep": {
          "enum": [
            "A",
            "B",
            "C"
          ],
          "description": "The highest step that the host accepts. The default is `DEFAULT_MAX_STEP`, step B."
        }
      }
    },
    "Trace": {
      "type": "object",
      "properties": {
        "events": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/TraceEvent"
          }
        },
        "result": {
          "$ref": "#/$defs/Result_T"
        }
      },
      "required": [
        "events",
        "result"
      ]
    },
    "TraceEvent": {
      "type": "object",
      "properties": {
        "path": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The position of the node in the expression tree."
        },
        "tag": {
          "enum": [
            "app",
            "call",
            "each",
            "ext",
            "fix",
            "fn",
            "fold",
            "iterate",
            "last",
            "let",
            "lit",
            "rec",
            "ref",
            "var"
          ]
        },
        "label": {
          "type": "string",
          "description": "A short text for the node: the op name, the variable name or the field path."
        },
        "origin": {
          "type": "string",
          "description": "The key where the evaluation started."
        },
        "focus": {
          "type": "string",
          "description": "The key where relative references read. Inside an axis, this is the target."
        },
        "reads": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Read"
          },
          "description": "The field reads of a reference node."
        },
        "round": {
          "type": "object",
          "properties": {
            "index": {
              "type": "number"
            },
            "changed": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "index",
            "changed"
          ],
          "description": "The round of a `fix`: its count from 0, and the keys of the rows that it changed (FIX.TRACE). The result is the column."
        },
        "result": {
          "$ref": "#/$defs/Result_T",
          "description": "The result of the node."
        }
      },
      "required": [
        "path",
        "tag",
        "label",
        "origin",
        "focus",
        "result"
      ]
    },
    "TypeRef": {
      "anyOf": [
        {
          "type": "string"
        },
        {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          }
        },
        {
          "type": "object",
          "properties": {
            "type": {
              "const": "ref"
            },
            "value": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Json"
              }
            }
          },
          "required": [
            "type",
            "value"
          ]
        }
      ]
    },
    "VexError": {
      "type": "object",
      "properties": {
        "code": {
          "$ref": "#/$defs/ErrorCode",
          "description": "The spreadsheet-style code, for example `#REF!`."
        },
        "kind": {
          "$ref": "#/$defs/ErrorKind",
          "description": "The cause in more detail."
        },
        "message": {
          "type": "string",
          "description": "A sentence that tells what went wrong."
        },
        "path": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The position of the failed node in the expression tree. The root is `[]`."
        },
        "origin": {
          "type": "string",
          "description": "The key where the evaluation started."
        },
        "focus": {
          "type": "string",
          "description": "The key where relative references read when the error occurred."
        },
        "op": {
          "type": "string",
          "description": "The op name, for errors of an op."
        },
        "causes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/VexError"
          },
          "description": "The errors of the arguments, for the code `#ARGS`."
        },
        "thrown": {
          "description": "The value that an op threw, for the kind `threw`."
        }
      },
      "required": [
        "code",
        "kind",
        "message",
        "path"
      ]
    },
    "VexList_T": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "vex.list"
        },
        "items": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ListItem_T"
          }
        }
      },
      "required": [
        "kind",
        "items"
      ]
    },
    "VexStep": {
      "enum": [
        "A",
        "B",
        "C"
      ]
    }
  },
  "procedures": [
    {
      "name": "addrExprs",
      "path": [
        "vex",
        "addrExprs"
      ],
      "description": "This function gives the expressions of the computed moves of an address, in the order of the moves.",
      "params": [
        "at"
      ],
      "input": {
        "type": "object",
        "properties": {
          "at": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Move"
            }
          }
        },
        "required": [
          "at"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Expr"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "app",
      "path": [
        "vex",
        "app"
      ],
      "description": "This function makes the application of an op to arguments. For a method op, the first argument is the receiver.",
      "params": [
        "op"
      ],
      "rest": "args",
      "input": {
        "type": "object",
        "properties": {
          "op": {
            "type": "string"
          },
          "args": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Expr"
            }
          }
        },
        "required": [
          "op"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "tag": {
            "const": "app"
          },
          "op": {
            "type": "string"
          },
          "args": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Expr"
            }
          }
        },
        "required": [
          "tag",
          "op",
          "args"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "asList",
      "path": [
        "vex",
        "asList"
      ],
      "description": "This function gives a list, the list of an array, or `undefined` for another value (LIST.ARRAY).",
      "params": [
        "u",
        "missing"
      ],
      "input": {
        "type": "object",
        "properties": {
          "u": {},
          "missing": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (message: string) => VexError. It reads each parameter as {\"$ref\": \"<name>\"}: message.",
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
                "message"
              ],
              "inputs": [
                {
                  "type": "string"
                }
              ],
              "output": {
                "$ref": "#/$defs/VexError"
              }
            }
          }
        },
        "required": [
          "u",
          "missing"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/VexList_T"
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
      "name": "axisExprs",
      "path": [
        "vex",
        "axisExprs"
      ],
      "description": "This function gives the expressions of an axis, in the order of their child indexes. The expression of the axis `list` comes first, and then the tests of the `where` axes from the inside out. It uses a loop, not recursion.",
      "params": [
        "a"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/Axis"
          }
        },
        "required": [
          "a"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Expr"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "call",
      "path": [
        "vex",
        "call"
      ],
      "description": "This function makes a call of a bound function (FN.CALL). The body evaluates at the position of the call.",
      "params": [
        "name"
      ],
      "rest": "args",
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "args": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Expr"
            }
          }
        },
        "required": [
          "name"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "tag": {
            "const": "call"
          },
          "fn": {
            "type": "string"
          },
          "args": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Expr"
            }
          }
        },
        "required": [
          "tag",
          "fn",
          "args"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "cell",
      "path": [
        "vex",
        "cell"
      ],
      "description": "This function makes a read of the column `column` at the address `at` from the focus. An address of fixed moves gives a cell reference. A computed move is an expression, not data (SHEET.CELL.COMPUTED). Thus it goes in the address of the axis `window(0, 0)`, and the read is the one item of that axis. Each tier and the JSON form have this form.",
      "params": [
        "column",
        "at"
      ],
      "input": {
        "type": "object",
        "properties": {
          "column": {
            "type": "string"
          },
          "at": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Move"
            }
          }
        },
        "required": [
          "column"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Expr"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "chainResult",
      "path": [
        "vex",
        "chainResult"
      ],
      "description": "This function applies `f` to the value of a `Result`, and `f` gives a `Result`. An error stays the same.",
      "params": [
        "r",
        "f"
      ],
      "input": {
        "type": "object",
        "properties": {
          "r": {
            "$ref": "#/$defs/Result_T"
          },
          "f": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (value: T) => Result<U>. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                "$ref": "#/$defs/Result_T"
              }
            }
          }
        },
        "required": [
          "r",
          "f"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_T"
      },
      "generics": [
        "T",
        "U"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "children",
      "path": [
        "vex",
        "children"
      ],
      "description": "This function gives the child expressions of an expression, in the order of their child index. The expressions of the computed moves of an address come last. They evaluate at the position of their node, also for an axis.",
      "params": [
        "e"
      ],
      "input": {
        "type": "object",
        "properties": {
          "e": {
            "$ref": "#/$defs/Expr"
          }
        },
        "required": [
          "e"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Expr"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "codeOf",
      "path": [
        "vex",
        "codeOf"
      ],
      "description": "This function gives the code of an error kind.",
      "params": [
        "kind"
      ],
      "input": {
        "type": "object",
        "properties": {
          "kind": {
            "$ref": "#/$defs/ErrorKind"
          }
        },
        "required": [
          "kind"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ErrorCode"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "columnOrder",
      "path": [
        "vex",
        "columnOrder"
      ],
      "description": "This function gives the columns of a sheet in an order where each column comes after the columns that it reads. The columns of a cycle keep their order. The columns with formulas of cells only come last.",
      "params": [
        "columns",
        "cells"
      ],
      "input": {
        "type": "object",
        "properties": {
          "columns": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "$ref": "#/$defs/Expr"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map"
          },
          "cells": {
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
                    "type": "array",
                    "prefixItems": [
                      {
                        "type": "string"
                      },
                      {
                        "$ref": "#/$defs/Expr"
                      }
                    ],
                    "minItems": 2,
                    "maxItems": 2
                  },
                  "x-procedures-codec": "map"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map"
          }
        },
        "required": [
          "columns",
          "cells"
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
      "name": "dataLimit",
      "path": [
        "vex",
        "dataLimit"
      ],
      "description": "This function makes the limit of `iterate` from the size of the data: the number of targets of an axis (ITERATE.LIMIT.DATA).",
      "params": [
        "axis"
      ],
      "input": {
        "type": "object",
        "properties": {
          "axis": {
            "$ref": "#/$defs/Axis"
          }
        },
        "required": [
          "axis"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/DataLimit"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "deps",
      "path": [
        "vex",
        "deps"
      ],
      "description": "This function gives the static reads of an expression. A host can use them to recompute a program only when a field that it reads changes. A computed move reads a key that only a run knows. Its address keeps the expression, and the reads of that expression are in the list too (DEPS.COMPUTED). The kernel walks the document with a stack, so an expression of any depth works (EVAL.NESTING).",
      "params": [
        "e"
      ],
      "input": {
        "type": "object",
        "properties": {
          "e": {
            "$ref": "#/$defs/Expr"
          }
        },
        "required": [
          "e"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Dependency"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "describeType",
      "path": [
        "vex",
        "describeType"
      ],
      "description": "This function gives a short name for the type of a value, for error messages.",
      "params": [
        "u"
      ],
      "input": {
        "type": "object",
        "properties": {
          "u": {}
        },
        "required": [
          "u"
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
      "name": "each",
      "path": [
        "vex",
        "each"
      ],
      "description": "This function evaluates `body` once for each target of `axis`. The result is a list. With `at`, the axis finds its targets from the key of that address, not from the focus. With `as`, the body of a loop over the axis `list` reads the value of each item and its position by these names (AXIS.LIST.ITEM, AXIS.LIST.INDEX).",
      "params": [
        "axis",
        "body",
        "at",
        "as"
      ],
      "input": {
        "type": "object",
        "properties": {
          "axis": {
            "$ref": "#/$defs/Axis"
          },
          "body": {
            "$ref": "#/$defs/Expr"
          },
          "at": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Move"
            }
          },
          "as": {
            "anyOf": [
              {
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
              {
                "type": "array",
                "prefixItems": [
                  {
                    "type": "string"
                  }
                ],
                "minItems": 1,
                "maxItems": 1
              }
            ]
          }
        },
        "required": [
          "axis",
          "body"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "tag": {
            "const": "each"
          },
          "axis": {
            "$ref": "#/$defs/Axis"
          },
          "body": {
            "$ref": "#/$defs/Expr"
          },
          "at": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Move"
            }
          },
          "as": {
            "anyOf": [
              {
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
              {
                "type": "array",
                "prefixItems": [
                  {
                    "type": "string"
                  }
                ],
                "minItems": 1,
                "maxItems": 1
              }
            ]
          }
        },
        "required": [
          "tag",
          "axis",
          "body"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "errorAt",
      "path": [
        "vex",
        "errorAt"
      ],
      "description": "This function makes the error of a text at a node: the path of the node, with its origin and its focus.",
      "params": [
        "t",
        "pos",
        "path",
        "extra"
      ],
      "input": {
        "type": "object",
        "properties": {
          "t": {
            "$ref": "#/$defs/ErrorText"
          },
          "pos": {
            "$ref": "#/$defs/Position"
          },
          "path": {
            "type": "array",
            "items": {
              "type": "number"
            }
          },
          "extra": {
            "$ref": "#/$defs/ErrorExtra"
          }
        },
        "required": [
          "t",
          "pos",
          "path"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/VexError"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "ext",
      "path": [
        "vex",
        "ext"
      ],
      "description": "This function makes an expression of an extension kind.",
      "params": [
        "kind",
        "data"
      ],
      "input": {
        "type": "object",
        "properties": {
          "kind": {
            "type": "string"
          },
          "data": {}
        },
        "required": [
          "kind",
          "data"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "tag": {
            "const": "ext"
          },
          "kind": {
            "type": "string"
          },
          "data": {}
        },
        "required": [
          "tag",
          "kind"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "fail",
      "path": [
        "vex",
        "fail"
      ],
      "description": "This function makes a failed `Result`.",
      "params": [
        "error"
      ],
      "input": {
        "type": "object",
        "properties": {
          "error": {
            "$ref": "#/$defs/VexError"
          }
        },
        "required": [
          "error"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_T"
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
      "name": "fix",
      "path": [
        "vex",
        "fix"
      ],
      "description": "This function makes a fixed-point column (FIX.ROUNDS). `init` gives the first value of each row. `step` gives the next value of each row, and it reads the last round with `last`. `join` joins each next value to the old value of its row.",
      "params": [
        "name",
        "join",
        "init",
        "step"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "join": {
            "$ref": "#/$defs/FixJoin"
          },
          "init": {
            "$ref": "#/$defs/Expr"
          },
          "step": {
            "$ref": "#/$defs/Expr"
          }
        },
        "required": [
          "name",
          "join",
          "init",
          "step"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "tag": {
            "const": "fix"
          },
          "name": {
            "type": "string"
          },
          "join": {
            "$ref": "#/$defs/FixJoin"
          },
          "init": {
            "$ref": "#/$defs/Expr"
          },
          "step": {
            "$ref": "#/$defs/Expr"
          }
        },
        "required": [
          "tag",
          "name",
          "join",
          "init",
          "step"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "fixAddr",
      "path": [
        "vex",
        "fixAddr"
      ],
      "description": "This function gives the fixed moves of an address. `values` has the value of the expression of each computed move, in order (NAV.COMPUTED). A key that is not a text, or a position that is not a number, gives `#VALUE!`.",
      "params": [
        "addr",
        "values",
        "at"
      ],
      "input": {
        "type": "object",
        "properties": {
          "addr": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Move"
            }
          },
          "values": {
            "type": "array",
            "items": {}
          },
          "at": {
            "$ref": "#/$defs/Position"
          }
        },
        "required": [
          "addr",
          "values",
          "at"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_readonly_FixedMove"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "fixRounds",
      "path": [
        "vex",
        "fixRounds"
      ],
      "description": "This function gives the largest number of rounds of a column of `rows` rows. A boolean column changes at least one row in each round before the last, and a row changes one time. A path has fewer rows than the column, so a number column stops in this bound when its steps follow paths (FIX.LIMIT).",
      "params": [
        "rows"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rows": {
            "type": "number"
          }
        },
        "required": [
          "rows"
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
      "name": "fixValueError",
      "path": [
        "vex",
        "fixValueError"
      ],
      "description": "This function gives the reason that a value cannot be a value of a row, or `undefined` for a good value (FIX.KIND).",
      "params": [
        "name",
        "join",
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "join": {
            "$ref": "#/$defs/FixJoin"
          },
          "value": {}
        },
        "required": [
          "name",
          "join",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/ErrorText"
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
      "name": "fn",
      "path": [
        "vex",
        "fn"
      ],
      "description": "This function makes a function (FN.BIND): the names of its parameters and its body. A function is only the value of a binding of `let`. The body sees the names of the place of that `let`, so a function cannot call itself.",
      "params": [
        "params",
        "body"
      ],
      "input": {
        "type": "object",
        "properties": {
          "params": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "body": {
            "$ref": "#/$defs/Expr"
          }
        },
        "required": [
          "params",
          "body"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "tag": {
            "const": "fn"
          },
          "params": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "body": {
            "$ref": "#/$defs/Expr"
          }
        },
        "required": [
          "tag",
          "params",
          "body"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "fold",
      "path": [
        "vex",
        "fold"
      ],
      "description": "This function makes a fold: a step at each target of `axis`, in order. `init` gives the names and their first values, and `step` gives the next values. `result` gives the value from the last values (LOOP.NAMES, FOLD.ORDER). With `as`, the steps of a fold over the axis `list` read the value of each item and its position by these names (AXIS.LIST.ITEM, AXIS.LIST.INDEX).",
      "params": [
        "axis",
        "init",
        "step",
        "result",
        "at",
        "as"
      ],
      "input": {
        "type": "object",
        "properties": {
          "axis": {
            "$ref": "#/$defs/Axis"
          },
          "init": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/Expr"
            }
          },
          "step": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/Expr"
            }
          },
          "result": {
            "$ref": "#/$defs/Expr"
          },
          "at": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Move"
            }
          },
          "as": {
            "anyOf": [
              {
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
              {
                "type": "array",
                "prefixItems": [
                  {
                    "type": "string"
                  }
                ],
                "minItems": 1,
                "maxItems": 1
              }
            ]
          }
        },
        "required": [
          "axis",
          "init",
          "step",
          "result"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "tag": {
            "const": "fold"
          },
          "axis": {
            "$ref": "#/$defs/Axis"
          },
          "init": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/Expr"
            }
          },
          "step": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/Expr"
            }
          },
          "result": {
            "$ref": "#/$defs/Expr"
          },
          "at": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Move"
            }
          },
          "as": {
            "anyOf": [
              {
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
              {
                "type": "array",
                "prefixItems": [
                  {
                    "type": "string"
                  }
                ],
                "minItems": 1,
                "maxItems": 1
              }
            ]
          }
        },
        "required": [
          "tag",
          "axis",
          "init",
          "step",
          "result"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "formatError",
      "path": [
        "vex",
        "formatError"
      ],
      "description": "This function gives a short text for an error, for example `#REF! unknown-key: there is no key \"Z\"`.",
      "params": [
        "e"
      ],
      "input": {
        "type": "object",
        "properties": {
          "e": {
            "$ref": "#/$defs/VexError"
          }
        },
        "required": [
          "e"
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
      "name": "formatTrace",
      "path": [
        "vex",
        "formatTrace"
      ],
      "description": "This function gives a text form of a trace. Each event has one line, in finish order. The indent of a line shows the depth of the node. A domain with `show` gives the text of its values. The golden tests compare this text.",
      "params": [
        "trace",
        "domains"
      ],
      "input": {
        "type": "object",
        "properties": {
          "trace": {
            "$ref": "#/$defs/Trace"
          }
        },
        "required": [
          "trace"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "string"
      },
      "omitted": [
        "domains"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "fromDocument",
      "path": [
        "vex",
        "fromDocument"
      ],
      "description": "This function reads an expression from a document (DOC.TERM). It is the inverse of `toDocument`. The kernel checks the document first (DOC.CHECK). A document that is not valid gives `#VALUE!` with its location, and a document nested deeper than the kernel takes gives `#DEPTH!` (DOC.ERROR). The expression of a valid document is valid (EVAL.SHAPE).",
      "params": [
        "doc",
        "domains"
      ],
      "input": {
        "type": "object",
        "properties": {
          "doc": {}
        },
        "required": [
          "doc"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_Expr"
      },
      "omitted": [
        "domains"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "getOr",
      "path": [
        "vex",
        "getOr"
      ],
      "description": "This function gives the value of an `Optional`, or `fallback` if it is empty.",
      "params": [
        "o",
        "fallback"
      ],
      "input": {
        "type": "object",
        "properties": {
          "o": {
            "$ref": "#/$defs/Optional_T"
          },
          "fallback": {}
        },
        "required": [
          "o",
          "fallback"
        ],
        "additionalProperties": false
      },
      "output": {},
      "generics": [
        "T",
        "U"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "index",
      "path": [
        "vex",
        "index"
      ],
      "description": "The move to a position in the key order. The position can be an expression that gives a number.",
      "params": [
        "i"
      ],
      "input": {
        "type": "object",
        "properties": {
          "i": {
            "type": "number"
          }
        },
        "required": [
          "i"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/FixedMove"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "isAxis",
      "path": [
        "vex",
        "isAxis"
      ],
      "description": "This function tells if a value is a valid axis. It checks the tests of `where` too.",
      "params": [
        "u"
      ],
      "input": {
        "type": "object",
        "properties": {
          "u": {}
        },
        "required": [
          "u"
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
      "name": "isCellRef",
      "path": [
        "vex",
        "isCellRef"
      ],
      "description": "This function tells if the data of an extension is a cell reference: a column, and an address of fixed moves.",
      "params": [
        "u"
      ],
      "input": {
        "type": "object",
        "properties": {
          "u": {}
        },
        "required": [
          "u"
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
      "name": "isDepthError",
      "path": [
        "vex",
        "isDepthError"
      ],
      "description": "This function tells if an error is `#DEPTH!`. `ifError` and the reductions that skip errors do not hide it (EVAL.DEPTH).",
      "params": [
        "e"
      ],
      "input": {
        "type": "object",
        "properties": {
          "e": {
            "$ref": "#/$defs/VexError"
          }
        },
        "required": [
          "e"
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
      "name": "isDocument",
      "path": [
        "vex",
        "isDocument"
      ],
      "description": "This function tells if a value is a document: an envelope `{ type, value }`. A node of the tagged IR is not an envelope, because it has the key `tag`. Thus `compile` and `evaluate` can take either one (DOC.ENTRY).",
      "params": [
        "u"
      ],
      "input": {
        "type": "object",
        "properties": {
          "u": {}
        },
        "required": [
          "u"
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
      "name": "isExpr",
      "path": [
        "vex",
        "isExpr"
      ],
      "description": "This function tells if a value is a valid expression. It checks the whole tree.",
      "params": [
        "u"
      ],
      "input": {
        "type": "object",
        "properties": {
          "u": {}
        },
        "required": [
          "u"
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
      "name": "isFieldName",
      "path": [
        "vex",
        "isFieldName"
      ],
      "description": "This function tells if a segment of a path can name a field. A compiler uses the same rule as the interpreter.",
      "params": [
        "seg"
      ],
      "input": {
        "type": "object",
        "properties": {
          "seg": {
            "type": "string"
          }
        },
        "required": [
          "seg"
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
      "name": "isFixedAddr",
      "path": [
        "vex",
        "isFixedAddr"
      ],
      "description": "This function tells if each move of an address is fixed.",
      "params": [
        "at"
      ],
      "input": {
        "type": "object",
        "properties": {
          "at": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Move"
            }
          }
        },
        "required": [
          "at"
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
      "name": "isListOp",
      "path": [
        "vex",
        "isListOp"
      ],
      "description": "This function tells if a name is the name of a core list op.",
      "params": [
        "op"
      ],
      "input": {
        "type": "object",
        "properties": {
          "op": {
            "type": "string"
          }
        },
        "required": [
          "op"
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
      "name": "isMove",
      "path": [
        "vex",
        "isMove"
      ],
      "description": "This function tells if a value is a valid move. The expression of a computed move must be valid too.",
      "params": [
        "u"
      ],
      "input": {
        "type": "object",
        "properties": {
          "u": {}
        },
        "required": [
          "u"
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
      "name": "isNone",
      "path": [
        "vex",
        "isNone"
      ],
      "description": "This function tells if an `Optional` is empty.",
      "params": [
        "o"
      ],
      "input": {
        "type": "object",
        "properties": {
          "o": {
            "$ref": "#/$defs/Optional_T"
          }
        },
        "required": [
          "o"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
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
      "name": "isOpName",
      "path": [
        "vex",
        "isOpName"
      ],
      "description": "This function tells if a name can be an op name.",
      "params": [
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          }
        },
        "required": [
          "name"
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
      "name": "isSome",
      "path": [
        "vex",
        "isSome"
      ],
      "description": "This function tells if an `Optional` holds a value.",
      "params": [
        "o"
      ],
      "input": {
        "type": "object",
        "properties": {
          "o": {
            "$ref": "#/$defs/Optional_T"
          }
        },
        "required": [
          "o"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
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
      "name": "isStackOverflow",
      "path": [
        "vex",
        "isStackOverflow"
      ],
      "description": "This function tells if an exception is the report of the engine that the call stack is full. V8 and JavaScriptCore throw a `RangeError`. SpiderMonkey throws an `InternalError` (\"too much recursion\").",
      "params": [
        "thrown"
      ],
      "input": {
        "type": "object",
        "properties": {
          "thrown": {}
        },
        "required": [
          "thrown"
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
      "name": "isVexList",
      "path": [
        "vex",
        "isVexList"
      ],
      "description": "This function tells if a value is a Vex list (LIST.SHAPE). A list has the kind `vex.list`, and each item has a text key and a result. Another value with the kind `vex.list` is a record, so no list op applies to it. A frozen list passes the check once.",
      "params": [
        "u"
      ],
      "input": {
        "type": "object",
        "properties": {
          "u": {}
        },
        "required": [
          "u"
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
      "name": "iterate",
      "path": [
        "vex",
        "iterate"
      ],
      "description": "This function makes an iteration: up to `limit` steps. `init` gives the names and their first values, and `step` gives the next values. A true `until` stops it, and `result` gives the value (ITERATE.LIMIT, ITERATE.UNTIL).",
      "params": [
        "limit",
        "init",
        "step",
        "result",
        "until"
      ],
      "input": {
        "type": "object",
        "properties": {
          "limit": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "$ref": "#/$defs/DataLimit"
              }
            ]
          },
          "init": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/Expr"
            }
          },
          "step": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/Expr"
            }
          },
          "result": {
            "$ref": "#/$defs/Expr"
          },
          "until": {
            "$ref": "#/$defs/Expr"
          }
        },
        "required": [
          "limit",
          "init",
          "step",
          "result"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "tag": {
            "const": "iterate"
          },
          "limit": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "$ref": "#/$defs/DataLimit"
              }
            ]
          },
          "init": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/Expr"
            }
          },
          "step": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/Expr"
            }
          },
          "until": {
            "$ref": "#/$defs/Expr"
          },
          "result": {
            "$ref": "#/$defs/Expr"
          }
        },
        "required": [
          "tag",
          "limit",
          "init",
          "step",
          "result"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "joinKind",
      "path": [
        "vex",
        "joinKind"
      ],
      "description": "This function gives the kind of the values of a join.",
      "params": [
        "join"
      ],
      "input": {
        "type": "object",
        "properties": {
          "join": {
            "$ref": "#/$defs/FixJoin"
          }
        },
        "required": [
          "join"
        ],
        "additionalProperties": false
      },
      "output": {
        "enum": [
          "boolean",
          "number"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "key",
      "path": [
        "vex",
        "key"
      ],
      "description": "The move to an absolute key. The key can be an expression that gives a text.",
      "params": [
        "k"
      ],
      "input": {
        "type": "object",
        "properties": {
          "k": {
            "type": "string"
          }
        },
        "required": [
          "k"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/FixedMove"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "labelOf",
      "path": [
        "vex",
        "labelOf"
      ],
      "description": "This function gives the label of a node, for traces.",
      "params": [
        "e"
      ],
      "input": {
        "type": "object",
        "properties": {
          "e": {
            "$ref": "#/$defs/Expr"
          }
        },
        "required": [
          "e"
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
      "name": "last",
      "path": [
        "vex",
        "last"
      ],
      "description": "This function makes a read of the value of the focus in the last round of the `fix` with the name `name` (FIX.LAST).",
      "params": [
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          }
        },
        "required": [
          "name"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "tag": {
            "const": "last"
          },
          "name": {
            "type": "string"
          }
        },
        "required": [
          "tag",
          "name"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "let_",
      "path": [
        "vex",
        "let_"
      ],
      "description": "This function binds names to expressions for the body.",
      "params": [
        "bind",
        "body"
      ],
      "input": {
        "type": "object",
        "properties": {
          "bind": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/Expr"
            }
          },
          "body": {
            "$ref": "#/$defs/Expr"
          }
        },
        "required": [
          "bind",
          "body"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "tag": {
            "const": "let"
          },
          "bind": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/Expr"
            }
          },
          "body": {
            "$ref": "#/$defs/Expr"
          }
        },
        "required": [
          "tag",
          "bind",
          "body"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "liftsAt",
      "path": [
        "vex",
        "liftsAt"
      ],
      "description": "This function tells if the `liftScalar` setting lifts the argument at `index`.",
      "params": [
        "lift",
        "index"
      ],
      "input": {
        "type": "object",
        "properties": {
          "lift": {
            "anyOf": [
              {
                "type": "boolean"
              },
              {
                "type": "array",
                "items": {
                  "type": "boolean"
                }
              }
            ]
          },
          "index": {
            "type": "number"
          }
        },
        "required": [
          "lift",
          "index"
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
      "name": "limitAxis",
      "path": [
        "vex",
        "limitAxis"
      ],
      "description": "This function gives the axis of the data limit of an iteration, or `undefined` for a limit that is a number.",
      "params": [
        "e"
      ],
      "input": {
        "type": "object",
        "properties": {
          "e": {
            "type": "object",
            "properties": {
              "tag": {
                "const": "iterate"
              },
              "limit": {
                "anyOf": [
                  {
                    "type": "number"
                  },
                  {
                    "$ref": "#/$defs/DataLimit"
                  }
                ]
              },
              "init": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "$ref": "#/$defs/Expr"
                }
              },
              "step": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "$ref": "#/$defs/Expr"
                }
              },
              "until": {
                "$ref": "#/$defs/Expr"
              },
              "result": {
                "$ref": "#/$defs/Expr"
              }
            },
            "required": [
              "tag",
              "limit",
              "init",
              "step",
              "result"
            ]
          }
        },
        "required": [
          "e"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Axis"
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
      "name": "listItemKind",
      "path": [
        "vex",
        "listItemKind"
      ],
      "description": "This function gives the kind of the items of a result of the kind `list:Kind`, or `undefined` for another kind.",
      "params": [
        "r"
      ],
      "input": {
        "type": "object",
        "properties": {
          "r": {
            "anyOf": [
              {
                "const": "any"
              },
              {
                "const": "boolean"
              },
              {
                "const": "domain"
              },
              {
                "const": "list:boolean"
              },
              {
                "const": "list:number"
              },
              {
                "const": "list:string"
              },
              {
                "const": "number"
              },
              {
                "const": "string"
              },
              {
                "type": "string"
              }
            ]
          }
        },
        "required": [
          "r"
        ],
        "additionalProperties": false
      },
      "output": {
        "enum": [
          "boolean",
          "number",
          "string",
          null
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "listOf",
      "path": [
        "vex",
        "listOf"
      ],
      "description": "This function gives the expression of the axis `list` inside an axis, through `where` and `reverse`, if it has one.",
      "params": [
        "a"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/Axis"
          }
        },
        "required": [
          "a"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Expr"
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
      "name": "lit",
      "path": [
        "vex",
        "lit"
      ],
      "description": "This function makes a literal.",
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
        "type": "object",
        "properties": {
          "tag": {
            "const": "lit"
          },
          "value": {}
        },
        "required": [
          "tag"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "mapResult",
      "path": [
        "vex",
        "mapResult"
      ],
      "description": "This function applies `f` to the value of a `Result`. An error stays the same.",
      "params": [
        "r",
        "f"
      ],
      "input": {
        "type": "object",
        "properties": {
          "r": {
            "$ref": "#/$defs/Result_T"
          },
          "f": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (value: T) => U. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
              "output": {}
            }
          }
        },
        "required": [
          "r",
          "f"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_T"
      },
      "generics": [
        "T",
        "U"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "monotoneError",
      "path": [
        "vex",
        "monotoneError"
      ],
      "description": "This function gives the reason that a program breaks a rule of `fix`, or `undefined` for a program that keeps them (FIX.LAST, FIX.MONOTONE).",
      "params": [
        "e",
        "opts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "e": {
            "$ref": "#/$defs/Expr"
          },
          "opts": {
            "type": "object",
            "properties": {
              "fns": {
                "type": "object",
                "properties": {},
                "additionalProperties": {}
              }
            },
            "additionalProperties": false,
            "description": "The procedure does not take opts.domains: it is not JSON."
          }
        },
        "required": [
          "e",
          "opts"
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
      "omitted": [
        "opts.domains"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "moveExpr",
      "path": [
        "vex",
        "moveExpr"
      ],
      "description": "This function gives the expression of a move with a computed key or position, or `undefined`.",
      "params": [
        "m"
      ],
      "input": {
        "type": "object",
        "properties": {
          "m": {
            "$ref": "#/$defs/Move"
          }
        },
        "required": [
          "m"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Expr"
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
      "name": "nestingError",
      "path": [
        "vex",
        "nestingError"
      ],
      "description": "This function gives the reason of the refusal of an expression that is nested too deep (EVAL.NESTING), or undefined.",
      "params": [
        "e"
      ],
      "input": {
        "type": "object",
        "properties": {
          "e": {
            "$ref": "#/$defs/Expr"
          }
        },
        "required": [
          "e"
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
      "name": "nestingOf",
      "path": [
        "vex",
        "nestingOf"
      ],
      "description": "This function gives the number of nodes on the longest path from the root of `e`. It uses a stack, not recursion.",
      "params": [
        "e"
      ],
      "input": {
        "type": "object",
        "properties": {
          "e": {
            "$ref": "#/$defs/Expr"
          }
        },
        "required": [
          "e"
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
      "name": "noKeyError",
      "path": [
        "vex",
        "noKeyError"
      ],
      "description": "This function gives the error of an origin that is not a key of the space (EVAL.ORIGIN).",
      "params": [
        "origin"
      ],
      "input": {
        "type": "object",
        "properties": {
          "origin": {
            "type": "string"
          }
        },
        "required": [
          "origin"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/VexError"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "none",
      "path": [
        "vex",
        "none"
      ],
      "description": "This function gives the shared empty `Optional`.",
      "params": [],
      "input": {
        "type": "object",
        "properties": {},
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Optional_T"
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
      "name": "offset",
      "path": [
        "vex",
        "offset"
      ],
      "description": "The relative move in an array (one number) or a grid (two numbers).",
      "params": [],
      "rest": "d",
      "input": {
        "type": "object",
        "properties": {
          "d": {
            "type": "array",
            "items": {
              "type": "number"
            }
          }
        },
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/FixedMove"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "ok",
      "path": [
        "vex",
        "ok"
      ],
      "description": "This function makes a successful `Result`.",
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
        "$ref": "#/$defs/Result_T"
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
      "name": "parse",
      "path": [
        "vex",
        "parse"
      ],
      "description": "This function reads an expression from JSON text. It checks the whole tree. The text can also be a document: then `fromDocument` reads it (DOC.ENTRY).",
      "params": [
        "text",
        "domains"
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
        "$ref": "#/$defs/Result_Expr"
      },
      "omitted": [
        "domains"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "previewValue",
      "path": [
        "vex",
        "previewValue"
      ],
      "description": "This function gives a short text for a value.",
      "params": [
        "u"
      ],
      "input": {
        "type": "object",
        "properties": {
          "u": {}
        },
        "required": [
          "u"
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
      "name": "programStep",
      "path": [
        "vex",
        "programStep"
      ],
      "description": "This function gives the lowest step that a program needs, with the reason (STEP.LOWEST). The reason names the first node in the order of `children` whose construct needs that step. The program must have a valid shape (EVAL.SHAPE).",
      "params": [
        "e"
      ],
      "input": {
        "type": "object",
        "properties": {
          "e": {
            "$ref": "#/$defs/Expr"
          }
        },
        "required": [
          "e"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ProgramStep"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readsOf",
      "path": [
        "vex",
        "readsOf"
      ],
      "description": "This function gives the columns that the formulas of the column `self` read with a cell reference: its formula and the formulas of its cells. It also gives the directions of their reads of the column itself. A read in the body or in a test of an axis also has the direction of that axis. It walks each expression with a stack, not with recursion.",
      "params": [
        "columns",
        "cells",
        "self"
      ],
      "input": {
        "type": "object",
        "properties": {
          "columns": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "$ref": "#/$defs/Expr"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map"
          },
          "cells": {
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
                    "type": "array",
                    "prefixItems": [
                      {
                        "type": "string"
                      },
                      {
                        "$ref": "#/$defs/Expr"
                      }
                    ],
                    "minItems": 2,
                    "maxItems": 2
                  },
                  "x-procedures-codec": "map"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map"
          },
          "self": {
            "type": "string"
          }
        },
        "required": [
          "columns",
          "cells",
          "self"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "columns": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "x-procedures-codec": "set"
          },
          "directions": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Direction"
            },
            "x-procedures-codec": "set"
          }
        },
        "required": [
          "columns",
          "directions"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "rec",
      "path": [
        "vex",
        "rec"
      ],
      "description": "This function makes a record from field expressions.",
      "params": [
        "fields"
      ],
      "input": {
        "type": "object",
        "properties": {
          "fields": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/Expr"
            }
          }
        },
        "required": [
          "fields"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "tag": {
            "const": "rec"
          },
          "fields": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/Expr"
            }
          }
        },
        "required": [
          "tag",
          "fields"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "ref",
      "path": [
        "vex",
        "ref"
      ],
      "description": "This function makes a reference to a field path. With `at`, the reference reads at that address.",
      "params": [
        "path",
        "at"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            ]
          },
          "at": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Move"
            }
          }
        },
        "required": [
          "path"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "tag": {
            "const": "ref"
          },
          "path": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "at": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Move"
            }
          }
        },
        "required": [
          "tag",
          "path"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "serialize",
      "path": [
        "vex",
        "serialize"
      ],
      "description": "This function gives the JSON text of an expression. A literal value that is a domain value needs a domain with `encode`. A literal value that is not JSON data and has no such domain gives the error `#VALUE!`.",
      "params": [
        "e",
        "domains"
      ],
      "input": {
        "type": "object",
        "properties": {
          "e": {
            "$ref": "#/$defs/Expr"
          }
        },
        "required": [
          "e"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_string"
      },
      "omitted": [
        "domains"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "shapeError",
      "path": [
        "vex",
        "shapeError"
      ],
      "description": "This function gives the reason that a value is not a valid expression, or `undefined` for a valid expression (EVAL.SHAPE). An expression from a newer version of Vex can have a tag that this version does not know. Unlike `isExpr`, it accepts a number that is not whole in a move or in a window, because it has a meaning at run time.",
      "params": [
        "u"
      ],
      "input": {
        "type": "object",
        "properties": {
          "u": {}
        },
        "required": [
          "u"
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
      "name": "sizeError",
      "path": [
        "vex",
        "sizeError"
      ],
      "description": "This function checks the sizes of the loops of an expression (LOOP.SIZE). It gives the reason of a refusal, or `undefined`. The expression must pass `shapeError` and the limit of the nesting first. Each reading gives a sound bound, so one reading that accepts the expression makes it valid. A refusal tells the reason of the first reading (LOOP.SIZE.READINGS).",
      "params": [
        "e",
        "opts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "e": {
            "$ref": "#/$defs/Expr"
          },
          "opts": {
            "type": "object",
            "properties": {
              "fns": {
                "type": "object",
                "properties": {},
                "additionalProperties": {},
                "description": "The functions of the host. A function with the property `size` has that size rule, and another function has none."
              }
            },
            "additionalProperties": false,
            "description": "The procedure does not take opts.domains: it is not JSON."
          }
        },
        "required": [
          "e"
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
      "omitted": [
        "opts.domains"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sizeOf",
      "path": [
        "vex",
        "sizeOf"
      ],
      "description": "This function gives the number of nodes of an expression.",
      "params": [
        "e"
      ],
      "input": {
        "type": "object",
        "properties": {
          "e": {
            "$ref": "#/$defs/Expr"
          }
        },
        "required": [
          "e"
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
      "name": "some",
      "path": [
        "vex",
        "some"
      ],
      "description": "This function makes an `Optional` that holds `value`.",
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
        "$ref": "#/$defs/Optional_T"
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
      "name": "splitLimit",
      "path": [
        "vex",
        "splitLimit"
      ],
      "description": "This function gives the parts of an iteration with a data limit, for a walk that tells the axes apart. The parts are an `each` over the axis, and the iteration without its axis. An iteration with a number has `undefined`.",
      "params": [
        "e"
      ],
      "input": {
        "type": "object",
        "properties": {
          "e": {
            "type": "object",
            "properties": {
              "tag": {
                "const": "iterate"
              },
              "limit": {
                "anyOf": [
                  {
                    "type": "number"
                  },
                  {
                    "$ref": "#/$defs/DataLimit"
                  }
                ]
              },
              "init": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "$ref": "#/$defs/Expr"
                }
              },
              "step": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "$ref": "#/$defs/Expr"
                }
              },
              "until": {
                "$ref": "#/$defs/Expr"
              },
              "result": {
                "$ref": "#/$defs/Expr"
              }
            },
            "required": [
              "tag",
              "limit",
              "init",
              "step",
              "result"
            ]
          }
        },
        "required": [
          "e"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "array",
            "prefixItems": [
              {
                "type": "object",
                "properties": {
                  "tag": {
                    "const": "each"
                  },
                  "axis": {
                    "$ref": "#/$defs/Axis"
                  },
                  "body": {
                    "$ref": "#/$defs/Expr"
                  },
                  "at": {
                    "type": "array",
                    "items": {
                      "$ref": "#/$defs/Move"
                    }
                  },
                  "as": {
                    "anyOf": [
                      {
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
                      {
                        "type": "array",
                        "prefixItems": [
                          {
                            "type": "string"
                          }
                        ],
                        "minItems": 1,
                        "maxItems": 1
                      }
                    ]
                  }
                },
                "required": [
                  "tag",
                  "axis",
                  "body"
                ]
              },
              {
                "type": "object",
                "properties": {
                  "tag": {
                    "const": "iterate"
                  },
                  "limit": {
                    "anyOf": [
                      {
                        "type": "number"
                      },
                      {
                        "$ref": "#/$defs/DataLimit"
                      }
                    ]
                  },
                  "init": {
                    "type": "object",
                    "properties": {},
                    "additionalProperties": {
                      "$ref": "#/$defs/Expr"
                    }
                  },
                  "step": {
                    "type": "object",
                    "properties": {},
                    "additionalProperties": {
                      "$ref": "#/$defs/Expr"
                    }
                  },
                  "until": {
                    "$ref": "#/$defs/Expr"
                  },
                  "result": {
                    "$ref": "#/$defs/Expr"
                  }
                },
                "required": [
                  "tag",
                  "limit",
                  "init",
                  "step",
                  "result"
                ]
              }
            ],
            "minItems": 2,
            "maxItems": 2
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
      "name": "stepError",
      "path": [
        "vex",
        "stepError"
      ],
      "description": "This function gives the reason that a host refuses a program for its step, or `undefined` (STEP.MAX). A program of a step above the option `maxStep` is not valid, and the reason names the step that it needs. A value of `maxStep` that is not a step of Vex is not valid too. The program must have a valid shape (EVAL.SHAPE).",
      "params": [
        "e",
        "opts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "e": {
            "$ref": "#/$defs/Expr"
          },
          "opts": {
            "$ref": "#/$defs/StepOptions"
          }
        },
        "required": [
          "e"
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
      "name": "toDocument",
      "path": [
        "vex",
        "toDocument"
      ],
      "description": "This function gives the document of an expression (DOC.TERM). The root is always an envelope, so `compile` can tell a document from the tagged IR. A literal value has the JSON form of IR.JSON, so a domain value needs `encode` (DOC.LITERAL). An expression that is not valid, or a literal without a JSON form, gives the error `#VALUE!` (DOC.ERROR).",
      "params": [
        "e",
        "domains"
      ],
      "input": {
        "type": "object",
        "properties": {
          "e": {
            "$ref": "#/$defs/Expr"
          }
        },
        "required": [
          "e"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_Envelope"
      },
      "omitted": [
        "domains"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "toKernelError",
      "path": [
        "vex",
        "toKernelError"
      ],
      "description": "This function gives the error of the kernel for a Vex error. The Vex error is its cause, so no detail is lost.",
      "params": [
        "e"
      ],
      "input": {
        "type": "object",
        "properties": {
          "e": {
            "$ref": "#/$defs/VexError"
          }
        },
        "required": [
          "e"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/EvalError"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "toOptional",
      "path": [
        "vex",
        "toOptional"
      ],
      "description": "This function changes a `Result` into an `Optional`. The error is lost.",
      "params": [
        "r"
      ],
      "input": {
        "type": "object",
        "properties": {
          "r": {
            "$ref": "#/$defs/Result_T"
          }
        },
        "required": [
          "r"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Optional_T"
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
      "name": "toPath",
      "path": [
        "vex",
        "toPath"
      ],
      "description": "This function splits a dotted path, for example `\"pos.x\"`, into its segments.",
      "params": [
        "path"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            ]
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
      "name": "toVexError",
      "path": [
        "vex",
        "toVexError"
      ],
      "description": "This function gives the Vex error of an error of the kernel. A code that Vex does not have gives `#VALUE!`.",
      "params": [
        "e"
      ],
      "input": {
        "type": "object",
        "properties": {
          "e": {
            "$ref": "#/$defs/EvalError"
          }
        },
        "required": [
          "e"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/VexError"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "toVexResult",
      "path": [
        "vex",
        "toVexResult"
      ],
      "description": "This function gives the Vex result of a result of the kernel.",
      "params": [
        "r"
      ],
      "input": {
        "type": "object",
        "properties": {
          "r": {
            "$ref": "#/$defs/Result"
          }
        },
        "required": [
          "r"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_T"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "v",
      "path": [
        "vex",
        "v"
      ],
      "description": "This function makes a reference to a bound name.",
      "params": [
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          }
        },
        "required": [
          "name"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "tag": {
            "const": "var"
          },
          "name": {
            "type": "string"
          }
        },
        "required": [
          "tag",
          "name"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "vexError",
      "path": [
        "vex",
        "vexError"
      ],
      "description": "This function makes a `VexError`.",
      "params": [
        "kind",
        "message",
        "details"
      ],
      "input": {
        "type": "object",
        "properties": {
          "kind": {
            "$ref": "#/$defs/ErrorKind"
          },
          "message": {
            "type": "string"
          },
          "details": {
            "$ref": "#/$defs/ErrorDetails"
          }
        },
        "required": [
          "kind",
          "message"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/VexError"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "vexList",
      "path": [
        "vex",
        "vexList"
      ],
      "description": "This function makes a list.",
      "params": [
        "items"
      ],
      "input": {
        "type": "object",
        "properties": {
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ListItem_T"
            }
          }
        },
        "required": [
          "items"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/VexList_T"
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
      "name": "worstRow",
      "path": [
        "vex",
        "worstRow"
      ],
      "description": "This function gives the error that stands for the failed rows of a round, or `undefined` when `#ARGS` must collect them (FIX.ERROR). `#DEPTH!` wins. `#CYCLE!` comes next, so a cell on a cycle reports the cycle (SHEET.CYCLE).",
      "params": [
        "errors"
      ],
      "input": {
        "type": "object",
        "properties": {
          "errors": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "code": {
                  "type": "string"
                }
              },
              "required": [
                "code"
              ]
            }
          }
        },
        "required": [
          "errors"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "code": {
                "type": "string"
              }
            },
            "required": [
              "code"
            ]
          },
          {
            "type": "null"
          }
        ]
      },
      "generics": [
        "E"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "applyMove",
      "reason": "input-not-json",
      "detail": "s: an object with the method has"
    },
    {
      "name": "axisTargets",
      "reason": "input-not-json",
      "detail": "s: an object with the method has"
    },
    {
      "name": "compile",
      "reason": "output-not-json",
      "detail": "an object with the method run"
    },
    {
      "name": "defineDomain",
      "reason": "function-parameter",
      "detail": "spec.ops.fn: (self: D, ...args: never[]) => unknown"
    },
    {
      "name": "domainOf",
      "reason": "function-parameter",
      "detail": "domains.ops.fn: (self: any, ...args: never[]) => unknown"
    },
    {
      "name": "evaluate",
      "reason": "overlay",
      "detail": "The hand-written procedure vex.evaluate covers it: its space is data, and it names its domains."
    },
    {
      "name": "explain",
      "reason": "function-parameter",
      "detail": "opts.domains.ops.fn: (self: any, ...args: never[]) => unknown"
    },
    {
      "name": "findMethod",
      "reason": "output-not-json",
      "detail": "(...args: unknown[]) => unknown"
    },
    {
      "name": "kernelPlan",
      "reason": "output-not-json",
      "detail": "an object with the method run"
    },
    {
      "name": "listOps",
      "reason": "output-not-json",
      "detail": "list: a function"
    },
    {
      "name": "matchesKind",
      "reason": "overlay",
      "detail": "It takes a domain, and a domain holds its functions."
    },
    {
      "name": "resolveAddr",
      "reason": "input-not-json",
      "detail": "s: an object with the method has"
    },
    {
      "name": "resolveOp",
      "reason": "output-not-json",
      "detail": "domain.ops.fn: (self: any, ...args: never[]) => unknown"
    },
    {
      "name": "ruleOf",
      "reason": "function-parameter",
      "detail": "domains.ops.fn: (self: any, ...args: never[]) => unknown"
    },
    {
      "name": "safeIs",
      "reason": "overlay",
      "detail": "It takes a domain, and a domain holds its functions."
    },
    {
      "name": "traversal",
      "reason": "function-parameter",
      "detail": "env.domains.ops.fn: (self: any, ...args: never[]) => unknown"
    },
    {
      "name": "vex",
      "reason": "function-parameter",
      "detail": "domains.ops.fn: (self: any, ...args: never[]) => unknown"
    },
    {
      "name": "vexChecker",
      "reason": "output-not-json",
      "detail": "evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "vexDefinitions",
      "reason": "output-not-json",
      "detail": "evaluators: EvalFn"
    },
    {
      "name": "vexMachine",
      "reason": "output-not-json",
      "detail": "evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "vexSelf",
      "reason": "input-not-json",
      "detail": "space: an object with the method has"
    }
  ],
  "others": {
    "classes": [
      "SheetRun"
    ],
    "values": 20,
    "types": 127
  }
};
