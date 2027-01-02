// The manifest of @mark1russell7/render-dsl 0.7.2, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/render-dsl",
  "version": "0.7.2",
  "entry": ".",
  "namespace": [
    "render",
    "dsl"
  ],
  "$defs": {
    "CheckExprOptions": {
      "type": "object",
      "properties": {
        "names": {
          "anyOf": [
            {
              "const": "any"
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ],
          "description": "The names that the host binds at the root. `\"any\"` does not check the names. The default is no names."
        }
      }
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
    "EvalError": {
      "type": "object",
      "properties": {
        "code": {
          "type": "string",
          "description": "A text of the form `#${string}`."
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
    "EvalIssue": {
      "type": "object",
      "properties": {
        "code": {
          "enum": [
            "arg-none",
            "bad-expr",
            "bad-form",
            "op-threw",
            "path-miss",
            "unknown-op"
          ]
        },
        "op": {
          "type": "string"
        },
        "path": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "message": {
          "type": "string"
        }
      },
      "required": [
        "code"
      ]
    },
    "Issue": {
      "type": "object",
      "properties": {
        "code": {
          "type": "string",
          "description": "A text of the form `#${string}`."
        },
        "place": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          },
          "description": "The keys from the root document to the document with the problem."
        },
        "reason": {
          "type": "string"
        },
        "at": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          },
          "description": "The keys from the root JSON value to the value with the problem."
        },
        "expected": {
          "$ref": "#/$defs/ValueType",
          "description": "The type that the position needs, for a type issue (`#TYPE!`)."
        },
        "found": {
          "$ref": "#/$defs/ValueType",
          "description": "The type that the check found, for a type issue (`#TYPE!`)."
        }
      },
      "required": [
        "code",
        "place",
        "reason"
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
    "Optional_unknown": {
      "anyOf": [
        {
          "$ref": "#/$defs/None"
        },
        {
          "$ref": "#/$defs/Some_unknown"
        }
      ]
    },
    "ParseResult": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "message": {
              "type": "string"
            },
            "offset": {
              "type": "number"
            }
          },
          "required": [
            "ok",
            "message",
            "offset"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "expr": {
              "$ref": "#/$defs/Envelope"
            }
          },
          "required": [
            "ok",
            "expr"
          ]
        }
      ]
    },
    "Some_unknown": {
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
    "ValueType": {
      "anyOf": [
        {
          "type": "string"
        },
        {
          "type": "object",
          "properties": {
            "fn": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/ValueType"
              }
            },
            "to": {
              "$ref": "#/$defs/ValueType"
            }
          },
          "required": [
            "fn",
            "to"
          ]
        },
        {
          "type": "object",
          "properties": {
            "list": {
              "$ref": "#/$defs/ValueType"
            }
          },
          "required": [
            "list"
          ]
        },
        {
          "type": "object",
          "properties": {
            "one": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Json"
              }
            }
          },
          "required": [
            "one"
          ]
        },
        {
          "type": "object",
          "properties": {
            "record": {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "$ref": "#/$defs/ValueType"
              }
            },
            "optional": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "closed": {
              "type": "boolean"
            }
          },
          "required": [
            "record"
          ]
        },
        {
          "type": "object",
          "properties": {
            "union": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/ValueType"
              }
            }
          },
          "required": [
            "union"
          ]
        }
      ]
    }
  },
  "procedures": [
    {
      "name": "app",
      "path": [
        "render",
        "dsl",
        "app"
      ],
      "description": "This function makes an application, as the formula language writes it: `op(...args)`. Five names are forms with constructs. They evaluate only the arguments that they need, and an op with the same name has no effect:",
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
              "$ref": "#/$defs/Envelope"
            }
          }
        },
        "required": [
          "op"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Envelope"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkExpr",
      "path": [
        "render",
        "dsl",
        "checkExpr"
      ],
      "description": "This function checks an expression before an evaluation, with the static kit of the kernel. The root must be an envelope. Each issue has a code, the place of its document and a reason. An unknown op is not an issue: the registry of the evaluation decides.",
      "params": [
        "doc",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "doc": {},
          "options": {
            "$ref": "#/$defs/CheckExprOptions"
          }
        },
        "required": [
          "doc"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Issue"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "formatExpr",
      "path": [
        "render",
        "dsl",
        "formatExpr"
      ],
      "description": "This function gives the canonical one-line text of an expression. `parseExpr` reads the text back to an equal document. Three limits apply. A literal that JSON cannot write gives `undefined`, and a special value inside an array or an object gives its JSON form. A part that the text cannot write gives `…`, which is not valid text. Examples are a `let`, a `list`, a `call` construct and a part deeper than 1000 levels.",
      "params": [
        "e"
      ],
      "input": {
        "type": "object",
        "properties": {
          "e": {
            "$ref": "#/$defs/Envelope"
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
      "name": "isExpr",
      "path": [
        "render",
        "dsl",
        "isExpr"
      ],
      "description": "This function tells if a value is a valid expression: an envelope that `checkExpr` accepts. Use it at each boundary where data becomes an expression, for example an edit in the viewer. The result of each object is kept.",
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
      "name": "isExprPart",
      "path": [
        "render",
        "dsl",
        "isExprPart"
      ],
      "description": "This function tells if a value is a valid part of an expression: an envelope that `checkExpr` accepts with `names: \"any\"`. A part can read a parameter of a `fn` around it, for example in the body of the `fn`. The view of an expression uses it for each part. The result of each object is kept.",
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
      "name": "isLiteral",
      "path": [
        "render",
        "dsl",
        "isLiteral"
      ],
      "description": "This function tells if an expression is a literal: a `lit` envelope or an extension. A literal has no references, thus a caller can skip a walk of it.",
      "params": [
        "doc"
      ],
      "input": {
        "type": "object",
        "properties": {
          "doc": {
            "$ref": "#/$defs/Envelope"
          }
        },
        "required": [
          "doc"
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
      "name": "issuesOf",
      "path": [
        "render",
        "dsl",
        "issuesOf"
      ],
      "description": "This function gives the issues of an error of the kernel. The first issue is the cause, at the document where the error started. Each op application around that document adds an `arg-none` issue, from the inside out.",
      "params": [
        "expr",
        "error"
      ],
      "input": {
        "type": "object",
        "properties": {
          "expr": {},
          "error": {
            "$ref": "#/$defs/EvalError"
          }
        },
        "required": [
          "expr",
          "error"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/EvalIssue"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "lit",
      "path": [
        "render",
        "dsl",
        "lit"
      ],
      "description": "This function makes a literal. `undefined` and the numbers that JSON cannot write become extensions. Another value stays as it is in the `lit` envelope, also a value that JSON cannot write, for example a function.",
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
        "$ref": "#/$defs/Envelope"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "literalOf",
      "path": [
        "render",
        "dsl",
        "literalOf"
      ],
      "description": "This function gives the value of a literal document: a `lit` envelope or an extension. Another document gives `undefined`.",
      "params": [
        "doc"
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
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "value": {}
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
      "name": "objectResolver",
      "path": [
        "render",
        "dsl",
        "objectResolver"
      ],
      "description": "This function makes a resolver over a plain nested object. The resolver reads only own properties, thus a path, for example `[\"constructor\"]`, does not find a value of `Object.prototype`. The procedure calls the function that it gives with the inputs path, and gives the result.",
      "params": [
        "ctx"
      ],
      "secondCall": [
        "path"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ctx": {},
          "path": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "ctx",
          "path"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Optional_unknown"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "opOf",
      "path": [
        "render",
        "dsl",
        "opOf"
      ],
      "description": "This function gives the op name of an op application `[\"ops\", ...keys]`, or `undefined` for another document.",
      "params": [
        "doc"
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
      "name": "parseExpr",
      "path": [
        "render",
        "dsl",
        "parseExpr"
      ],
      "description": "This function reads the text of a formula and gives the expression. It does not throw. A failure gives a message and the 0-based character offset of the problem.",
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
        "$ref": "#/$defs/ParseResult"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "record",
      "path": [
        "render",
        "dsl",
        "record"
      ],
      "description": "This function makes a `record` construct: an object with one field for each entry. A field whose value fails is not in the object.",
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
              "$ref": "#/$defs/Envelope"
            }
          }
        },
        "required": [
          "fields"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Envelope"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "ref",
      "path": [
        "render",
        "dsl",
        "ref"
      ],
      "description": "This function makes a reference from the root `world`: the host finds the first segment, for example a node ID. A `fn` around the reference changes the root to `names` when its parameters have the first segment.",
      "params": [],
      "rest": "path",
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Envelope"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "chain",
      "reason": "output-not-json",
      "detail": "ref: (...path: readonly string[]) => Chain"
    },
    {
      "name": "evaluate",
      "reason": "function-parameter",
      "detail": "ops: (...args: readonly unknown[]) => unknown"
    },
    {
      "name": "evaluateIn",
      "reason": "function-parameter",
      "detail": "ops: (...args: readonly unknown[]) => unknown"
    },
    {
      "name": "machineOf",
      "reason": "function-parameter",
      "detail": "ops: (...args: readonly unknown[]) => unknown"
    },
    {
      "name": "partsOf",
      "reason": "output-not-json",
      "detail": "an object with the method fill"
    },
    {
      "name": "plannerOf",
      "reason": "function-parameter",
      "detail": "ops: (...args: readonly unknown[]) => unknown"
    },
    {
      "name": "resolverThing",
      "reason": "output-not-json",
      "detail": "an object with the method deref"
    }
  ],
  "others": {
    "classes": [],
    "values": 2,
    "types": 8
  }
};
