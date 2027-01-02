// The manifest of @mark1russell7/coeval 0.43.1, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/coeval",
  "version": "0.43.1",
  "entry": ".",
  "namespace": [
    "coeval"
  ],
  "$defs": {
    "After": {
      "enum": [
        "args",
        "list",
        "op",
        "record",
        "ref",
        "step"
      ]
    },
    "Alias": {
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
    },
    "Answer": {
      "type": "object",
      "properties": {
        "verb": {
          "type": "string"
        },
        "evaluator": {
          "type": "string",
          "description": "The evaluator that answers. A question that stops with an error has no evaluator."
        },
        "rung": {
          "enum": [
            "default",
            "kind",
            "own"
          ],
          "description": "The rung that answered."
        },
        "error": {
          "enum": [
            "no-answer",
            "unknown-kind"
          ],
          "description": "The reason when no rung answers."
        },
        "steps": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Step"
          }
        }
      },
      "required": [
        "verb",
        "steps"
      ]
    },
    "AskOptions": {
      "type": "object",
      "properties": {
        "declaredType": {
          "type": "string",
          "description": "The type that the position of a bare value declares. The type of an envelope wins."
        }
      }
    },
    "AtArgs": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "reason": {
              "type": "string"
            }
          },
          "required": [
            "ok",
            "reason"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "names": {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "$ref": "#/$defs/Json"
              }
            },
            "key": {
              "type": "string"
            }
          },
          "required": [
            "ok",
            "names",
            "key"
          ]
        }
      ]
    },
    "AtEquation": {
      "type": "object",
      "properties": {
        "params": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the parameters. The step gives an argument for each of them, and no other argument."
        },
        "equation": {
          "$ref": "#/$defs/Json"
        }
      },
      "required": [
        "params",
        "equation"
      ]
    },
    "AtRule": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "reason": {
              "type": "string"
            }
          },
          "required": [
            "ok",
            "reason"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "params": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "equation": {
              "$ref": "#/$defs/Json"
            }
          },
          "required": [
            "ok",
            "params",
            "equation"
          ]
        }
      ]
    },
    "AttributeDeclaration": {
      "type": "object",
      "properties": {
        "copy": {
          "type": "boolean"
        },
        "fold": {
          "type": "object",
          "properties": {
            "unit": {
              "$ref": "#/$defs/Json"
            },
            "combine": {
              "$ref": "#/$defs/Json"
            }
          },
          "required": [
            "unit",
            "combine"
          ]
        },
        "default": {
          "$ref": "#/$defs/Json"
        },
        "circular": {
          "$ref": "#/$defs/CircularDeclaration"
        },
        "collect": {
          "anyOf": [
            {
              "const": "names"
            },
            {
              "type": "object",
              "properties": {
                "unit": {
                  "$ref": "#/$defs/Json"
                },
                "combine": {
                  "$ref": "#/$defs/Json"
                }
              },
              "required": [
                "unit",
                "combine"
              ]
            }
          ]
        },
        "higher": {
          "$ref": "#/$defs/Json"
        }
      }
    },
    "AttributeRung": {
      "enum": [
        "copy",
        "default",
        "forward",
        "kind",
        "own",
        "parent"
      ]
    },
    "AttributeTrace": {
      "type": "object",
      "properties": {
        "attribute": {
          "type": "string"
        },
        "rungs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/AttributeRung"
          },
          "description": "The rungs that the demand visited, in their order. The last one answered, unless no rung answered."
        },
        "by": {
          "enum": [
            "copy",
            "default",
            "forward",
            "kind",
            "own",
            "parent"
          ],
          "description": "The rung that answered. It is `undefined` when no rung answered."
        }
      },
      "required": [
        "attribute",
        "rungs"
      ]
    },
    "Boundary": {
      "type": "object",
      "properties": {
        "place": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          },
          "description": "The keys from the root document to the document."
        },
        "type": {
          "$ref": "#/$defs/ValueType",
          "description": "The type that the value of the place must have."
        }
      },
      "required": [
        "place",
        "type"
      ]
    },
    "CallFrame": {
      "type": "object",
      "properties": {
        "f": {
          "const": "call"
        },
        "args": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Slot"
          }
        },
        "at": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          }
        },
        "site": {
          "$ref": "#/$defs/Site"
        }
      },
      "required": [
        "f",
        "args",
        "at",
        "site"
      ]
    },
    "Cap": {
      "anyOf": [
        {
          "type": "string"
        },
        {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          }
        }
      ]
    },
    "CapsRule": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "rule": {
              "const": "grant"
            },
            "from": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Key"
              }
            },
            "in": {
              "type": "array",
              "items": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/Key"
                }
              }
            }
          },
          "required": [
            "rule",
            "from"
          ]
        },
        {
          "type": "object",
          "properties": {
            "rule": {
              "const": "mask"
            },
            "in": {
              "type": "array",
              "items": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/Key"
                }
              }
            }
          },
          "required": [
            "rule"
          ]
        },
        {
          "type": "object",
          "properties": {
            "rule": {
              "const": "only"
            },
            "caps": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Cap"
              }
            },
            "in": {
              "type": "array",
              "items": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/Key"
                }
              }
            }
          },
          "required": [
            "rule",
            "caps"
          ]
        },
        {
          "type": "object",
          "properties": {
            "rule": {
              "const": "same"
            },
            "in": {
              "type": "array",
              "items": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/Key"
                }
              }
            }
          },
          "required": [
            "rule"
          ]
        }
      ]
    },
    "CircularDeclaration": {
      "type": "object",
      "properties": {
        "start": {
          "$ref": "#/$defs/Json"
        },
        "limit": {
          "type": "number"
        }
      },
      "required": [
        "start"
      ]
    },
    "CircularRule": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "reason": {
              "type": "string"
            }
          },
          "required": [
            "ok",
            "reason"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "start": {
              "$ref": "#/$defs/Json"
            },
            "limit": {
              "type": "number"
            }
          },
          "required": [
            "ok",
            "start",
            "limit"
          ]
        }
      ]
    },
    "Classification": {
      "type": "object",
      "properties": {
        "kind": {
          "type": "string",
          "description": "The kind of the one most specific shape."
        },
        "candidates": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the most specific shapes."
        },
        "error": {
          "enum": [
            "ambiguous",
            "no-match"
          ],
          "description": "`no-match`: no shape applies. `ambiguous`: two or more shapes match equally well."
        }
      },
      "required": [
        "candidates"
      ]
    },
    "CodecFinding": {
      "type": "object",
      "properties": {
        "obligation": {
          "$ref": "#/$defs/CodecLaw"
        },
        "reason": {
          "type": "string",
          "description": "One sentence that tells what the codec did."
        },
        "probe": {
          "$ref": "#/$defs/CodecProbe"
        }
      },
      "required": [
        "obligation",
        "reason",
        "probe"
      ]
    },
    "CodecLaw": {
      "enum": [
        "decode",
        "encode",
        "json",
        "roundtrip",
        "samples",
        "stable"
      ]
    },
    "CodecLawsOptions": {
      "type": "object",
      "properties": {
        "samples": {
          "type": "array",
          "items": {},
          "description": "More members of the domain. They come first. A value that is not a member of the domain gets no test."
        },
        "equal": {
          "type": "object",
          "description": "This function compares two values that the rules of `sameValue` do not know, as in `agree`. A member that is an object needs this rule, for example a date, because `sameValue` compares an object only with itself. One call of a pure procedure, as data, for the function (a: unknown, b: unknown) => boolean | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
              "a",
              "b"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {
              "type": "boolean"
            },
            "undefinedForNull": true
          }
        }
      }
    },
    "CodecProbe": {
      "type": "object",
      "properties": {
        "domain": {
          "type": "string",
          "description": "The name of the domain."
        },
        "value": {
          "description": "The member that shows the finding. The law `samples` has no member, thus the value is `undefined`."
        },
        "data": {
          "description": "The data that `encode` gave for the member. The laws `samples` and `encode` have no data."
        }
      },
      "required": [
        "domain"
      ]
    },
    "CollectRule": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "reason": {
              "type": "string"
            }
          },
          "required": [
            "ok",
            "reason"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "names": {
              "const": false
            },
            "unit": {
              "$ref": "#/$defs/Json"
            },
            "combine": {
              "$ref": "#/$defs/Json"
            }
          },
          "required": [
            "ok",
            "names",
            "unit",
            "combine"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "names": {
              "const": true
            }
          },
          "required": [
            "ok",
            "names"
          ]
        }
      ]
    },
    "CommuteRule": {
      "type": "object",
      "properties": {
        "with": {
          "$ref": "#/$defs/Cap"
        },
        "apart": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          }
        }
      },
      "required": [
        "with"
      ]
    },
    "Configuration": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "stack": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Frame"
              }
            },
            "applying": {
              "type": "number",
              "description": "The count of the active applications of functions (FORMULA.CALL-DEPTH)."
            },
            "marked": {
              "type": "boolean",
              "description": "`true` after a closure goes in a value. Only then does a value need a change for the host."
            },
            "work": {
              "type": "number",
              "description": "The work of the evaluation after the last call of `stepperNext` (WORK.LIMIT). A configuration without it has done no work."
            },
            "counts": {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "type": "number"
              },
              "description": "The number of earlier effects at each place, after the last call of `stepperNext` (RUN.ADDRESS)."
            },
            "effected": {
              "type": "number",
              "description": "The number of effects of the evaluation, after the last call of `stepperNext`."
            },
            "mode": {
              "const": "done"
            },
            "result": {
              "$ref": "#/$defs/Result"
            }
          },
          "required": [
            "stack",
            "applying",
            "marked",
            "mode",
            "result"
          ]
        },
        {
          "type": "object",
          "properties": {
            "stack": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Frame"
              }
            },
            "applying": {
              "type": "number",
              "description": "The count of the active applications of functions (FORMULA.CALL-DEPTH)."
            },
            "marked": {
              "type": "boolean",
              "description": "`true` after a closure goes in a value. Only then does a value need a change for the host."
            },
            "work": {
              "type": "number",
              "description": "The work of the evaluation after the last call of `stepperNext` (WORK.LIMIT). A configuration without it has done no work."
            },
            "counts": {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "type": "number"
              },
              "description": "The number of earlier effects at each place, after the last call of `stepperNext` (RUN.ADDRESS)."
            },
            "effected": {
              "type": "number",
              "description": "The number of effects of the evaluation, after the last call of `stepperNext`."
            },
            "mode": {
              "const": "evaluate"
            },
            "value": {},
            "declared": {
              "type": "string"
            },
            "depth": {
              "type": "number"
            },
            "address": {
              "type": "boolean"
            },
            "ctx": {
              "$ref": "#/$defs/Context"
            }
          },
          "required": [
            "stack",
            "applying",
            "marked",
            "mode",
            "depth",
            "address",
            "ctx"
          ]
        },
        {
          "type": "object",
          "properties": {
            "stack": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Frame"
              }
            },
            "applying": {
              "type": "number",
              "description": "The count of the active applications of functions (FORMULA.CALL-DEPTH)."
            },
            "marked": {
              "type": "boolean",
              "description": "`true` after a closure goes in a value. Only then does a value need a change for the host."
            },
            "work": {
              "type": "number",
              "description": "The work of the evaluation after the last call of `stepperNext` (WORK.LIMIT). A configuration without it has done no work."
            },
            "counts": {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "type": "number"
              },
              "description": "The number of earlier effects at each place, after the last call of `stepperNext` (RUN.ADDRESS)."
            },
            "effected": {
              "type": "number",
              "description": "The number of effects of the evaluation, after the last call of `stepperNext`."
            },
            "mode": {
              "const": "resume"
            },
            "result": {
              "$ref": "#/$defs/Result"
            }
          },
          "required": [
            "stack",
            "applying",
            "marked",
            "mode",
            "result"
          ]
        }
      ]
    },
    "Context": {
      "type": "object",
      "properties": {
        "self": {},
        "names": {
          "type": "object",
          "properties": {},
          "additionalProperties": {}
        },
        "world": {},
        "event": {},
        "caps": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Cap"
          }
        }
      },
      "required": [
        "names",
        "caps"
      ]
    },
    "DocChange": {
      "anyOf": [
        {
          "const": "skip"
        },
        {
          "type": "object",
          "properties": {
            "to": {},
            "into": {
              "type": "boolean"
            }
          }
        }
      ]
    },
    "DocFacts": {
      "type": "object",
      "properties": {
        "reads": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/StaticRead"
          },
          "description": "The free references, in the order of the document (FACTS.READS). A reference to a name that a kind binds is not here. The roots that a kind declares in `reads` are here too, each one at the place of its document."
        },
        "side": {
          "$ref": "#/$defs/Side",
          "description": "`\"run\"` when one kind of the document is on the run side for the verb of the facts (FACTS.SIDE, FACTS.VERB-SIDE)."
        },
        "effects": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Cap"
          },
          "description": "The kinds of the effects that the contracts declare for the verb of the facts, each one time (FACTS.EFFECTS, FACTS.VERB-EFFECTS). A kind is a text with dots, or the list of its keys when a key holds a dot (CAP.KEYS)."
        },
        "pure": {
          "type": "boolean",
          "description": "`true` when each kind of the document declares `pure`, and the document has no effect and is not volatile. Then its result depends only on what its reads give (FACTS.PURE)."
        },
        "volatile": {
          "type": "boolean",
          "description": "`true` when the result can change while each read gives the same thing, for example with a clock (FACTS.VOLATILE)."
        },
        "size": {
          "type": "number",
          "description": "The number of documents in the document: a hint of the cost of an evaluation."
        }
      },
      "required": [
        "reads",
        "side",
        "effects",
        "pure",
        "volatile",
        "size"
      ]
    },
    "DocVisit": {
      "type": "object",
      "properties": {
        "place": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          },
          "description": "The keys from the root document to this document, through the parts. It is the place of an error."
        },
        "at": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          },
          "description": "The keys from the root JSON value to this document. A change at this path changes this document."
        },
        "parent": {
          "$ref": "#/$defs/DocVisit",
          "description": "The visit of the document that holds this document as a part. The root has none."
        },
        "slot": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          },
          "description": "The keys from the value of the parent to this document: the path of the part. The root has none."
        },
        "doc": {
          "$ref": "#/$defs/Envelope",
          "description": "The document. A bare value has the type that its position declares."
        },
        "declared": {
          "type": "boolean",
          "description": "`true` when the type came from the position and not from an envelope."
        },
        "kind": {
          "$ref": "#/$defs/Kind",
          "description": "The kind of the document, when the world has it."
        },
        "typePath": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          },
          "description": "The keys of the kind after each alias."
        },
        "depth": {
          "type": "number",
          "description": "The number of documents around this document. The root has 0."
        },
        "names": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "x-procedures-codec": "set",
          "description": "The names that the kinds around this document bind for it. Below a kind with scope rules, the set is a view, and not an instance of `Set`. Its `has` is fast at the visit of the document (STATIC.LINEAR). Its size and its items cost a new set for each read."
        },
        "later": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "x-procedures-codec": "set",
          "description": "The names that a sequence around this document binds only for the parts after it. It is a view, as `names` is."
        },
        "address": {
          "const": true,
          "description": "`true` when the position of the document declares an address: a reference there is not a read of a value."
        },
        "caps": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Cap"
          },
          "description": "The capabilities of the document: the capabilities of the walk, narrowed by the capability rules of the kinds around it (`Kind.caps`). A walk without capabilities gives none here."
        },
        "handled": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Cap"
          },
          "description": "The kinds of effects that a handler around the document answers (CAP.GRANT, D146), narrowed by the capability rules of the kinds around it (D198). Such an effect does not reach the host. They are not in `caps`."
        }
      },
      "required": [
        "place",
        "at",
        "slot",
        "doc",
        "declared",
        "depth",
        "names",
        "later"
      ]
    },
    "Domain": {
      "type": "object",
      "properties": {
        "is": {
          "type": "object",
          "description": "This function tells if a value is a member of the domain. It must be pure. A test that throws gives `false`. One call of a pure procedure, as data, for the function (value: unknown) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
        },
        "under": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the parents: the base types that hold each member of the domain. A base type fits each parent."
        },
        "summary": {
          "type": "string",
          "description": "One sentence that tells what the domain holds."
        },
        "steps": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/ValueType"
          },
          "description": "The value type of each step into a member, by its key, for example the field `x` of a point (TYPE.STEPS). The check of a path reads the steps of the domain first, then the steps of each parent. The language keeps them true: a step with the key into a member reaches a member of the type. A key without a type gives `unknown`."
        },
        "codec": {
          "$ref": "#/$defs/DomainCodec",
          "description": "The codec of the members: it writes a member as JSON and reads it again (D40). A document holds a member as the standard extension `ext.domain`. A domain without a codec has no such document."
        },
        "values": {
          "type": "array",
          "items": {},
          "description": "The full list of the members of the domain, when the domain holds few values, for example `true` and `false` of `bool` (TYPE.FITS-FINITE). `fits` reads it: a base type with a list fits a type that holds each member of the list. The language keeps the list complete: each member of the domain is in the list. A value that fails a test of the domain does not count. The check reads a list of at most 64 values."
        },
        "samples": {
          "type": "array",
          "items": {},
          "description": "Some members of the domain for the tests of `conforms`, for example `0` and `-1` of `number` (D99). The checks `truth` and `cover` add the samples of each domain to the palette. A sample that fails a test of a type does not count. The list is not a full list of the members, thus `fits` does not read it."
        },
        "covers": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "description": "The covers of the domain (TYPE.FITS-COVER, D85). A cover is a list of domains under this domain, and its domains together hold each member of this domain. An example is a domain of negative numbers and a domain of the other numbers as a cover of `number`. `fits` reads it: a base type fits a union when each domain of a cover fits it."
        },
        "id": {
          "type": "string",
          "description": "The content id of the definition, for example a hash of its generated source (TYPE.CONTENT-ID, D346). Two copies of one module give two function objects with one id, thus their domains merge. The kernel compares the text and does not read its format. The language gives a new id for each change of the test, the codec, the summary, the values or the samples. An empty text is no id. `domainModule` writes a module that has the id, and `domainContentId` gives the id alone (D401)."
        }
      },
      "required": [
        "is"
      ]
    },
    "DomainCodec": {
      "type": "object",
      "properties": {
        "encode": {
          "type": "object",
          "description": "This function writes a member of the domain as JSON. One call of a pure procedure, as data, for the function (value: unknown) => Json. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
              "$ref": "#/$defs/Json"
            }
          }
        },
        "decode": {
          "type": "object",
          "description": "This function reads the JSON of a member again. It throws for JSON that does not write a member. One call of a pure procedure, as data, for the function (data: Json) => unknown. It reads each parameter as {\"$ref\": \"<name>\"}: data.",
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
              {
                "$ref": "#/$defs/Json"
              }
            ],
            "output": {}
          }
        }
      },
      "required": [
        "encode",
        "decode"
      ]
    },
    "DomainDefinition": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name of the domain in the table `domains` of a machine."
        },
        "summary": {
          "type": "string",
          "description": "One sentence that tells what the domain holds, as in `Domain`."
        },
        "is": {
          "type": "string",
          "description": "The source of the test `is` of the domain."
        },
        "codec": {
          "type": "object",
          "properties": {
            "encode": {
              "type": "string"
            },
            "decode": {
              "type": "string"
            }
          },
          "required": [
            "encode",
            "decode"
          ],
          "description": "The sources of the codec of the domain."
        },
        "under": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the parents, as in `Domain`."
        },
        "steps": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/ValueType"
          },
          "description": "The types of the steps, as in `Domain`."
        },
        "covers": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "description": "The covers, as in `Domain`."
        },
        "values": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Json"
          },
          "description": "The full list of the members as JSON. With a codec, each item is the JSON that `encode` gives."
        },
        "samples": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Json"
          },
          "description": "Some members as JSON. With a codec, each item is the JSON that `encode` gives."
        }
      },
      "required": [
        "name",
        "is"
      ]
    },
    "Domains": {
      "type": "object",
      "properties": {},
      "additionalProperties": {
        "$ref": "#/$defs/Domain"
      }
    },
    "Effect": {
      "type": "object",
      "properties": {
        "index": {
          "type": "number",
          "description": "The number of effects before this effect. Under `all`, this number follows the order of the host."
        },
        "kind": {
          "type": "string",
          "description": "The kind of the effect, as a text with dots."
        },
        "path": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          },
          "description": "The keys of the kind of the effect."
        },
        "payload": {},
        "node": {
          "type": "number",
          "description": "The ID of the trace node that caused the effect, or -1 without a trace."
        },
        "at": {
          "type": "number",
          "description": "The number of events before the effect. The effect comes before the end of its node."
        },
        "place": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          },
          "description": "The keys from the root document to the document that caused the effect."
        },
        "context": {
          "$ref": "#/$defs/Context",
          "description": "The context of the document that caused the effect: its names, its node and its capabilities."
        },
        "address": {
          "type": "string",
          "description": "The stable address of the effect (RUN.ADDRESS). The order of the host does not change it. The address has the keys of the place, a `#` and the count of the earlier effects at that place in its scope. An example is `1/bind/x#0`. Each item of `all` is a scope, and its prefix comes first: `all0.1/` is the item 1 of the first `all` of the scope. The kernel gives each effect its address."
        },
        "outcome": {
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
          ],
          "description": "The outcome of the effect: the result that it gave its document (RUN.OUTCOME). The kernel sets it when the answer comes. It stays `undefined` when the run stops first, for example at an abort."
        }
      },
      "required": [
        "index",
        "kind",
        "path",
        "node",
        "at",
        "place",
        "context"
      ]
    },
    "EffectUse": {
      "type": "object",
      "properties": {
        "kind": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          },
          "description": "The keys of the kind of the effect."
        },
        "value": {
          "$ref": "#/$defs/Json",
          "description": "The value of the document of the effect, when the type of the document is the kind of the effect."
        }
      },
      "required": [
        "kind"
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
    "Failed": {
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
    "Frame": {
      "anyOf": [
        {
          "$ref": "#/$defs/CallFrame"
        },
        {
          "$ref": "#/$defs/IfFrame"
        },
        {
          "$ref": "#/$defs/LetFrame"
        },
        {
          "$ref": "#/$defs/LogicFrame"
        },
        {
          "$ref": "#/$defs/ValuesFrame"
        },
        {
          "type": "object",
          "properties": {
            "f": {
              "const": "base"
            },
            "place": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Key"
              }
            }
          },
          "required": [
            "f",
            "place"
          ]
        },
        {
          "type": "object",
          "properties": {
            "f": {
              "const": "return"
            },
            "place": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Key"
              }
            }
          },
          "required": [
            "f",
            "place"
          ]
        },
        {
          "type": "object",
          "properties": {
            "f": {
              "const": "tail"
            },
            "at": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Key"
              }
            }
          },
          "required": [
            "f",
            "at"
          ]
        }
      ]
    },
    "GenerateAlphabet": {
      "type": "object",
      "properties": {
        "names": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names that a scope rule binds, and the headers of parts."
        },
        "fields": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The keys of maps and of JSON records."
        },
        "texts": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The texts of labels and of JSON values."
        },
        "numbers": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The numbers of JSON values."
        }
      }
    },
    "GraphCycle_Id": {
      "type": "object",
      "properties": {
        "nodes": {
          "type": "array",
          "items": {},
          "description": "The nodes of the cycle, in the order of the graph."
        },
        "certain": {
          "type": "boolean",
          "description": "`true` when the eager edges with a target close the cycle. `false` when the cycle needs a lazy edge or an edge without a target. The value of each node still comes from the demand (D31)."
        }
      },
      "required": [
        "nodes",
        "certain"
      ]
    },
    "GraphEdge_Id": {
      "type": "object",
      "properties": {
        "to": {
          "description": "The node that the read reaches. It is `undefined` when the read can reach each node (GRAPH.UNKNOWN)."
        },
        "lazy": {
          "type": "boolean",
          "description": "`true` when only a lazy part reaches the read. An evaluation can then give a value without it (FACTS.LAZY)."
        }
      },
      "required": [
        "lazy"
      ]
    },
    "GraphNode_Id": {
      "type": "object",
      "properties": {
        "edges": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/GraphEdge_Id"
          },
          "description": "The edges to the nodes that the node reads."
        },
        "side": {
          "enum": [
            "derive",
            "run"
          ],
          "description": "The side of the node. A node on the run side is a sink: no edge reaches it (SCHED.SIDE). The default is `derive`."
        }
      },
      "required": [
        "edges"
      ]
    },
    "GraphOptions": {
      "type": "object",
      "properties": {
        "eager": {
          "type": "boolean",
          "description": "`true`: the analysis keeps only the eager edges with a target node. Such a read occurs in each evaluation in which each document around it gives a value (FACTS.LAZY). The default keeps each edge."
        }
      }
    },
    "Header": {
      "type": "object",
      "properties": {
        "type": {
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
        "own": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          }
        }
      }
    },
    "Hop": {
      "type": "object",
      "properties": {
        "step": {
          "$ref": "#/$defs/Json"
        },
        "thing": {},
        "by": {
          "$ref": "#/$defs/HopBy"
        }
      },
      "required": [
        "step",
        "by"
      ]
    },
    "HopBy": {
      "enum": [
        "collapse",
        "default",
        "kind",
        "own",
        "root",
        "step"
      ]
    },
    "IfFrame": {
      "type": "object",
      "properties": {
        "f": {
          "const": "if"
        },
        "yes": {
          "$ref": "#/$defs/Slot"
        },
        "no": {
          "$ref": "#/$defs/Slot"
        },
        "at": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          }
        },
        "site": {
          "$ref": "#/$defs/Site"
        }
      },
      "required": [
        "f",
        "yes",
        "at",
        "site"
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
    "JsonRecord": {
      "type": "object",
      "properties": {},
      "additionalProperties": {
        "$ref": "#/$defs/Json"
      }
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
    "Kind": {
      "type": "object",
      "properties": {
        "verbs": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The evaluator names, by verb. `eval` evaluates a document, `deref` answers a step on it, and `step` names the walker of a step document. A language adds its own verbs, for example `view` or `format`."
        },
        "parts": {
          "$ref": "#/$defs/Shape",
          "description": "Where the parts of the value are. The default is `none`."
        },
        "scope": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ScopeRule"
          },
          "description": "The names that the kind binds for its parts."
        },
        "caps": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/CapsRule"
          },
          "description": "The capabilities that the kind gives its parts, as rules. A part that no rule covers gets the capabilities of the document. A part that several rules cover gets only what each rule permits. The static kit reads the rules, and the kernel narrows the context of each part by them. Thus an evaluator does not narrow the capabilities itself."
        },
        "side": {
          "enum": [
            "derive",
            "run"
          ],
          "description": "The side of the verb `eval` of the kind. A kind of the run side causes effects. The default is `derive`."
        },
        "effects": {
          "anyOf": [
            {
              "const": "type"
            },
            {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Cap"
              }
            }
          ],
          "description": "The effects that the verb `eval` of a document of this kind can cause. It is a list of the kinds of the effects, each a text with dots or a list of keys (CAP.KEYS). The text `\"type\"` means that the kind of the effect is the type of the document itself, as for a call. For a procedure entry, the list holds the latent effects of the procedure, and `checkLatent` compares them with its body (CAP.LATENT)."
        },
        "verbEffects": {
          "$ref": "#/$defs/VerbEffects",
          "description": "The effects that the other verbs of a document of this kind can cause, by verb, in the form of `effects` (VERB.EFFECTS, D49). An entry `view: []` declares no effect for `view`. A verb without an entry has no declaration, thus `check` does not test its effects. The field `effects` declares `eval`, thus this field has no entry `eval`."
        },
        "input": {
          "$ref": "#/$defs/ValueType",
          "description": "The value type of the value of a document for the verb `eval` (TYPE.INPUT). The result of each part is in the place of the part. A check of types gives each part its need from this type, and it examines the full value. For a procedure entry, this is the type of the input of the procedure."
        },
        "commutes": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/CommuteRule"
          },
          "description": "The effects that commute with the effect of this kind (EFFECT.COMMUTE, D298). `stepsCommute` reads it, thus a schedule can change the order of two such steps. Without this field, each effect keeps its written order. The kernel does not test the declaration: a wrong one gives a wrong order."
        },
        "parallel": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LazyRule"
          },
          "description": "The parts that the code of a runner runs at the same time, with `all`, in the form of the lazy rules (EFFECT.CONFLICT, D298). `effectConflicts` reports the effects of such parts that do not commute."
        },
        "result": {
          "$ref": "#/$defs/ValueType",
          "description": "The value type of the result of the verb `eval`, when it is fixed (TYPE.SYNTH). A check of types gives it to each document of the kind, in the place of the type that the rule of the evaluator synthesizes."
        },
        "tree": {
          "$ref": "#/$defs/TreeContract",
          "description": "The equations and the declarations of the attributes of a node of the decorated tree (D42). Only the evaluator `tree.node` reads them, and `check` checks each equation one time (TREE.LADDER)."
        },
        "summary": {
          "type": "string",
          "description": "One sentence that tells what the kind is."
        },
        "pure": {
          "type": "boolean"
        },
        "volatile": {
          "type": "boolean"
        },
        "lazy": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LazyRule"
          }
        },
        "reads": {
          "type": "array",
          "items": {
            "enum": [
              "caps",
              "event",
              "names",
              "self",
              "world"
            ]
          }
        },
        "drives": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LazyRule"
          }
        }
      },
      "required": [
        "verbs"
      ]
    },
    "KindFacts": {
      "type": "object",
      "properties": {
        "pure": {
          "type": "boolean"
        },
        "volatile": {
          "type": "boolean"
        },
        "lazy": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LazyRule"
          }
        },
        "reads": {
          "type": "array",
          "items": {
            "enum": [
              "caps",
              "event",
              "names",
              "self",
              "world"
            ]
          }
        },
        "effects": {
          "anyOf": [
            {
              "const": "type"
            },
            {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Cap"
              }
            }
          ]
        },
        "drives": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/LazyRule"
          }
        }
      }
    },
    "LazyRule": {
      "type": "object",
      "properties": {
        "in": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Key"
            }
          }
        },
        "after": {
          "type": "number"
        }
      }
    },
    "LetFrame": {
      "type": "object",
      "properties": {
        "f": {
          "const": "let"
        },
        "slots": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Slot"
          }
        },
        "body": {
          "$ref": "#/$defs/Slot"
        },
        "next": {
          "type": "number"
        },
        "names": {
          "type": "object",
          "properties": {},
          "additionalProperties": {}
        },
        "at": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          }
        },
        "site": {
          "$ref": "#/$defs/Site"
        }
      },
      "required": [
        "f",
        "slots",
        "body",
        "next",
        "names",
        "at",
        "site"
      ]
    },
    "LogicFrame": {
      "type": "object",
      "properties": {
        "f": {
          "const": "logic"
        },
        "stop": {
          "type": "boolean"
        },
        "what": {
          "type": "string"
        },
        "slots": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Slot"
          }
        },
        "next": {
          "type": "number"
        },
        "at": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          }
        },
        "site": {
          "$ref": "#/$defs/Site"
        }
      },
      "required": [
        "f",
        "stop",
        "what",
        "slots",
        "next",
        "at",
        "site"
      ]
    },
    "Lookup": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "reason": {
              "enum": [
                "computed",
                "cycle",
                "not-a-kind",
                "too-long",
                "unknown"
              ]
            },
            "path": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Key"
              }
            }
          },
          "required": [
            "ok",
            "reason",
            "path"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "kind": {
              "$ref": "#/$defs/Kind"
            },
            "path": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Key"
              }
            },
            "aliases": {
              "type": "number"
            }
          },
          "required": [
            "ok",
            "kind",
            "path",
            "aliases"
          ]
        }
      ]
    },
    "NamesSource": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "fixed": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "fixed"
          ]
        },
        {
          "type": "object",
          "properties": {
            "headers": {
              "const": true
            }
          },
          "required": [
            "headers"
          ]
        },
        {
          "type": "object",
          "properties": {
            "keysAt": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Key"
              }
            }
          },
          "required": [
            "keysAt"
          ]
        },
        {
          "type": "object",
          "properties": {
            "listAt": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Key"
              }
            }
          },
          "required": [
            "listAt"
          ]
        },
        {
          "type": "object",
          "properties": {
            "textAt": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Key"
              }
            },
            "otherwise": {
              "type": "string"
            }
          },
          "required": [
            "textAt"
          ]
        }
      ]
    },
    "Namespace": {
      "type": "object",
      "properties": {
        "kinds": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/WorldEntry"
          }
        },
        "fallback": {
          "$ref": "#/$defs/Kind"
        }
      },
      "required": [
        "kinds"
      ]
    },
    "NodeEdge": {
      "type": "object",
      "properties": {
        "to": {
          "type": "string",
          "description": "The node that the read reaches: the first key after the root `world`. It is `undefined` when the read can reach each node, for example the path `[\"world\"]`, or a step document right after the root."
        },
        "field": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          },
          "description": "The keys after the node, up to the first step document: the field of the node that the read reaches (SCHED.GRAIN)."
        },
        "lazy": {
          "type": "boolean",
          "description": "`true` when only a lazy part reaches the read. An evaluation can then give a value without it (FACTS.LAZY)."
        },
        "read": {
          "$ref": "#/$defs/StaticRead",
          "description": "The static read of `factsOf`, with its path, its place and its mark `exact`. On an edge through data, it is the read of the document that reaches the data. For a reference inside a value, it is the read of that reference, with the place of the document that reaches the value."
        },
        "data": {
          "const": true,
          "description": "`true` when a reference in data gives the edge (SCHED.DATA-EDGES). Only a schedule with the option `dataEdges` has such an edge."
        }
      },
      "required": [
        "field",
        "lazy",
        "read"
      ]
    },
    "OrderProblem": {
      "type": "object",
      "properties": {
        "step": {
          "type": "string"
        },
        "reads": {
          "type": "string",
          "description": "The name that the step reads. For `duplicate-id`, it is the ID that an earlier step has also."
        },
        "problem": {
          "enum": [
            "duplicate-id",
            "read-before-defined",
            "unknown-name"
          ],
          "description": "`unknown-name`: no step has this name. `read-before-defined`: the step with this name comes later. `duplicate-id`: an earlier step has the same ID, and each read of the ID reaches the earlier step."
        }
      },
      "required": [
        "step",
        "reads",
        "problem"
      ]
    },
    "Outcome": {
      "enum": [
        "answers",
        "no-entry",
        "skipped",
        "unknown-kind"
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
            "issues": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/SyntaxIssue"
              }
            }
          },
          "required": [
            "ok",
            "issues"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "doc": {
              "$ref": "#/$defs/Json"
            }
          },
          "required": [
            "ok",
            "doc"
          ]
        }
      ]
    },
    "RefUse": {
      "type": "object",
      "properties": {
        "visit": {
          "$ref": "#/$defs/DocVisit",
          "description": "The visit of the reference document: its parent, its depth and the names that it sees."
        },
        "place": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          },
          "description": "The place of the reference document, through the parts."
        },
        "at": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          },
          "description": "The keys from the root JSON value to the reference document."
        },
        "path": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Json"
          },
          "description": "The path of the reference: its root and its steps."
        },
        "root": {
          "type": "string"
        },
        "free": {
          "type": "boolean",
          "description": "`false` when a kind around the reference binds its first name. A reference to another root is free."
        },
        "binding": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          },
          "description": "The place of the document that binds the first name (STATIC.BINDING). A free reference has none. For a sequence, it is the nearest earlier step that gives the name. For a name with a part of its own, for example a binding of `let`, it is that part. For each other name, for example `payload` in a clause of `handle`, it is the document of the kind with the scope rule."
        },
        "address": {
          "type": "boolean",
          "description": "`true` when the reference is an address: its position declares it. An address does not read a value."
        }
      },
      "required": [
        "visit",
        "place",
        "at",
        "path",
        "root",
        "free",
        "address"
      ]
    },
    "ReplayCausePartsJson": {
      "anyOf": [
        {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ReplayPartsJson"
          }
        },
        {
          "type": "object",
          "properties": {
            "record": {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "$ref": "#/$defs/ReplayPartsJson"
              }
            }
          },
          "required": [
            "record"
          ]
        },
        {
          "type": "object",
          "properties": {
            "share": {
              "type": "number"
            }
          },
          "required": [
            "share"
          ]
        }
      ]
    },
    "ReplayEntry": {
      "type": "object",
      "properties": {
        "address": {
          "type": "string",
          "description": "The address of the effect (RUN.ADDRESS), for example `1#0` or `all0.1/1#0`."
        },
        "kind": {
          "type": "string",
          "description": "The kind of the effect, as a text with dots."
        },
        "payload": {},
        "outcome": {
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
          ],
          "description": "The outcome of the effect (RUN.OUTCOME). It is absent when the recorded run stopped before the answer came."
        },
        "waited": {
          "type": "boolean",
          "description": "`true` when the host made the run wait for the outcome."
        }
      },
      "required": [
        "address",
        "kind",
        "waited"
      ]
    },
    "ReplayEntryJson": {
      "type": "object",
      "properties": {
        "address": {
          "type": "string"
        },
        "kind": {
          "type": "string"
        },
        "payload": {
          "$ref": "#/$defs/Json",
          "description": "The term document of the payload. The value `undefined` is `ext.undefined`."
        },
        "outcome": {
          "anyOf": [
            {
              "type": "object",
              "properties": {
                "ok": {
                  "const": false
                },
                "error": {
                  "$ref": "#/$defs/ReplayErrorJson"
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
                  "$ref": "#/$defs/Json"
                }
              },
              "required": [
                "ok",
                "value"
              ]
            }
          ],
          "description": "The JSON form of the outcome. It is absent when the recorded run stopped before the answer came."
        },
        "waited": {
          "type": "boolean"
        }
      },
      "required": [
        "address",
        "kind",
        "payload",
        "waited"
      ]
    },
    "ReplayErrorJson": {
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
        "cause": {
          "$ref": "#/$defs/Json",
          "description": "The term document of the cause, when `encodeValue` writes the cause."
        },
        "exception": {
          "$ref": "#/$defs/ReplayExceptionJson",
          "description": "The JSON form of a cause that is an exception, when no domain with a codec holds it."
        },
        "causeParts": {
          "$ref": "#/$defs/ReplayCausePartsJson",
          "description": "The JSON form of a cause without a term document that is a list or a plain record with an exception at some depth (RUN.REPLAY-CAUSE-PARTS, D87). It is a list of parts, the part `record` or the part `share`. The index 0 of `loop` is its first exception, and the index 0 of `share` is its first list or record. Since D101, a list or a record cause that holds a container at two places is also `causeParts` (RUN.REPLAY-SHARED-VALUES)."
        },
        "dropped": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the items of `causeParts` without a form, for example `cause.send`. This list is only a note."
        }
      },
      "required": [
        "code",
        "reason"
      ]
    },
    "ReplayExceptionJson": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "message": {
          "type": "string"
        },
        "fields": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Json"
          },
          "description": "The term documents of the own fields of the exception that `encodeValue` writes, for example `code` or `errno`. A list or a plain record that two places of the error share is in `parts` (RUN.REPLAY-SHARED-VALUES, D101)."
        },
        "parts": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/ReplayPartsJson"
          },
          "description": "The own enumerable fields without a term document that are an exception, a list or a plain record (RUN.REPLAY-FIELDS, D78, D82). An example is a list `errors` on an `Error`. A list is a list of parts, and a record is the part `record`. Each exception in them has the rule of a cause. A container without a form in it is a name in `dropped`. A container that an earlier place holds is the part `share` (D88)."
        },
        "dropped": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the own fields without a form, and `cause` for a cause without a form. An item of a container has the name of the container, a dot and its key or index, for example `errors.1` or `cause.send`. This list is only a note: `decodeLog` does not give these fields back."
        },
        "hidden": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/ReplayPartsJson"
          },
          "description": "The own fields of the standard classes that are not enumerable (RUN.REPLAY-HIDDEN, D77): `errors` of an `AggregateError`, `error` and `suppressed` of a `SuppressedError`. A list is a list of parts."
        },
        "cause": {
          "$ref": "#/$defs/Json",
          "description": "The term document of the cause, when `encodeValue` writes the cause."
        },
        "exception": {
          "$ref": "#/$defs/ReplayExceptionJson",
          "description": "The JSON form of a cause that is an exception, when no domain with a codec holds it."
        },
        "loop": {
          "type": "number",
          "description": "The index in the chain of an earlier exception that is the cause. Thus a cycle of causes stays exact."
        },
        "causeParts": {
          "$ref": "#/$defs/ReplayCausePartsJson",
          "description": "The JSON form of a cause without a term document that is a list or a plain record with an exception at some depth (RUN.REPLAY-CAUSE-PARTS, D87). Each exception in it has the rule of a cause, also a `loop`. Since D100, a list or a record without an exception is also `causeParts` when an item has a form (RUN.REPLAY-CAUSE-ITEMS)."
        }
      },
      "required": [
        "name",
        "message"
      ]
    },
    "ReplayLog": {
      "type": "object",
      "properties": {
        "effects": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ReplayEntry"
          }
        },
        "settles": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ReplaySettle"
          }
        }
      },
      "required": [
        "effects",
        "settles"
      ]
    },
    "ReplayLogJson": {
      "type": "object",
      "properties": {
        "version": {
          "const": 1,
          "description": "The version of the form. Only the version 1 exists."
        },
        "effects": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ReplayEntryJson"
          }
        },
        "settles": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ReplaySettle"
          }
        }
      },
      "required": [
        "version",
        "effects",
        "settles"
      ]
    },
    "ReplayOptions": {
      "type": "object",
      "properties": {
        "wait": {
          "type": "boolean",
          "description": "`false`: each answer comes at once, also for an effect that waited in the recorded run. An evaluation needs this value, because it does not wait. The default is `true`: an effect waits when it waited in the recorded run."
        },
        "equal": {
          "type": "object",
          "description": "The rule of the host for two payloads that are not the same by `Object.is`: one of the run and one of the log. It works as the rule of `sameResult`. Its `undefined` gives the rules of `docEquals`. A log from `decodeLog` holds new copies of the members of a domain, for example of a time. The rule tells that two such copies are the same. One call of a pure procedure, as data, for the function (a: unknown, b: unknown) => boolean | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
              "a",
              "b"
            ],
            "inputs": [
              {},
              {}
            ],
            "output": {
              "type": "boolean"
            },
            "undefinedForNull": true
          }
        }
      }
    },
    "ReplayPartsJson": {
      "anyOf": [
        {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ReplayPartsJson"
          }
        },
        {
          "type": "object",
          "properties": {
            "dropped": {
              "const": true
            }
          },
          "required": [
            "dropped"
          ]
        },
        {
          "type": "object",
          "properties": {
            "exception": {
              "$ref": "#/$defs/ReplayExceptionJson"
            }
          },
          "required": [
            "exception"
          ]
        },
        {
          "type": "object",
          "properties": {
            "loop": {
              "type": "number"
            }
          },
          "required": [
            "loop"
          ]
        },
        {
          "type": "object",
          "properties": {
            "record": {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "$ref": "#/$defs/ReplayPartsJson"
              }
            }
          },
          "required": [
            "record"
          ]
        },
        {
          "type": "object",
          "properties": {
            "share": {
              "type": "number"
            }
          },
          "required": [
            "share"
          ]
        },
        {
          "type": "object",
          "properties": {
            "value": {
              "$ref": "#/$defs/Json"
            }
          },
          "required": [
            "value"
          ]
        }
      ]
    },
    "ReplaySettle": {
      "type": "object",
      "properties": {
        "all": {
          "type": "string",
          "description": "The address of the `all`, for example `all0` or `all0.1/all0`."
        },
        "item": {
          "type": "number",
          "description": "The index of the item."
        }
      },
      "required": [
        "all",
        "item"
      ]
    },
    "Resolution": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "code": {
              "type": "string"
            },
            "reason": {
              "type": "string"
            },
            "hops": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Hop"
              }
            }
          },
          "required": [
            "ok",
            "code",
            "reason",
            "hops"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "thing": {},
            "hops": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Hop"
              }
            }
          },
          "required": [
            "ok",
            "hops"
          ]
        }
      ]
    },
    "ResolveOptions": {
      "type": "object",
      "properties": {
        "hops": {
          "type": "boolean",
          "description": "`false`: do not record the hops. The default is `true`."
        }
      }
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
    "Result_ReplayLog": {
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
            "value": {
              "$ref": "#/$defs/ReplayLog"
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
    "SampleOptions": {
      "type": "object",
      "properties": {
        "closed": {
          "type": "boolean",
          "description": "`true`: the samples show each field, thus each record type is closed. The default is `false`."
        }
      }
    },
    "ScopeRule": {
      "type": "object",
      "properties": {
        "names": {
          "$ref": "#/$defs/NamesSource"
        },
        "in": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Key"
            }
          },
          "description": "The parts that see the names, as patterns of their paths in the value. The key `\"*\"` matches each key."
        },
        "sequential": {
          "type": "boolean",
          "description": "`true`: a part sees only the names of the parts before it, as in a sequence."
        }
      },
      "required": [
        "names",
        "in"
      ]
    },
    "Shape": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "shape": {
              "const": "deep"
            },
            "of": {
              "type": "string"
            },
            "expect": {
              "$ref": "#/$defs/ValueType"
            }
          },
          "required": [
            "shape"
          ]
        },
        {
          "type": "object",
          "properties": {
            "shape": {
              "const": "list"
            },
            "of": {
              "type": "string"
            },
            "item": {
              "$ref": "#/$defs/Shape"
            },
            "distinct": {
              "type": "boolean"
            },
            "expect": {
              "$ref": "#/$defs/ValueType"
            }
          },
          "required": [
            "shape"
          ]
        },
        {
          "type": "object",
          "properties": {
            "shape": {
              "const": "map"
            },
            "of": {
              "type": "string"
            },
            "item": {
              "$ref": "#/$defs/Shape"
            },
            "expect": {
              "$ref": "#/$defs/ValueType"
            }
          },
          "required": [
            "shape"
          ]
        },
        {
          "type": "object",
          "properties": {
            "shape": {
              "const": "none"
            }
          },
          "required": [
            "shape"
          ]
        },
        {
          "type": "object",
          "properties": {
            "shape": {
              "const": "number"
            },
            "whole": {
              "type": "boolean"
            },
            "min": {
              "type": "number"
            },
            "max": {
              "type": "number"
            }
          },
          "required": [
            "shape"
          ]
        },
        {
          "type": "object",
          "properties": {
            "shape": {
              "const": "one"
            },
            "values": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Json"
              }
            }
          },
          "required": [
            "shape",
            "values"
          ]
        },
        {
          "type": "object",
          "properties": {
            "shape": {
              "const": "record"
            },
            "fields": {
              "anyOf": [
                {
                  "type": "object",
                  "properties": {},
                  "additionalProperties": {
                    "$ref": "#/$defs/Shape"
                  }
                },
                {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                }
              ]
            },
            "of": {
              "type": "string"
            },
            "required": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "rest": {
              "$ref": "#/$defs/Shape"
            },
            "closed": {
              "type": "boolean"
            },
            "expect": {
              "$ref": "#/$defs/ValueType"
            }
          },
          "required": [
            "shape",
            "fields"
          ]
        },
        {
          "type": "object",
          "properties": {
            "shape": {
              "const": "term"
            },
            "of": {
              "type": "string"
            },
            "address": {
              "type": "boolean"
            },
            "kinds": {
              "type": "array",
              "items": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/Key"
                }
              }
            },
            "expect": {
              "$ref": "#/$defs/ValueType"
            }
          },
          "required": [
            "shape"
          ]
        },
        {
          "type": "object",
          "properties": {
            "shape": {
              "const": "text"
            }
          },
          "required": [
            "shape"
          ]
        }
      ]
    },
    "Shape_1": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "fields": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "kind": {
          "type": "string"
        }
      },
      "required": [
        "name",
        "fields",
        "kind"
      ]
    },
    "Side": {
      "enum": [
        "derive",
        "run"
      ]
    },
    "Signature": {
      "type": "object",
      "properties": {
        "vars": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the type variables, for example `[\"A\", \"B\"]` (TYPE.GENERIC). A text of this list in `params`, `rest` or `to` is the variable, not a base type. The operation keeps the signature for each type in the place of each variable. The check finds the types from the arguments. Thus it knows the parameter types of a function argument: `map` has the parameters `{ list: \"A\" }` and `{ fn: [\"A\"], to: \"B\" }`, and the result `{ list: \"B\" }`."
        },
        "params": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ValueType"
          },
          "description": "The types of the parameters, in order."
        },
        "rest": {
          "$ref": "#/$defs/ValueType",
          "description": "The type of each argument after the parameters. Without it, the operation takes no more arguments."
        },
        "to": {
          "$ref": "#/$defs/ValueType",
          "description": "The type of the result."
        },
        "proves": {
          "$ref": "#/$defs/ValueType",
          "description": "The type that a true result proves of the first argument, and a false result refutes (STATIC.OCCURRENCE). The operation gives a true result for each member of the type, and for no other value."
        },
        "present": {
          "type": "boolean",
          "description": "`true` when a true result tells that the first argument has a value, and a false result that it has none."
        }
      },
      "required": [
        "params",
        "to"
      ]
    },
    "Site": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name of the evaluator. An exception of a rule of the profile names it."
        },
        "depth": {
          "type": "number"
        },
        "ctx": {
          "$ref": "#/$defs/Context"
        },
        "rules": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/CapsRule"
          }
        }
      },
      "required": [
        "name",
        "depth",
        "ctx"
      ]
    },
    "Slot": {
      "type": "object",
      "properties": {
        "path": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          }
        },
        "key": {
          "type": "string"
        },
        "item": {
          "$ref": "#/$defs/Json"
        },
        "of": {
          "type": "string"
        },
        "address": {
          "const": true
        }
      },
      "required": [
        "path",
        "key",
        "item"
      ]
    },
    "SpannedResult": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "issues": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/SyntaxIssue"
              }
            }
          },
          "required": [
            "ok",
            "issues"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "doc": {
              "$ref": "#/$defs/Json"
            },
            "spans": {
              "$ref": "#/$defs/SyntaxSpan"
            }
          },
          "required": [
            "ok",
            "doc",
            "spans"
          ]
        }
      ]
    },
    "StaticRead": {
      "type": "object",
      "properties": {
        "root": {
          "enum": [
            "caps",
            "event",
            "names",
            "self",
            "world"
          ],
          "description": "The root of the path."
        },
        "keys": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          },
          "description": "The keys after the root, up to the first step that is not a key."
        },
        "exact": {
          "type": "boolean",
          "description": "`true` when each step after the root is a key. Then the plan resolves this path and no other. A step document, for example `nearest`, makes it `false`: the plan resolves a path that starts with the keys."
        },
        "lazy": {
          "type": "boolean",
          "description": "`true` when only a lazy part reaches the reference. An evaluation can then give a value without this read (FACTS.LAZY)."
        },
        "address": {
          "type": "boolean",
          "description": "`true` when the position of the reference declares an address. The read gives what the path reaches, not its value."
        },
        "path": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Json"
          },
          "description": "The path of the reference: its root and its steps."
        },
        "place": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          },
          "description": "The keys from the root document to the reference document, through the parts. A read of an equation has the place of the first document of its tree kind (FACTS.EQUATIONS)."
        },
        "at": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          },
          "description": "The keys from the root JSON value to the reference document, or to the document of the kind for an equation."
        }
      },
      "required": [
        "root",
        "keys",
        "exact",
        "lazy",
        "address",
        "path",
        "place",
        "at"
      ]
    },
    "Step": {
      "type": "object",
      "properties": {
        "rung": {
          "enum": [
            "default",
            "kind",
            "own"
          ]
        },
        "outcome": {
          "$ref": "#/$defs/Outcome"
        },
        "evaluator": {
          "type": "string",
          "description": "The evaluator, when the outcome is `answers`."
        },
        "kind": {
          "type": "string",
          "description": "The text of the type, at the kind rung."
        },
        "source": {
          "enum": [
            "container",
            "document"
          ],
          "description": "The place of the type, at the kind rung."
        }
      },
      "required": [
        "rung",
        "outcome"
      ]
    },
    "StepLadder_S": {
      "type": "object",
      "properties": {
        "steps": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the steps, from the lowest to the highest."
        },
        "constructs": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The step that each construct needs. A construct without an entry needs the lowest step."
        }
      },
      "required": [
        "steps",
        "constructs"
      ]
    },
    "StepNeed_N_S": {
      "type": "object",
      "properties": {
        "step": {
          "type": "string"
        },
        "reason": {
          "$ref": "#/$defs/StepReason_N_S",
          "description": "The reason. It is `undefined` when no construct needs more than the lowest step."
        }
      },
      "required": [
        "step"
      ]
    },
    "StepReason_N_S": {
      "type": "object",
      "properties": {
        "construct": {
          "type": "string",
          "description": "The name of the construct."
        },
        "step": {
          "type": "string",
          "description": "The step that the construct needs."
        },
        "path": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          },
          "description": "The keys from the root to the node. The root has the empty path."
        },
        "node": {}
      },
      "required": [
        "construct",
        "step",
        "path"
      ]
    },
    "StepRefusal_N_S": {
      "type": "object",
      "properties": {
        "needed": {
          "type": "string",
          "description": "The step that the document needs."
        },
        "maxStep": {
          "type": "string",
          "description": "The highest step that the host accepts."
        },
        "reason": {
          "$ref": "#/$defs/StepReason_N_S",
          "description": "The reason of the step. A need that a host makes without `stepOf` can have no reason."
        },
        "message": {
          "type": "string",
          "description": "The text of the refusal. It names the needed step and the limit, and the construct and its path of the reason."
        }
      },
      "required": [
        "needed",
        "maxStep",
        "message"
      ]
    },
    "StepSpec": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "reads": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "effect": {
          "type": "boolean"
        },
        "effects": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/EffectUse"
          },
          "description": "Each effect that the step can cause, when all of them are known. `stepsCommute` reads the list."
        }
      },
      "required": [
        "id",
        "reads",
        "effect"
      ]
    },
    "StepWalk_N": {
      "type": "object",
      "properties": {
        "construct": {
          "type": "object",
          "description": "This function gives the name of the construct of a node, or `undefined` for a node without a construct. One call of a pure procedure, as data, for the function (node: N) => string | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: node.",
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
              "node"
            ],
            "inputs": [
              {}
            ],
            "output": {
              "type": "string"
            },
            "undefinedForNull": true
          }
        },
        "children": {
          "type": "object",
          "description": "This function gives the child nodes of a node in document order, each with the key of its path. One call of a pure procedure, as data, for the function (node: N) => Iterable<readonly [StepKey, N]>. It reads each parameter as {\"$ref\": \"<name>\"}: node.",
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
              "node"
            ],
            "inputs": [
              {}
            ],
            "output": {
              "type": "array",
              "items": {
                "type": "array",
                "prefixItems": [
                  {
                    "$ref": "#/$defs/Key"
                  },
                  {}
                ],
                "minItems": 2,
                "maxItems": 2
              },
              "x-procedures-codec": "iterable"
            }
          }
        }
      },
      "required": [
        "construct",
        "children"
      ]
    },
    "Stored": {
      "type": "object",
      "properties": {
        "envelope": {
          "$ref": "#/$defs/Envelope"
        },
        "header": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Json"
          },
          "description": "The keys of the store, with their values."
        }
      },
      "required": [
        "envelope",
        "header"
      ]
    },
    "SyntaxCalls": {
      "type": "object",
      "properties": {
        "ops": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ],
          "description": "The operations that a call `name(args)` can name. `true` permits each name. The default is `true`."
        },
        "forms": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SyntaxForm"
          },
          "description": "The call forms of constructs. A form wins over an operation with the same name."
        },
        "separator": {
          "type": "string",
          "description": "The text between two arguments. The default is `,`."
        },
        "caseless": {
          "type": "boolean",
          "description": "`true` reads the name of a call without case, for example `fromjson(x)` as `fromJSON(x)`. The document has the name of the form or of the list `ops`. The field needs a list in `ops`. The default is `false`."
        },
        "quoted": {
          "type": "boolean",
          "description": "`true` reads the name of a call as one name (D291). A name in backticks is then always an operation, thus `` `+`(1, 2, 3) `` applies `ops.+` to three terms, and `` `math.sum`(1) `` applies `ops.math.sum`. A name with dots and without backticks is an issue. A call form has a plain name. The default is `false`."
        }
      }
    },
    "SyntaxConstructs": {
      "type": "object",
      "properties": {
        "record": {
          "type": "string",
          "description": "The kind of the form `{a: 1, b: x}`. Its value is a record of documents."
        },
        "let": {
          "type": "string",
          "description": "The kind of the form `let {a: 1} in a + 1`. Its value has the fields `bind` and `body`."
        },
        "fn": {
          "type": "string",
          "description": "The kind of the form `(x, y) => x + y`. Its value has the fields `params` and `body`."
        },
        "call": {
          "type": "string",
          "description": "The kind of the form `(f)(1, 2)`: a call of a value. Its value has the fields `fn` and `args`."
        }
      }
    },
    "SyntaxEnvelopes": {
      "type": "object",
      "properties": {
        "number": {
          "type": "string",
          "description": "The kind of a finite number, for example `number`."
        },
        "text": {
          "type": "string",
          "description": "The kind of a text, for example `text`."
        },
        "bool": {
          "type": "string",
          "description": "The kind of a truth value, for example `bool`."
        }
      }
    },
    "SyntaxFinding": {
      "type": "object",
      "properties": {
        "code": {
          "$ref": "#/$defs/SyntaxFindingCode",
          "description": "The name of the fault."
        },
        "place": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          },
          "description": "The keys from the root of the profile to the entry, for example `[\"operators\", 3]`. A default list has keys too."
        },
        "reason": {
          "type": "string",
          "description": "The rule that the entry breaks, and the text that shows it."
        }
      },
      "required": [
        "code",
        "place",
        "reason"
      ]
    },
    "SyntaxFindingCode": {
      "enum": [
        "call",
        "construct",
        "form",
        "grouping",
        "invalid",
        "longest-match",
        "operator",
        "pattern",
        "root",
        "separator",
        "word"
      ]
    },
    "SyntaxFixity": {
      "enum": [
        "infix",
        "postfix",
        "prefix"
      ]
    },
    "SyntaxForm": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name in the text: a plain name, or plain names with dots between them, for example `math.product` (K161). A name with dots needs the field steps of `refs.fields`, and its first key is not a word operator."
        },
        "kind": {
          "type": "string",
          "description": "The type of the document, with dots between the keys."
        },
        "fields": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The fields of the value, in the order of the arguments. Without them, the value is the list of the arguments. A form `named` permits only these keys, and without them it permits each key."
        },
        "min": {
          "type": "number",
          "description": "The smallest number of arguments. The default is the number of the fields, or `0`. Only `list` and `fields` read it."
        },
        "args": {
          "enum": [
            "fields",
            "list",
            "literal",
            "named",
            "pairs"
          ],
          "description": "The way that the arguments make the value (D63). The default is `fields` with fields, or `list`."
        },
        "wrap": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ],
          "description": "The arguments that take a document (K159, D65): `true` for each argument, or the names of some fields. A literal in such an argument gets its data envelope of `literals.envelopes`. Without that field, `wrap` changes nothing. A form `literal` takes no `wrap`, and a form `list` takes only `true`."
        },
        "data": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The fields that take data with documents in it (L1c, D177), for example the clauses of `handle`. Such an argument is a list between brackets, a record between braces, or a document. A literal in it stays its data. A record of data has no key `type`. A name of `data` is a field of the form, and it is not in `wrap`."
        },
        "domain": {
          "type": "string",
          "description": "The name of a domain with a codec (K143, D141). A form `literal` of the kind `ext.domain` needs it. The text `date(\"2026-01-02\")` then gives the value `{ domain: \"date\", data: \"2026-01-02\" }`. The syntax does not read the data: the codec of the machine reads it at evaluation. Each other form takes no `domain`."
        }
      },
      "required": [
        "name",
        "kind"
      ]
    },
    "SyntaxHeader": {
      "type": "object",
      "properties": {
        "bind": {
          "type": "string",
          "description": "The symbol between a name and its document, for example `=` in `total = 2 + 3`. The text gives the document the header `name`. Without the symbol, a document with a name has no text. The symbol is a group of symbols, and no infix or postfix operator is the symbol or the start of it."
        }
      }
    },
    "SyntaxIssue": {
      "type": "object",
      "properties": {
        "offset": {
          "type": "number",
          "description": "The 0-based character offset of the problem."
        },
        "length": {
          "type": "number",
          "description": "The number of characters of the problem. `0` marks a place between two characters."
        },
        "message": {
          "type": "string",
          "description": "The message."
        }
      },
      "required": [
        "offset",
        "length",
        "message"
      ]
    },
    "SyntaxLiterals": {
      "type": "object",
      "properties": {
        "numbers": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "const": "loose"
            }
          ],
          "description": "`false` removes the decimal numbers. The default is `true`. With `\"loose\"`, a number can also start with its point or with a zero, for example `.5` and `007`, as in a spreadsheet (D382)."
        },
        "signed": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "const": "words"
            }
          ],
          "description": "`true` puts a minus sign right before a digit into the number, where a term starts. The default is `true`. With `\"words\"`, the sign can also stand before a space and before the word of a number, for example `-Infinity` (D291). Such a syntax has no prefix operator `-`."
        },
        "hex": {
          "type": "boolean",
          "description": "`true` adds the hexadecimal numbers, for example `0xff`. The default is `false`."
        },
        "strings": {
          "anyOf": [
            {
              "const": false
            },
            {
              "type": "object",
              "properties": {
                "quote": {
                  "enum": [
                    "\"",
                    "'"
                  ]
                },
                "escape": {
                  "enum": [
                    "backslash",
                    "double"
                  ]
                }
              }
            }
          ],
          "description": "The texts: the quote and the escape of a quote. `false` removes the texts. The default is `\"` with backslashes."
        },
        "words": {
          "type": "object",
          "properties": {},
          "additionalProperties": {},
          "description": "The words that are literals, with their values. The default is `true`, `false` and `null`."
        },
        "envelopes": {
          "$ref": "#/$defs/SyntaxEnvelopes",
          "description": "The kinds of the data envelopes of a text, a number and a truth value, with dots between the keys (K159, D65). A literal in a place that takes a document gets its envelope. Such a place is the whole text, the document after a header name, or an argument that its form names in `wrap`. Thus `list(1)` gives `list(number(1))`, and `print` writes the envelope as the bare literal there. Without this field, a literal stays bare in each place."
        },
        "data": {
          "type": "boolean",
          "description": "`true` adds the literals of data (D291): a list `[1, \"a\"]` and a record `{\"k\": [true]}`, as JSON writes them. Each key is a text, and each item is a literal that JSON writes or a literal of data. The field needs the texts, and the form `{a: 1}` of `constructs.record` takes the same text. The default is `false`."
        },
        "decimal": {
          "type": "string",
          "description": "The kind of a number as its exact text, with dots between the keys (D292). With `dec`, the text `0.10` gives the document `{ type: \"dec\", value: \"0.10\" }`. The code of the kind reads the text, for example as a rational number, thus no digit is lost. A bare number has no text in such a syntax. The field takes no `data` and no `envelopes.number`. Without this field, a number is a float."
        }
      }
    },
    "SyntaxOperator": {
      "type": "object",
      "properties": {
        "symbol": {
          "type": "string",
          "description": "The text of the operator, for example `+`, `<>` or `and`. A word operator is a plain name."
        },
        "fixity": {
          "$ref": "#/$defs/SyntaxFixity",
          "description": "The place of the operator."
        },
        "prec": {
          "type": "number",
          "description": "The precedence. A larger number binds more tightly."
        },
        "assoc": {
          "enum": [
            "flat",
            "left",
            "none",
            "right"
          ],
          "description": "The grouping of a chain of an infix operator. The default is `left`."
        },
        "kind": {
          "type": "string",
          "description": "The type of the document that the operator makes, with dots between the keys, for example `ops.add` or `and`."
        }
      },
      "required": [
        "symbol",
        "fixity",
        "prec",
        "kind"
      ]
    },
    "SyntaxSpan": {
      "type": "object",
      "properties": {
        "offset": {
          "type": "number",
          "description": "The 0-based character offset of the part."
        },
        "length": {
          "type": "number",
          "description": "The number of characters of the part, with the parentheses around it."
        },
        "parts": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/SyntaxSpan"
          },
          "description": "The place of each part of the value, by its key. A document without parts has no such field."
        }
      },
      "required": [
        "offset",
        "length"
      ]
    },
    "TraceNode": {
      "type": "object",
      "properties": {
        "id": {
          "type": "number"
        },
        "path": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The keys from the root document to this document, as texts."
        },
        "doc": {
          "$ref": "#/$defs/Envelope",
          "description": "The document. A bare value has the type that its position declares."
        },
        "declared": {
          "type": "boolean",
          "description": "`true` when the type came from the container and not from an envelope."
        },
        "answer": {
          "$ref": "#/$defs/Answer",
          "description": "The answer of the ladder to the verb of the plan, `eval` by default."
        },
        "side": {
          "$ref": "#/$defs/Side"
        },
        "names": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names that the document could read when its evaluation started."
        },
        "scope": {
          "type": "object",
          "properties": {},
          "additionalProperties": {},
          "description": "The names and their values when the evaluation started."
        },
        "caps": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Cap"
          },
          "description": "The capabilities that the document had when its evaluation started."
        },
        "self": {
          "type": "string",
          "description": "A short text for the root `self` when the evaluation started."
        },
        "enter": {
          "type": "number",
          "description": "The time of the start. Each start and each end takes one tick."
        },
        "exit": {
          "type": "number",
          "description": "The time of the end."
        },
        "result": {
          "$ref": "#/$defs/Result"
        },
        "children": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/TraceNode"
          }
        },
        "effects": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The indices of the effects that this document caused itself."
        }
      },
      "required": [
        "id",
        "path",
        "doc",
        "declared",
        "answer",
        "side",
        "names",
        "scope",
        "caps",
        "self",
        "enter",
        "exit",
        "result",
        "children",
        "effects"
      ]
    },
    "TreeContract": {
      "type": "object",
      "properties": {
        "equations": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Json"
          }
        },
        "down": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Json"
          }
        },
        "attributes": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/AttributeDeclaration"
          }
        },
        "contributes": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/Json"
          }
        },
        "at": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/AtEquation"
          }
        },
        "forwards": {
          "type": "string"
        }
      }
    },
    "TypeIssue": {
      "type": "object",
      "properties": {
        "at": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          }
        },
        "reason": {
          "type": "string"
        }
      },
      "required": [
        "at",
        "reason"
      ]
    },
    "TypeReading": {
      "type": "object",
      "properties": {
        "type": {
          "$ref": "#/$defs/ValueType"
        },
        "issues": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/TypeIssue"
          }
        }
      },
      "required": [
        "type",
        "issues"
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
    "Typed": {
      "type": "object",
      "properties": {
        "place": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          },
          "description": "The keys from the root document to the document."
        },
        "at": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          },
          "description": "The keys from the root JSON value to the document."
        },
        "type": {
          "$ref": "#/$defs/ValueType",
          "description": "The type that the check synthesized. A document with an issue has the type `unknown`."
        },
        "expected": {
          "$ref": "#/$defs/ValueType",
          "description": "The type that the position of the document needs, when it needs one."
        },
        "read": {
          "const": true,
          "description": "`true` when the rule of the document tells a read of a value that comes from outside the document. Also `true` for a kind with an effect and a `result`, because the host gives that value (TYPE.INPUT)."
        }
      },
      "required": [
        "place",
        "at",
        "type"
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
    },
    "ValuesFrame": {
      "type": "object",
      "properties": {
        "f": {
          "const": "values"
        },
        "then": {
          "$ref": "#/$defs/After"
        },
        "slots": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Slot"
          }
        },
        "strict": {
          "type": "boolean"
        },
        "next": {
          "type": "number"
        },
        "values": {
          "type": "array",
          "items": {}
        },
        "errors": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/EvalError"
          }
        },
        "skipped": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "description": "The indexes of the fields that the rule `omit` of the profile leaves out."
        },
        "doc": {
          "$ref": "#/$defs/Envelope"
        },
        "name": {
          "type": "string"
        },
        "target": {},
        "address": {
          "type": "boolean"
        },
        "at": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          }
        },
        "site": {
          "$ref": "#/$defs/Site"
        }
      },
      "required": [
        "f",
        "then",
        "slots",
        "strict",
        "next",
        "values",
        "errors",
        "skipped",
        "at",
        "site"
      ]
    },
    "VerbEffects": {
      "type": "object",
      "properties": {},
      "additionalProperties": {
        "anyOf": [
          {
            "const": "type"
          },
          {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Cap"
            }
          }
        ]
      }
    },
    "VerbEntries": {
      "type": "object",
      "properties": {
        "kind": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          },
          "description": "The path of the kind, as `replaces` names it, for example `[\"kinds\", \"ref\"]`, `[\"kinds\", \"ops\", \"kinds\", \"mul\"]`, `[\"kinds\", \"ops\", \"fallback\"]` or `[\"fallback\"]`."
        },
        "verbs": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The evaluator names, by verb, as in `verbs` of a kind."
        }
      },
      "required": [
        "kind",
        "verbs"
      ]
    },
    "World": {
      "type": "object",
      "properties": {
        "kinds": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/WorldEntry"
          }
        },
        "defaults": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The default evaluator of each verb: the last rung of the ladder (LADDER.DEFAULT). It serves each verb, also `deref` and `step`. Without a default of `deref`, a step goes into the value of a document (VERB.LADDER)."
        },
        "fallback": {
          "$ref": "#/$defs/Kind"
        }
      },
      "required": [
        "kinds",
        "defaults"
      ]
    },
    "WorldEntry": {
      "anyOf": [
        {
          "$ref": "#/$defs/Alias"
        },
        {
          "$ref": "#/$defs/Kind"
        },
        {
          "$ref": "#/$defs/Namespace"
        }
      ]
    },
    "WorldPart": {
      "type": "object",
      "properties": {
        "kinds": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/WorldEntry"
          }
        },
        "defaults": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          }
        },
        "fallback": {
          "$ref": "#/$defs/Kind"
        },
        "verbs": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The verbs that this part owns. A part can add an entry of such a verb to a kind of another part."
        },
        "extends": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/VerbEntries"
          },
          "description": "The entries that this part adds to kinds. The merge adds them after each part (COMPOSE.EXTEND-VERB)."
        },
        "replaces": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Key"
            }
          }
        }
      }
    }
  },
  "procedures": [
    {
      "name": "argsKey",
      "path": [
        "coeval",
        "argsKey"
      ],
      "description": "This function gives the key of a JSON value (D124). The fields of a record are in the order of their names. Two values have the same key only when they are equal by DOC.EQUALS, thus `-0` and `0` have different keys.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "description": "The value."
          }
        },
        "required": [
          "value"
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
      "name": "ask",
      "path": [
        "coeval",
        "ask"
      ],
      "description": "This function asks a document a question, and gives the evaluator that answers it.",
      "params": [
        "world",
        "doc",
        "verb",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "world": {
            "$ref": "#/$defs/World",
            "description": "The kinds and the defaults."
          },
          "doc": {
            "$ref": "#/$defs/Header",
            "description": "The header of the document: an envelope, or `{}` for a bare value."
          },
          "verb": {
            "type": "string",
            "description": "The verb of the question, for example `eval` or `view`."
          },
          "options": {
            "$ref": "#/$defs/AskOptions",
            "description": "The type that the position declares."
          }
        },
        "required": [
          "world",
          "doc",
          "verb"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Answer"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "atArgsOf",
      "path": [
        "coeval",
        "atArgsOf"
      ],
      "description": "This function examines the arguments of a step `tree.at` (D124). The step gives an argument for each parameter, and no other argument. Each argument is JSON data. The key is the text of `argsKey`, thus two equal arguments give one key.",
      "params": [
        "params",
        "args"
      ],
      "input": {
        "type": "object",
        "properties": {
          "params": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "The parameters of the attribute."
          },
          "args": {
            "description": "The field `args` of the step."
          }
        },
        "required": [
          "params",
          "args"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/AtArgs"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "atRuleOf",
      "path": [
        "coeval",
        "atRuleOf"
      ],
      "description": "This function reads an entry of the table `tree.at` (D124). The tree kit, the reference, `check` and the graph of attribute instances read it with this one function.",
      "params": [
        "declared"
      ],
      "input": {
        "type": "object",
        "properties": {
          "declared": {
            "description": "The entry."
          }
        },
        "required": [
          "declared"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/AtRule"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "attributeTrace",
      "path": [
        "coeval",
        "attributeTrace"
      ],
      "description": "This function gives the record of the demand of an attribute of a node of the decorated tree (TREE.RUNGS). The record holds the rungs that the demand visited, and the rung that answered. An explorer draws the ladder with it.",
      "params": [
        "node",
        "attribute"
      ],
      "input": {
        "type": "object",
        "properties": {
          "node": {
            "description": "The thing of a node."
          },
          "attribute": {
            "type": "string",
            "description": "The name of the attribute."
          }
        },
        "required": [
          "node",
          "attribute"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/AttributeTrace"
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
      "name": "attributeVertexId",
      "path": [
        "coeval",
        "attributeVertexId"
      ],
      "description": "This function gives the name of a vertex of the graph of attribute instances. The name is the JSON text of the place of the node, with the name of the attribute after it.",
      "params": [
        "place",
        "attribute"
      ],
      "input": {
        "type": "object",
        "properties": {
          "place": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Key"
            },
            "description": "The place of the document of the node."
          },
          "attribute": {
            "type": "string",
            "description": "The name of the attribute."
          }
        },
        "required": [
          "place",
          "attribute"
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
      "name": "boundariesOf",
      "path": [
        "coeval",
        "boundariesOf"
      ],
      "description": "This function gives the boundaries of a check. A part with an imprecise type at a position that needs a type is a boundary. A read of a known type is a boundary too, because the check trusts the root types (PLAN.GUARD-BOUNDARY).",
      "params": [
        "typing",
        "domains"
      ],
      "input": {
        "type": "object",
        "properties": {
          "typing": {
            "type": "object",
            "properties": {
              "places": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/Typed"
                }
              }
            },
            "required": [
              "places"
            ],
            "description": "The places of a check of types."
          },
          "domains": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/Domain"
            },
            "description": "The domains of the machine."
          }
        },
        "required": [
          "typing"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Boundary"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "capKeys",
      "path": [
        "coeval",
        "capKeys"
      ],
      "description": "This function gives the keys of a capability or of a kind of effect: a text is split at its dots.",
      "params": [
        "kind"
      ],
      "input": {
        "type": "object",
        "properties": {
          "kind": {
            "$ref": "#/$defs/Cap",
            "description": "The text or the keys."
          }
        },
        "required": [
          "kind"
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
      "name": "capOf",
      "path": [
        "coeval",
        "capOf"
      ],
      "description": "This function gives the capability with the given keys: the inverse of `capKeys` (CAP.KEYS). The result is a text with dots when the text gives the keys back. Else a key holds a dot, or there is no key, and the result is the list of the keys. Thus two kinds of effects give two capabilities.",
      "params": [
        "keys"
      ],
      "input": {
        "type": "object",
        "properties": {
          "keys": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Key"
            },
            "description": "The keys of the kind."
          }
        },
        "required": [
          "keys"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Cap"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkStep",
      "path": [
        "coeval",
        "checkStep"
      ],
      "description": "This function compares the step of a document with the highest step that the host accepts (STEPS.MAX). The limit changes only which documents the host accepts. The language evaluates an accepted document as before, thus a limit does not change a value.",
      "params": [
        "ladder",
        "need",
        "maxStep"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ladder": {
            "$ref": "#/$defs/StepLadder_S",
            "description": "The ladder of the language."
          },
          "need": {
            "$ref": "#/$defs/StepNeed_N_S",
            "description": "The step of the document, from `stepOf`."
          },
          "maxStep": {
            "type": "string",
            "description": "The highest step that the host accepts."
          }
        },
        "required": [
          "ladder",
          "need",
          "maxStep"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/StepRefusal_N_S"
          },
          {
            "type": "null"
          }
        ]
      },
      "generics": [
        "N",
        "S"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkSteps",
      "path": [
        "coeval",
        "checkSteps"
      ],
      "description": "This function finds the problems of a sequence. A step can read only the steps before it, and each step has its own ID. The time is linear in the count of the steps and their reads (ORDER.LINEAR). With the relation `commutes`, each step with an effect also examines the earlier steps with an effect.",
      "params": [
        "steps"
      ],
      "input": {
        "type": "object",
        "properties": {
          "steps": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/StepSpec"
            },
            "description": "The steps, in the written order."
          }
        },
        "required": [
          "steps"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/OrderProblem"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "checkSyntax",
      "path": [
        "coeval",
        "checkSyntax"
      ],
      "description": "This function finds the faults of a syntax profile before a host uses it (SYNTAX.PROFILE-CHECK, D140). A fault is a document of an entry that breaks `parse(print(doc))`, or a text of an entry that reads another way. The function writes and reads one small document for each entry, for each pair of operators and for each root. Thus an empty list tells that these small documents come back. It does not prove the law for each document. `parse` and `print` do not call this function, thus it adds no cost to them.",
      "params": [
        "profile"
      ],
      "input": {
        "type": "object",
        "properties": {
          "profile": {
            "type": "object",
            "properties": {
              "operators": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/SyntaxOperator"
                },
                "description": "The operators."
              },
              "literals": {
                "$ref": "#/$defs/SyntaxLiterals",
                "description": "The literal rules."
              },
              "calls": {
                "$ref": "#/$defs/SyntaxCalls",
                "description": "The call syntax."
              },
              "header": {
                "$ref": "#/$defs/SyntaxHeader",
                "description": "The text of the header of a document."
              },
              "constructs": {
                "$ref": "#/$defs/SyntaxConstructs",
                "description": "The text forms of the constructs. Without a field, the construct has no text."
              },
              "caseless": {
                "type": "boolean",
                "description": "`true` reads each word operator, each literal word and each root without case, for example `TRUE` as `true` (D382). The document has the word of the profile. `calls.caseless` is the same rule for the names of the calls."
              },
              "maxDepth": {
                "type": "number",
                "description": "The deepest nesting that `parse` accepts. The default is `256`. The count is the depth of the document, plus one level for each pair of parentheses. Thus each step of a chain counts one level: `a - b - c` nests `a` two times. A chain of a `flat` operator is one level for all its terms. The parser gives an issue at the operator, or at the term, that goes past the limit (SYNTAX.DEPTH). The limit of the kernel is `maxDepth` of the machine."
              }
            },
            "additionalProperties": false,
            "description": "The syntax profile. The procedure does not take profile.refs: it is not JSON."
          }
        },
        "required": [
          "profile"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/SyntaxFinding"
        }
      },
      "omitted": [
        "profile.refs"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "circularOf",
      "path": [
        "coeval",
        "circularOf"
      ],
      "description": "This function reads the declaration `circular` of an attribute (D113). The tree kit, the reference, `check` and the graph of attribute instances read it with this one function.",
      "params": [
        "declared"
      ],
      "input": {
        "type": "object",
        "properties": {
          "declared": {
            "description": "The value of the field `circular`."
          }
        },
        "required": [
          "declared"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/CircularRule"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "classify",
      "path": [
        "coeval",
        "classify"
      ],
      "description": "This function proposes a kind for a value without a type, from the fields that the value has. A shape applies when the value has each field of the shape. The most specific shapes are the ones that no other applicable shape contains. A host uses a classifier when data comes in, and then tags the data. The ladder does not call a classifier.",
      "params": [
        "shapes",
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "shapes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Shape_1"
            },
            "description": "The shapes to examine."
          },
          "value": {
            "$ref": "#/$defs/Json",
            "description": "The value without a type."
          }
        },
        "required": [
          "shapes",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Classification"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "codecLaws",
      "path": [
        "coeval",
        "codecLaws"
      ],
      "description": "This function examines the laws of the codec of one domain of a machine (K141, D130). A test of a language starts it for each domain with a codec. The members are the list `values` of the domain, or else the given samples, the edge values and the lists `samples` of the domains. Each value that is not a member gets no test.",
      "params": [
        "machine",
        "name",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "machine": {
            "type": "object",
            "properties": {
              "domains": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "$ref": "#/$defs/Domain"
                },
                "description": "The value domains of the language, by the name of their base type, for example a color or a unit of length. A check reads them through `fits` and `member`. A domain of the kernel that the table does not name comes from `STD_DOMAINS`."
              }
            },
            "description": "The machine, or only its domains."
          },
          "name": {
            "type": "string",
            "description": "The name of the domain."
          },
          "options": {
            "$ref": "#/$defs/CodecLawsOptions",
            "description": "The samples and the rule of equality."
          }
        },
        "required": [
          "machine",
          "name"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/CodecFinding"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "collectOf",
      "path": [
        "coeval",
        "collectOf"
      ],
      "description": "This function reads the declaration `collect` of an attribute (D122). The tree kit, the reference, `check` and the graph of attribute instances read it with this one function.",
      "params": [
        "declared"
      ],
      "input": {
        "type": "object",
        "properties": {
          "declared": {
            "description": "The value of the field `collect`."
          }
        },
        "required": [
          "declared"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/CollectRule"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "components",
      "path": [
        "coeval",
        "components"
      ],
      "description": "This function gives the strongly connected components of a graph of nodes (GRAPH.SCC), with the algorithm of Tarjan. It keeps its own stack, thus a chain of 100000 nodes does not overflow the stack of the host.",
      "params": [
        "graph",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "graph": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {},
                {
                  "$ref": "#/$defs/GraphNode_Id"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map",
            "description": "The nodes, each with its edges."
          },
          "options": {
            "$ref": "#/$defs/GraphOptions",
            "description": "The option `eager` keeps only the eager edges with a target node."
          }
        },
        "required": [
          "graph"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "items": {}
        }
      },
      "generics": [
        "Id"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "context",
      "path": [
        "coeval",
        "context"
      ],
      "description": "This function makes a context. The world comes from the navigator when the call gives none.",
      "params": [
        "parts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "parts": {
            "type": "object",
            "properties": {
              "self": {},
              "names": {
                "type": "object",
                "properties": {},
                "additionalProperties": {}
              },
              "world": {},
              "event": {},
              "caps": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/Cap"
                }
              }
            },
            "description": "The roots to set."
          }
        },
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Context"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "cycles",
      "path": [
        "coeval",
        "cycles"
      ],
      "description": "This function gives the static cycles of a graph (GRAPH.CYCLE): each component with two or more nodes, and each node with an edge to itself. A cycle of the eager edges with a target is certain, and `check` or a host can report it before a run. Another cycle is possible: an evaluation can skip a lazy read.",
      "params": [
        "graph"
      ],
      "input": {
        "type": "object",
        "properties": {
          "graph": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {},
                {
                  "$ref": "#/$defs/GraphNode_Id"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map",
            "description": "The nodes, each with its edges."
          }
        },
        "required": [
          "graph"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/GraphCycle_Id"
        }
      },
      "generics": [
        "Id"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "dataEdges",
      "path": [
        "coeval",
        "dataEdges"
      ],
      "description": "This function gives the data edges: a step comes after each earlier step that it reads.",
      "params": [
        "steps"
      ],
      "input": {
        "type": "object",
        "properties": {
          "steps": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/StepSpec"
            },
            "description": "The steps, in the written order."
          }
        },
        "required": [
          "steps"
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
              "type": "string"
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
      "name": "decodeConfiguration",
      "path": [
        "coeval",
        "decodeConfiguration"
      ],
      "description": "This function gives the configuration of a JSON form from `encodeConfiguration` (STEPPER.DATA). Only a record with the one key `coeval.closure` or `coeval.held` becomes a closure or a held error. The record in a record with the one key `coeval.data` is data, also with these keys. The host gives the form, thus the stepper trusts it as it trusts a context.",
      "params": [
        "data"
      ],
      "input": {
        "type": "object",
        "properties": {
          "data": {
            "$ref": "#/$defs/Json"
          }
        },
        "required": [
          "data"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Configuration"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "decodeDomain",
      "path": [
        "coeval",
        "decodeDomain"
      ],
      "description": "This function reads the value of an extension `ext.domain` (EXT.DOMAIN). The value is a record with only the text `domain` and the JSON `data`. The codec of the named domain reads the data, and the result must be a member of the domain.",
      "params": [
        "data",
        "domains"
      ],
      "input": {
        "type": "object",
        "properties": {
          "data": {
            "$ref": "#/$defs/Json",
            "description": "The value of the extension document."
          },
          "domains": {
            "$ref": "#/$defs/Domains",
            "description": "The domains of the machine."
          }
        },
        "required": [
          "data",
          "domains"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "decodeLog",
      "path": [
        "coeval",
        "decodeLog"
      ],
      "description": "This function reads the JSON form of a log again (RUN.REPLAY-JSON). It reads each term document with `decodeValue` and the domains of the machine, thus a log of another program causes no evaluation (EXT.DECODE). A cause in the field `exception` becomes an exception with that name and message. The exception gets its fields and the chain of its causes again, also a cycle (RUN.REPLAY-CAUSES). A list gets a hole at the place of the mark `dropped`, thus each later item keeps its index (D78). Each share of a list or a record gives the same object (RUN.REPLAY-SHARED).",
      "params": [
        "machine",
        "data"
      ],
      "input": {
        "type": "object",
        "properties": {
          "machine": {
            "type": "object",
            "properties": {
              "domains": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "$ref": "#/$defs/Domain"
                },
                "description": "The value domains of the language, by the name of their base type, for example a color or a unit of length. A check reads them through `fits` and `member`. A domain of the kernel that the table does not name comes from `STD_DOMAINS`."
              }
            },
            "description": "The machine of the run, or only its domains."
          },
          "data": {
            "description": "The JSON form, for example from `JSON.parse` of a golden file."
          }
        },
        "required": [
          "machine",
          "data"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_ReplayLog"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "decodeValue",
      "path": [
        "coeval",
        "decodeValue"
      ],
      "description": "This function reads a document of `encodeValue` again (EXT.DECODE). It reads only the forms that `encodeValue` writes: JSON, `lit`, `list`, `record`, `ext.undefined`, `ext.number` and `ext.domain`. Each other document gives `#VALUE!`. Thus the document of another program causes no evaluation: no call, no effect and no closure.",
      "params": [
        "machine",
        "doc"
      ],
      "input": {
        "type": "object",
        "properties": {
          "machine": {
            "type": "object",
            "properties": {
              "domains": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "$ref": "#/$defs/Domain"
                },
                "description": "The value domains of the language, by the name of their base type, for example a color or a unit of length. A check reads them through `fits` and `member`. A domain of the kernel that the table does not name comes from `STD_DOMAINS`."
              }
            },
            "description": "The machine, or only its domains."
          },
          "doc": {
            "description": "The document."
          }
        },
        "required": [
          "machine",
          "doc"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "derefStep",
      "path": [
        "coeval",
        "derefStep"
      ],
      "description": "This function answers one step of a path on a thing, through the ladder of the verb `deref`. A host thing answers for itself (own). A document asks its own entry, then its kind, then the default of the world (VERB.LADDER). A rung answers only with a `deref` that the navigator has. When no rung answers, the step goes into the value: an own field of an object, or an item of a list. A value without a type is data, thus the step goes into it at once.",
      "params": [
        "nav",
        "thing",
        "key"
      ],
      "input": {
        "type": "object",
        "properties": {
          "nav": {
            "type": "object",
            "properties": {
              "world": {
                "$ref": "#/$defs/World"
              },
              "plain": {
                "type": "boolean"
              },
              "roots": {
                "type": "array",
                "items": {
                  "enum": [
                    "caps",
                    "event",
                    "names",
                    "self",
                    "world"
                  ]
                }
              },
              "adopt": {
                "type": "object",
                "description": "One call of a pure procedure, as data, for the function (value: unknown) => unknown. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
              "world"
            ],
            "additionalProperties": false,
            "description": "The world and the code of the evaluators. The procedure does not take nav.derefs, nav.walkers: they are not JSON."
          },
          "thing": {
            "description": "The thing that the path reached."
          },
          "key": {
            "$ref": "#/$defs/Key",
            "description": "The key of the step."
          }
        },
        "required": [
          "nav",
          "thing",
          "key"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "thing": {},
              "by": {
                "$ref": "#/$defs/HopBy"
              }
            },
            "required": [
              "by"
            ]
          },
          {
            "type": "null"
          }
        ]
      },
      "omitted": [
        "nav.derefs",
        "nav.walkers"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "describe",
      "path": [
        "coeval",
        "describe"
      ],
      "description": "This function gives a short text for an exception or any value. It does not throw.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "description": "The value."
          }
        },
        "required": [
          "value"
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
      "name": "docEquals",
      "path": [
        "coeval",
        "docEquals"
      ],
      "description": "This function tells if two values are equal. Plain JSON compares by its structure. Equal values have the same texts, numbers and truth values, the same items in the same order, and the same fields. The order of the fields does not matter. Each leaf compares with `Object.is`, thus `-0` is not `0`, and `NaN` is `NaN`.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "description": "The first value."
          },
          "b": {
            "description": "The second value."
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "documentKey",
      "path": [
        "coeval",
        "documentKey"
      ],
      "description": "This function gives the structural key of a document (TREE.HIGHER-PLAN, D126). The fields of a record keep their order, because the order of the parts decides the order of the JSON and the first error. Thus one key means one document, and the two documents are equal by DOC.EQUALS.",
      "params": [
        "doc"
      ],
      "input": {
        "type": "object",
        "properties": {
          "doc": {
            "description": "The document."
          }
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
      "name": "domainContentId",
      "path": [
        "coeval",
        "domainContentId"
      ],
      "description": "This function gives the content id of a definition: a format name and the SHA-256 hash of the canonical JSON of the definition (TYPE.CONTENT-ID). The order of the fields does not change the id. Each change of a source, a parent or a sample gives a new id.",
      "params": [
        "definition"
      ],
      "input": {
        "type": "object",
        "properties": {
          "definition": {
            "$ref": "#/$defs/DomainDefinition",
            "description": "The definition of the domain."
          }
        },
        "required": [
          "definition"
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
      "name": "domainModule",
      "path": [
        "coeval",
        "domainModule"
      ],
      "description": "This function writes the source of the module of a domain (TYPE.CONTENT-ID). The module is an ES module with no import. It exports `name` and `domain`, and `domain.id` is the content id of the definition. Thus two installed copies of the module merge, and two versions of the module are a conflict that names both ids.",
      "params": [
        "definition"
      ],
      "input": {
        "type": "object",
        "properties": {
          "definition": {
            "$ref": "#/$defs/DomainDefinition",
            "description": "The definition of the domain."
          }
        },
        "required": [
          "definition"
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
      "name": "edgesOf",
      "path": [
        "coeval",
        "edgesOf"
      ],
      "description": "This function gives the edges of a node from the static facts of its document (SCHED.EDGES). Each read of the root `world` is an edge to the node of its first key. The keys after that key are the field of the edge (SCHED.GRAIN). A read of another root reads the data of the host, thus it is not an edge.",
      "params": [
        "facts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "facts": {
            "$ref": "#/$defs/DocFacts",
            "description": "The static facts of the document of the node."
          }
        },
        "required": [
          "facts"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/NodeEdge"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "effectEdges",
      "path": [
        "coeval",
        "effectEdges"
      ],
      "description": "This function gives the effect edges: each step with an effect comes after the previous step with an effect. Effects keep their written order. Steps without an effect get no effect edge.",
      "params": [
        "steps",
        "commutes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "steps": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/StepSpec"
            },
            "description": "The steps, in the written order."
          },
          "commutes": {
            "type": "object",
            "description": "The relation of the steps that commute. Without it, no two effect steps commute. One call of a pure procedure, as data, for the function Commutes. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
                "a",
                "b"
              ],
              "inputs": [
                {
                  "$ref": "#/$defs/StepSpec"
                },
                {
                  "$ref": "#/$defs/StepSpec"
                }
              ],
              "output": {
                "type": "boolean"
              }
            }
          }
        },
        "required": [
          "steps"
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
              "type": "string"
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
      "name": "effectsCommute",
      "path": [
        "coeval",
        "effectsCommute"
      ],
      "description": "This function tells if two effects commute (EFFECT.COMMUTE, S4, D298). They commute when the contract of one of the two kinds declares it in the field `commutes`. A rule with `apart` needs plain data at its path in both documents, and the two values must be different.",
      "params": [
        "world",
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "world": {
            "$ref": "#/$defs/World",
            "description": "The world of the effect kinds."
          },
          "a": {
            "$ref": "#/$defs/EffectUse",
            "description": "The first effect."
          },
          "b": {
            "$ref": "#/$defs/EffectUse",
            "description": "The second effect."
          }
        },
        "required": [
          "world",
          "a",
          "b"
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
      "name": "effectsOfVerb",
      "path": [
        "coeval",
        "effectsOfVerb"
      ],
      "description": "This function gives the effects that the contract of a kind declares for a verb (VERB.EFFECTS, D49). For `eval`, the field `effects` declares them, and a kind without the field declares no effect. For another verb, the entry of `verbEffects` declares them. `check` and `conforms` read the declarations with this one function.",
      "params": [
        "kind",
        "verb"
      ],
      "input": {
        "type": "object",
        "properties": {
          "kind": {
            "$ref": "#/$defs/Kind",
            "description": "The kind."
          },
          "verb": {
            "type": "string",
            "description": "The verb."
          }
        },
        "required": [
          "kind",
          "verb"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "const": "type"
          },
          {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Cap"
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
      "name": "encodeConfiguration",
      "path": [
        "coeval",
        "encodeConfiguration"
      ],
      "description": "This function gives the JSON form of a configuration (STEPPER.DATA). A closure becomes a record with the key `coeval.closure`, and a held error a record with the key `coeval.held`. A record of data with one of the keys of the form goes in a record with the key `coeval.data`. Thus `decodeConfiguration` tells data from a closure. A value that is not plain JSON stays as it is. A shared object stays shared, and `JSON.stringify` copies it.",
      "params": [
        "configuration"
      ],
      "input": {
        "type": "object",
        "properties": {
          "configuration": {
            "$ref": "#/$defs/Configuration"
          }
        },
        "required": [
          "configuration"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Json"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "encodeLog",
      "path": [
        "coeval",
        "encodeLog"
      ],
      "description": "This function writes a log as JSON (RUN.REPLAY-JSON, D75). Then `JSON.stringify` gives the text of a golden file.",
      "params": [
        "machine",
        "log"
      ],
      "input": {
        "type": "object",
        "properties": {
          "machine": {
            "type": "object",
            "properties": {
              "domains": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "$ref": "#/$defs/Domain"
                },
                "description": "The value domains of the language, by the name of their base type, for example a color or a unit of length. A check reads them through `fits` and `member`. A domain of the kernel that the table does not name comes from `STD_DOMAINS`."
              }
            },
            "description": "The machine of the run, or only its domains."
          },
          "log": {
            "$ref": "#/$defs/ReplayLog",
            "description": "The log of a recorder."
          }
        },
        "required": [
          "machine",
          "log"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ReplayLogJson"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "encodeValue",
      "path": [
        "coeval",
        "encodeValue"
      ],
      "description": "This function writes a host value as a term document of the formula kit (EXT.ENCODE, D40). Thus the same value has the same document in each language (D12).",
      "params": [
        "machine",
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "machine": {
            "type": "object",
            "properties": {
              "domains": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "$ref": "#/$defs/Domain"
                },
                "description": "The value domains of the language, by the name of their base type, for example a color or a unit of length. A check reads them through `fits` and `member`. A domain of the kernel that the table does not name comes from `STD_DOMAINS`."
              }
            },
            "description": "The machine, or only its domains."
          },
          "value": {
            "description": "The host value."
          }
        },
        "required": [
          "machine",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Json"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "entriesAsJson",
      "path": [
        "coeval",
        "entriesAsJson"
      ],
      "description": "This function gives the entries of a world as a JSON record, so that a reference can walk it. A kind is a record with its verbs, an alias is a reference document, and a namespace is a record of its entries.",
      "params": [
        "entries"
      ],
      "input": {
        "type": "object",
        "properties": {
          "entries": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/WorldEntry"
            },
            "description": "The entries."
          }
        },
        "required": [
          "entries"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Json"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "equationType",
      "path": [
        "coeval",
        "equationType"
      ],
      "description": "This function gives the type of a bare equation of a kind (D42). It is the type `of` of the shape of its parts, or else the type `of` of the shape `rest` of a record. The plan, the reference and `check` read it with this one function.",
      "params": [
        "kind"
      ],
      "input": {
        "type": "object",
        "properties": {
          "kind": {
            "$ref": "#/$defs/Kind",
            "description": "The kind."
          }
        },
        "required": [
          "kind"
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
      "name": "fail",
      "path": [
        "coeval",
        "fail"
      ],
      "description": "This function makes a result with an error value.",
      "params": [
        "code",
        "reason",
        "more"
      ],
      "input": {
        "type": "object",
        "properties": {
          "code": {
            "type": "string",
            "description": "The code of the error."
          },
          "reason": {
            "type": "string",
            "description": "One sentence that tells the cause."
          },
          "more": {
            "type": "object",
            "properties": {
              "place": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/Key"
                }
              },
              "cause": {}
            },
            "description": "The place and the cause of the error, when they are known."
          }
        },
        "required": [
          "code",
          "reason"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Failed"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "failures",
      "path": [
        "coeval",
        "failures"
      ],
      "description": "This function lists the errors of a trace: each node whose result is an error and whose parts did not fail the same way. These nodes are where each error started.",
      "params": [
        "trace"
      ],
      "input": {
        "type": "object",
        "properties": {
          "trace": {
            "$ref": "#/$defs/TraceNode",
            "description": "The root of the trace."
          }
        },
        "required": [
          "trace"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/EvalError"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "field",
      "path": [
        "coeval",
        "field"
      ],
      "description": "This function reads a field of a record. It reads only the own fields, thus `constructor` is not a field.",
      "params": [
        "record",
        "key"
      ],
      "input": {
        "type": "object",
        "properties": {
          "record": {
            "$ref": "#/$defs/JsonRecord",
            "description": "The record."
          },
          "key": {
            "type": "string",
            "description": "The name of the field."
          }
        },
        "required": [
          "record",
          "key"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Json"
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
      "name": "fieldTypeOf",
      "path": [
        "coeval",
        "fieldTypeOf"
      ],
      "description": "This function gives the type of a field of a record type (TYPE.READERS).",
      "params": [
        "type",
        "key",
        "domains"
      ],
      "input": {
        "type": "object",
        "properties": {
          "type": {
            "description": "The value type."
          },
          "key": {
            "type": "string",
            "description": "The name of the field."
          },
          "domains": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/Domain"
            },
            "description": "The domains of the machine: `input.machine.domains` in a type rule."
          }
        },
        "required": [
          "type",
          "key"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/ValueType"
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
      "name": "fits",
      "path": [
        "coeval",
        "fits"
      ],
      "description": "This function tells if each value of the type `found` can be where the type `expected` must be (TYPE.FITS). Each check of a type uses it.",
      "params": [
        "found",
        "expected",
        "domains"
      ],
      "input": {
        "type": "object",
        "properties": {
          "found": {
            "$ref": "#/$defs/ValueType",
            "description": "The type that a part has."
          },
          "expected": {
            "$ref": "#/$defs/ValueType",
            "description": "The type that the position needs."
          },
          "domains": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/Domain"
            },
            "description": "The domains of the machine. A domain of the kernel that the table does not name comes from `STD_DOMAINS`."
          }
        },
        "required": [
          "found",
          "expected"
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
      "name": "flatten",
      "path": [
        "coeval",
        "flatten"
      ],
      "description": "This function lists the nodes of a trace in the order of their start.",
      "params": [
        "trace"
      ],
      "input": {
        "type": "object",
        "properties": {
          "trace": {
            "$ref": "#/$defs/TraceNode",
            "description": "The root of the trace."
          }
        },
        "required": [
          "trace"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/TraceNode"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "fnOf",
      "path": [
        "coeval",
        "fnOf"
      ],
      "description": "This function gives the parameters and the result of a function type (TYPE.READERS).",
      "params": [
        "type",
        "domains"
      ],
      "input": {
        "type": "object",
        "properties": {
          "type": {
            "description": "The value type."
          },
          "domains": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/Domain"
            },
            "description": "The domains of the machine: `input.machine.domains` in a type rule."
          }
        },
        "required": [
          "type"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "params": {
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
              "params",
              "to"
            ]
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
      "name": "formulaFacts",
      "path": [
        "coeval",
        "formulaFacts"
      ],
      "description": "This function makes the hook `facts` of the formula kit for one profile (FACTS.PROFILE, D24). It answers for the operations and the extensions, because one fallback kind covers each of them. The procedure calls the function that it gives with the inputs path, code, and gives the result.",
      "params": [
        "profile"
      ],
      "secondCall": [
        "path",
        "code"
      ],
      "input": {
        "type": "object",
        "properties": {
          "profile": {
            "type": "object",
            "properties": {
              "ext": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "type": "object",
                  "description": "One call of a pure procedure, as data, for the function ExtFn. It reads each parameter as {\"$ref\": \"<name>\"}: data, context, domains.",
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
                      "data",
                      "context",
                      "domains"
                    ],
                    "inputs": [
                      {
                        "$ref": "#/$defs/Json"
                      },
                      {
                        "$ref": "#/$defs/Context"
                      },
                      {
                        "anyOf": [
                          {
                            "type": "object",
                            "properties": {},
                            "additionalProperties": {
                              "$ref": "#/$defs/Domain"
                            }
                          },
                          {
                            "type": "null"
                          }
                        ]
                      }
                    ],
                    "output": {
                      "$ref": "#/$defs/Result"
                    }
                  }
                }
              },
              "extTypes": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "$ref": "#/$defs/ValueType"
                }
              },
              "truthy": {
                "type": "object",
                "description": "One call of a pure procedure, as data, for the function (value: unknown) => boolean | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                  },
                  "undefinedForNull": true
                }
              },
              "truthType": {
                "$ref": "#/$defs/ValueType"
              },
              "otherwise": {},
              "logic": {
                "enum": [
                  "boolean",
                  "value"
                ]
              },
              "omit": {
                "type": "object",
                "description": "One call of a pure procedure, as data, for the function (error: EvalError) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: error.",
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
                    "error"
                  ],
                  "inputs": [
                    {
                      "$ref": "#/$defs/EvalError"
                    }
                  ],
                  "output": {
                    "type": "boolean"
                  }
                }
              },
              "missing": {
                "type": "object",
                "description": "One call of a pure procedure, as data, for the function (value: unknown) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
              },
              "check": {
                "type": "object",
                "description": "One call of a pure procedure, as data, for the function (value: unknown, op: string) => Result | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: value, op.",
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
                    "value",
                    "op"
                  ],
                  "inputs": [
                    {},
                    {
                      "type": "string"
                    }
                  ],
                  "output": {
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
                  "undefinedForNull": true
                }
              },
              "combine": {
                "type": "object",
                "description": "One call of a pure procedure, as data, for the function (errors: readonly EvalError[]) => EvalError. It reads each parameter as {\"$ref\": \"<name>\"}: errors.",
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
                    "errors"
                  ],
                  "inputs": [
                    {
                      "type": "array",
                      "items": {
                        "$ref": "#/$defs/EvalError"
                      }
                    }
                  ],
                  "output": {
                    "$ref": "#/$defs/EvalError"
                  }
                }
              },
              "pure": {
                "anyOf": [
                  {
                    "const": true
                  },
                  {
                    "type": "array",
                    "items": {
                      "type": "string"
                    }
                  }
                ]
              },
              "pureExt": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              },
              "extReads": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "type": "array",
                  "items": {
                    "enum": [
                      "caps",
                      "event",
                      "names",
                      "self",
                      "world"
                    ]
                  }
                }
              },
              "volatile": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              },
              "sigs": {
                "anyOf": [
                  {
                    "type": "object",
                    "description": "One call of a pure procedure, as data, for the function (name: string) => Signature | readonly Signature[] | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: name.",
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
                        "name"
                      ],
                      "inputs": [
                        {
                          "type": "string"
                        }
                      ],
                      "output": {
                        "anyOf": [
                          {
                            "$ref": "#/$defs/Signature"
                          },
                          {
                            "type": "array",
                            "items": {
                              "$ref": "#/$defs/Signature"
                            }
                          }
                        ]
                      },
                      "undefinedForNull": true
                    }
                  },
                  {
                    "type": "object",
                    "properties": {},
                    "additionalProperties": {
                      "anyOf": [
                        {
                          "$ref": "#/$defs/Signature"
                        },
                        {
                          "type": "array",
                          "items": {
                            "$ref": "#/$defs/Signature"
                          }
                        }
                      ]
                    }
                  }
                ]
              }
            },
            "additionalProperties": false,
            "description": "The operations, the extensions and their facts. The procedure does not take profile.ops, profile.lazy: they are not JSON."
          },
          "path": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Key"
            }
          },
          "code": {
            "type": "string"
          }
        },
        "required": [
          "path",
          "code"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/KindFacts"
          },
          {
            "type": "null"
          }
        ]
      },
      "omitted": [
        "profile.ops",
        "profile.lazy"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "formulaKinds",
      "path": [
        "coeval",
        "formulaKinds"
      ],
      "description": "This function makes the kinds of the formula kit, for a world. The kinds are the shared constructs of D13 and the namespaces `ops` and `ext`. A bare value in a position of a term is a literal.",
      "params": [],
      "input": {
        "type": "object",
        "properties": {},
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "$ref": "#/$defs/WorldEntry"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "formulaKnown",
      "path": [
        "coeval",
        "formulaKnown"
      ],
      "description": "This function makes the hook `known` of the formula kit for one profile (STATIC.KNOWN). The evaluator `formula.op` knows an operation of `lazy` or of `ops`. A profile whose `ops` is a function answers through a call of that function. A function that throws counts as an answer, because the run then gives `#CALC!`. The evaluator `formula.ext` knows an extension of `ext` and each standard extension. The hook knows each name of the other evaluators. The procedure calls the function that it gives with the inputs path, evaluator, and gives the result.",
      "params": [
        "profile"
      ],
      "secondCall": [
        "path",
        "evaluator"
      ],
      "input": {
        "type": "object",
        "properties": {
          "profile": {
            "type": "object",
            "properties": {
              "ext": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "type": "object",
                  "description": "One call of a pure procedure, as data, for the function ExtFn. It reads each parameter as {\"$ref\": \"<name>\"}: data, context, domains.",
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
                      "data",
                      "context",
                      "domains"
                    ],
                    "inputs": [
                      {
                        "$ref": "#/$defs/Json"
                      },
                      {
                        "$ref": "#/$defs/Context"
                      },
                      {
                        "anyOf": [
                          {
                            "type": "object",
                            "properties": {},
                            "additionalProperties": {
                              "$ref": "#/$defs/Domain"
                            }
                          },
                          {
                            "type": "null"
                          }
                        ]
                      }
                    ],
                    "output": {
                      "$ref": "#/$defs/Result"
                    }
                  }
                }
              },
              "extTypes": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "$ref": "#/$defs/ValueType"
                }
              },
              "truthy": {
                "type": "object",
                "description": "One call of a pure procedure, as data, for the function (value: unknown) => boolean | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
                  },
                  "undefinedForNull": true
                }
              },
              "truthType": {
                "$ref": "#/$defs/ValueType"
              },
              "otherwise": {},
              "logic": {
                "enum": [
                  "boolean",
                  "value"
                ]
              },
              "omit": {
                "type": "object",
                "description": "One call of a pure procedure, as data, for the function (error: EvalError) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: error.",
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
                    "error"
                  ],
                  "inputs": [
                    {
                      "$ref": "#/$defs/EvalError"
                    }
                  ],
                  "output": {
                    "type": "boolean"
                  }
                }
              },
              "missing": {
                "type": "object",
                "description": "One call of a pure procedure, as data, for the function (value: unknown) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
              },
              "check": {
                "type": "object",
                "description": "One call of a pure procedure, as data, for the function (value: unknown, op: string) => Result | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: value, op.",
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
                    "value",
                    "op"
                  ],
                  "inputs": [
                    {},
                    {
                      "type": "string"
                    }
                  ],
                  "output": {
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
                  "undefinedForNull": true
                }
              },
              "combine": {
                "type": "object",
                "description": "One call of a pure procedure, as data, for the function (errors: readonly EvalError[]) => EvalError. It reads each parameter as {\"$ref\": \"<name>\"}: errors.",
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
                    "errors"
                  ],
                  "inputs": [
                    {
                      "type": "array",
                      "items": {
                        "$ref": "#/$defs/EvalError"
                      }
                    }
                  ],
                  "output": {
                    "$ref": "#/$defs/EvalError"
                  }
                }
              },
              "pure": {
                "anyOf": [
                  {
                    "const": true
                  },
                  {
                    "type": "array",
                    "items": {
                      "type": "string"
                    }
                  }
                ]
              },
              "pureExt": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              },
              "extReads": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "type": "array",
                  "items": {
                    "enum": [
                      "caps",
                      "event",
                      "names",
                      "self",
                      "world"
                    ]
                  }
                }
              },
              "volatile": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              },
              "sigs": {
                "anyOf": [
                  {
                    "type": "object",
                    "description": "One call of a pure procedure, as data, for the function (name: string) => Signature | readonly Signature[] | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: name.",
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
                        "name"
                      ],
                      "inputs": [
                        {
                          "type": "string"
                        }
                      ],
                      "output": {
                        "anyOf": [
                          {
                            "$ref": "#/$defs/Signature"
                          },
                          {
                            "type": "array",
                            "items": {
                              "$ref": "#/$defs/Signature"
                            }
                          }
                        ]
                      },
                      "undefinedForNull": true
                    }
                  },
                  {
                    "type": "object",
                    "properties": {},
                    "additionalProperties": {
                      "anyOf": [
                        {
                          "$ref": "#/$defs/Signature"
                        },
                        {
                          "type": "array",
                          "items": {
                            "$ref": "#/$defs/Signature"
                          }
                        }
                      ]
                    }
                  }
                ]
              }
            },
            "additionalProperties": false,
            "description": "The operations and the extensions of the language. The procedure does not take profile.ops, profile.lazy: they are not JSON."
          },
          "path": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Key"
            }
          },
          "evaluator": {
            "type": "string"
          }
        },
        "required": [
          "path",
          "evaluator"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "const": true
          },
          {
            "type": "string"
          }
        ]
      },
      "omitted": [
        "profile.ops",
        "profile.lazy"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "fromJson",
      "path": [
        "coeval",
        "fromJson"
      ],
      "description": "This function reads an envelope from JSON. A value without the form of an envelope gives `undefined`.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "description": "The JSON value."
          }
        },
        "required": [
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Envelope"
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
      "name": "generate",
      "path": [
        "coeval",
        "generate"
      ],
      "description": "This function builds a random document for a world from the contracts of its kinds. It reads the shapes of the parts, the declared types, the permitted kinds and the names that the scope rules bind. Some choices are malformed on purpose, for example an unknown kind or an unknown name under a namespace with a fallback. Other examples are a value without its shape, a bare value without a type and a name that nothing binds. The depth and the size have limits.",
      "params": [
        "world",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "world": {
            "$ref": "#/$defs/World",
            "description": "The world."
          },
          "options": {
            "type": "object",
            "properties": {
              "seed": {
                "type": "number",
                "description": "The seed. The same seed and the same options give the same document."
              },
              "types": {
                "type": "array",
                "items": {
                  "type": "array",
                  "items": {
                    "$ref": "#/$defs/Key"
                  }
                },
                "description": "The types that a document can have. The default is `typesOf(world)`. A namespace with a fallback needs its keys here."
              },
              "declaredType": {
                "type": "string",
                "description": "The type of a bare root value."
              },
              "names": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "description": "The names that the host binds at the root."
              },
              "maxDepth": {
                "type": "number",
                "description": "The deepest nesting of documents. The default is 4."
              },
              "maxSize": {
                "type": "number",
                "description": "The most documents in one document. The default is 24."
              },
              "maxWidth": {
                "type": "number",
                "description": "The most parts of a list or a map: a whole number, 0 or more. The default is 3."
              },
              "alphabet": {
                "$ref": "#/$defs/GenerateAlphabet",
                "description": "The texts and numbers of the document."
              },
              "malformed": {
                "type": "number",
                "description": "The chance of a malformed choice at each document. The default is 0.05."
              },
              "hints": {
                "type": "object",
                "description": "This function gives the types to prefer for a part, for example a function for the field `fn` of `call`. One call of a pure procedure, as data, for the function (type: readonly Key[], path: readonly Key[]) => readonly (readonly Key[])[] | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: type, path.",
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
                    "type",
                    "path"
                  ],
                  "inputs": [
                    {
                      "type": "array",
                      "items": {
                        "$ref": "#/$defs/Key"
                      }
                    },
                    {
                      "type": "array",
                      "items": {
                        "$ref": "#/$defs/Key"
                      }
                    }
                  ],
                  "output": {
                    "type": "array",
                    "items": {
                      "type": "array",
                      "items": {
                        "$ref": "#/$defs/Key"
                      }
                    }
                  },
                  "undefinedForNull": true
                }
              },
              "own": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "description": "The evaluator names for own entries. The default is none."
              },
              "keys": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/Key"
                },
                "description": "The keys for the steps of a path after its root and its name."
              },
              "roots": {
                "type": "array",
                "items": {
                  "enum": [
                    "caps",
                    "event",
                    "names",
                    "self",
                    "world"
                  ]
                },
                "description": "The roots that a path can start at. The default is each root."
              },
              "steps": {
                "type": "number",
                "description": "The most steps of a path after its root and its name. The default is 2."
              },
              "paths": {
                "type": "object",
                "description": "This function gives the full paths that a reference in a part prefers, for example `[\"self\", \"parent\", \"width\"]` (GEN.TREES). A reference takes one of them with a chance of 0.9. The paths also hold for the documents in the part, until a part in it gives its own paths. One call of a pure procedure, as data, for the function (type: readonly Key[], path: readonly Key[]) => readonly (readonly Json[])[] | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: type, path.",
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
                    "type",
                    "path"
                  ],
                  "inputs": [
                    {
                      "type": "array",
                      "items": {
                        "$ref": "#/$defs/Key"
                      }
                    },
                    {
                      "type": "array",
                      "items": {
                        "$ref": "#/$defs/Key"
                      }
                    }
                  ],
                  "output": {
                    "type": "array",
                    "items": {
                      "type": "array",
                      "items": {
                        "$ref": "#/$defs/Json"
                      }
                    }
                  },
                  "undefinedForNull": true
                }
              }
            },
            "required": [
              "seed"
            ],
            "additionalProperties": false,
            "description": "The seed, the types, the limits and the data of the leaves. The procedure does not take options.data: it is not JSON."
          }
        },
        "required": [
          "world",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {},
      "omitted": [
        "options.data"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "heights",
      "path": [
        "coeval",
        "heights"
      ],
      "description": "This function gives the height of each node: the order of a push schedule (GRAPH.ORDER). A schedule that evaluates the nodes from the lowest height up evaluates each node after each node that it reads, except on a cycle.",
      "params": [
        "graph",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "graph": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {},
                {
                  "$ref": "#/$defs/GraphNode_Id"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map",
            "description": "The nodes, each with its edges."
          },
          "options": {
            "$ref": "#/$defs/GraphOptions",
            "description": "The option `eager` keeps only the eager edges with a target node."
          }
        },
        "required": [
          "graph"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "prefixItems": [
            {},
            {
              "type": "number"
            }
          ],
          "minItems": 2,
          "maxItems": 2
        },
        "x-procedures-codec": "map"
      },
      "generics": [
        "Id"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "intersectCaps",
      "path": [
        "coeval",
        "intersectCaps"
      ],
      "description": "This function gives the capabilities that two lists both permit: the meet (CAP.MEET). An effect is permitted by the result when each list permits it. Each tier uses this one function, thus a read of the root `caps` gives one list.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Cap"
            },
            "description": "The first list, for example the capabilities of a document."
          },
          "b": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Cap"
            },
            "description": "The second list, for example the list of a rule `only`."
          }
        },
        "required": [
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Cap"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "isAlias",
      "path": [
        "coeval",
        "isAlias"
      ],
      "description": "This function tells if an entry of the world is an alias.",
      "params": [
        "entry"
      ],
      "input": {
        "type": "object",
        "properties": {
          "entry": {
            "anyOf": [
              {
                "$ref": "#/$defs/Alias"
              },
              {
                "$ref": "#/$defs/Kind"
              },
              {
                "$ref": "#/$defs/Namespace"
              }
            ],
            "description": "The entry."
          }
        },
        "required": [
          "entry"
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
      "name": "isAllowedOrder",
      "path": [
        "coeval",
        "isAllowedOrder"
      ],
      "description": "This function tells if an order of the steps gives the same meaning as the written order. The order must contain each step one time, and it must obey the data edges and the effect edges. When no step fails, a permitted order gives each step the same result.",
      "params": [
        "steps",
        "order",
        "commutes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "steps": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/StepSpec"
            },
            "description": "The steps, in the written order."
          },
          "order": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "The names of the steps in the order to examine."
          },
          "commutes": {
            "type": "object",
            "description": "The relation of the steps that commute, as for `effectEdges`. One call of a pure procedure, as data, for the function Commutes. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
                "a",
                "b"
              ],
              "inputs": [
                {
                  "$ref": "#/$defs/StepSpec"
                },
                {
                  "$ref": "#/$defs/StepSpec"
                }
              ],
              "output": {
                "type": "boolean"
              }
            }
          }
        },
        "required": [
          "steps",
          "order"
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
      "name": "isClosure",
      "path": [
        "coeval",
        "isClosure"
      ],
      "description": "This function tells if a value is a function that the construct `fn` made.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "description": "The value."
          }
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
      "name": "isEnvelope",
      "path": [
        "coeval",
        "isEnvelope"
      ],
      "description": "This function tells if a value has the form of an envelope. That form is a record with a reference to a type and a `value`. It has no other keys than the keys of an envelope. A contract decides where an envelope is expected. This function only checks the form.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "description": "The value to examine."
          }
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
      "name": "isHeld",
      "path": [
        "coeval",
        "isHeld"
      ],
      "description": "This function tells if a value is a `Held` of this copy or of another copy of the kernel (HELD.SYMBOL). Each reference calls it. Thus it reads the brand and nothing else, as `isHostThing` does: one read of a field. A call of `Object.getPrototypeOf` at this place made a reference 10 % slower. A proxy can throw at the read, and such a value is not a held error.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "description": "The value."
          }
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
      "name": "isHostThing",
      "path": [
        "coeval",
        "isHostThing"
      ],
      "description": "This function tells if a thing is a host thing.",
      "params": [
        "thing"
      ],
      "input": {
        "type": "object",
        "properties": {
          "thing": {
            "description": "The thing."
          }
        },
        "required": [
          "thing"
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
      "name": "isKey",
      "path": [
        "coeval",
        "isKey"
      ],
      "description": "This function tells if a value is a key of a path: a text, or a whole number from 0.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "description": "The value to examine."
          }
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
      "name": "isKind",
      "path": [
        "coeval",
        "isKind"
      ],
      "description": "This function tells if an entry of the world is a kind.",
      "params": [
        "entry"
      ],
      "input": {
        "type": "object",
        "properties": {
          "entry": {
            "anyOf": [
              {
                "$ref": "#/$defs/Alias"
              },
              {
                "$ref": "#/$defs/Kind"
              },
              {
                "$ref": "#/$defs/Namespace"
              }
            ],
            "description": "The entry."
          }
        },
        "required": [
          "entry"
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
      "name": "isNamespace",
      "path": [
        "coeval",
        "isNamespace"
      ],
      "description": "This function tells if an entry of the world is a namespace.",
      "params": [
        "entry"
      ],
      "input": {
        "type": "object",
        "properties": {
          "entry": {
            "anyOf": [
              {
                "$ref": "#/$defs/Alias"
              },
              {
                "$ref": "#/$defs/Kind"
              },
              {
                "$ref": "#/$defs/Namespace"
              }
            ],
            "description": "The entry."
          }
        },
        "required": [
          "entry"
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
      "name": "isRecord",
      "path": [
        "coeval",
        "isRecord"
      ],
      "description": "This function tells if a value is a plain record: an object with the prototype of a plain object, or with no prototype. A list, `null`, a date, a map and an instance of a class are not plain records.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "description": "The value to examine."
          }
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
      "name": "isRef",
      "path": [
        "coeval",
        "isRef"
      ],
      "description": "This function tells if a thing is a reference document: an envelope of the type `ref` with a list for its path.",
      "params": [
        "thing"
      ],
      "input": {
        "type": "object",
        "properties": {
          "thing": {
            "description": "The thing."
          }
        },
        "required": [
          "thing"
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
      "name": "isStackOverflow",
      "path": [
        "coeval",
        "isStackOverflow"
      ],
      "description": "This function tells if an exception is the overflow of the stack of the host. V8 and JavaScriptCore throw a `RangeError` whose message has \"call stack\". SpiderMonkey throws an `InternalError` with \"too much recursion\" (VALUE.DEPTH-HOSTS). A host has no global `InternalError` in another engine, thus the test reads the name.",
      "params": [
        "error"
      ],
      "input": {
        "type": "object",
        "properties": {
          "error": {
            "description": "The exception."
          }
        },
        "required": [
          "error"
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
      "name": "isStep",
      "path": [
        "coeval",
        "isStep"
      ],
      "description": "This function tells if a value is a step of a ladder. A host uses it to check its option for the highest step.",
      "params": [
        "ladder",
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ladder": {
            "$ref": "#/$defs/StepLadder_S",
            "description": "The ladder."
          },
          "value": {
            "description": "The value."
          }
        },
        "required": [
          "ladder",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
      },
      "generics": [
        "S"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "isTypeRef",
      "path": [
        "coeval",
        "isTypeRef"
      ],
      "description": "This function tells if a value is a reference to a type. The reference is a text, a list of keys, or a document of type `ref` whose path starts at the root `world`.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "description": "The value to examine."
          }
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
      "name": "isUnknown",
      "path": [
        "coeval",
        "isUnknown"
      ],
      "description": "This function tells if a type reads as `unknown` (TYPE.READERS). Such a type is the top, a term that is not a value type, or a base type without a domain.",
      "params": [
        "type",
        "domains"
      ],
      "input": {
        "type": "object",
        "properties": {
          "type": {
            "description": "The value type."
          },
          "domains": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/Domain"
            },
            "description": "The domains of the machine: `input.machine.domains` in a type rule."
          }
        },
        "required": [
          "type"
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
      "name": "itemOf",
      "path": [
        "coeval",
        "itemOf"
      ],
      "description": "This function gives the type of the items of a list type (TYPE.READERS).",
      "params": [
        "type",
        "domains"
      ],
      "input": {
        "type": "object",
        "properties": {
          "type": {
            "description": "The value type."
          },
          "domains": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/Domain"
            },
            "description": "The domains of the machine: `input.machine.domains` in a type rule."
          }
        },
        "required": [
          "type"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/ValueType"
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
      "name": "join",
      "path": [
        "coeval",
        "join"
      ],
      "description": "This function gives the join of two value types (TYPE.JOIN): a type that holds each member of both types. The check of a type uses it for the branches of an `if` and for the items of a list.",
      "params": [
        "a",
        "b",
        "domains"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/ValueType",
            "description": "The first type."
          },
          "b": {
            "$ref": "#/$defs/ValueType",
            "description": "The second type."
          },
          "domains": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/Domain"
            },
            "description": "The domains of the machine. A domain of the kernel that the table does not name comes from `STD_DOMAINS`."
          }
        },
        "required": [
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ValueType"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "jsTruthy",
      "path": [
        "coeval",
        "jsTruthy"
      ],
      "description": "The truth of a value in the rules of JavaScript: `0`, `\"\"`, `null`, `undefined` and `NaN` are false.",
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
      "name": "kindDocument",
      "path": [
        "coeval",
        "kindDocument"
      ],
      "description": "This function makes the document of a kind, so that a view can draw it as each other document.",
      "params": [
        "name",
        "kind"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string",
            "description": "The name of the kind."
          },
          "kind": {
            "$ref": "#/$defs/Kind",
            "description": "The kind."
          }
        },
        "required": [
          "name",
          "kind"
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
      "name": "kindNamed",
      "path": [
        "coeval",
        "kindNamed"
      ],
      "description": "This function finds a kind by a text type. It is the same as `kindOf` for a one-key reference.",
      "params": [
        "world",
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "world": {
            "$ref": "#/$defs/World",
            "description": "The world."
          },
          "name": {
            "$ref": "#/$defs/TypeRef",
            "description": "The text of the type."
          }
        },
        "required": [
          "world",
          "name"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Kind"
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
      "name": "kindOf",
      "path": [
        "coeval",
        "kindOf"
      ],
      "description": "This function finds the kind that a type names, and follows each alias. It gives `undefined` for an unknown type.",
      "params": [
        "world",
        "type"
      ],
      "input": {
        "type": "object",
        "properties": {
          "world": {
            "$ref": "#/$defs/World",
            "description": "The world."
          },
          "type": {
            "$ref": "#/$defs/TypeRef",
            "description": "The reference to the type."
          }
        },
        "required": [
          "world",
          "type"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Kind"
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
      "name": "layers",
      "path": [
        "coeval",
        "layers"
      ],
      "description": "This function puts the steps in layers. Each step goes one layer after the last step that it must follow. The steps of one layer do not depend on each other, thus they can run at the same time. The time is linear in the count of the steps and their reads (ORDER.LINEAR).",
      "params": [
        "steps",
        "commutes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "steps": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/StepSpec"
            },
            "description": "The steps, in the written order."
          },
          "commutes": {
            "type": "object",
            "description": "The relation of the steps that commute, as for `effectEdges`. One call of a pure procedure, as data, for the function Commutes. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
                "a",
                "b"
              ],
              "inputs": [
                {
                  "$ref": "#/$defs/StepSpec"
                },
                {
                  "$ref": "#/$defs/StepSpec"
                }
              ],
              "output": {
                "type": "boolean"
              }
            }
          }
        },
        "required": [
          "steps"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "looksLikeKind",
      "path": [
        "coeval",
        "looksLikeKind"
      ],
      "description": "This function tells if a JSON value is the record of a kind.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "description": "The value."
          }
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
      "name": "lookupKind",
      "path": [
        "coeval",
        "lookupKind"
      ],
      "description": "This function finds the kind that a type names. It walks the path from the root of the world, one key at a time. An alias on the way is followed until a kind answers (collapse). A cycle of aliases stops the lookup, and so does a chain of more than 32 aliases. In a namespace with a fallback, a key that the namespace does not have gets the fallback kind. In an open world, a first key that the world does not have gets the fallback kind of the world.",
      "params": [
        "world",
        "type"
      ],
      "input": {
        "type": "object",
        "properties": {
          "world": {
            "$ref": "#/$defs/World",
            "description": "The world."
          },
          "type": {
            "$ref": "#/$defs/TypeRef",
            "description": "The reference to the type."
          }
        },
        "required": [
          "world",
          "type"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Lookup"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "makeContext",
      "path": [
        "coeval",
        "makeContext"
      ],
      "description": "This function makes a context with names and capabilities. The other roots are empty, and an evaluation sets the world.",
      "params": [
        "names",
        "caps",
        "self"
      ],
      "input": {
        "type": "object",
        "properties": {
          "names": {
            "type": "object",
            "properties": {},
            "additionalProperties": {},
            "description": "The names and their values."
          },
          "caps": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Cap"
            },
            "description": "The effects that the term can cause."
          },
          "self": {
            "description": "The node of the term, if it has one."
          }
        },
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Context"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "mapDocs",
      "path": [
        "coeval",
        "mapDocs"
      ],
      "description": "This function changes the documents of a document, from the root to the parts (STATIC.MAPDOCS). The function `change` reads only the original documents. It decides at each node, and it can stop at a node. The kinds of a position come from the world, thus this function names no kind. The document is not changed: the function gives a new document that shares each part without a change.",
      "params": [
        "world",
        "doc",
        "change",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "world": {
            "$ref": "#/$defs/World",
            "description": "The world of the kinds."
          },
          "doc": {
            "description": "The document, as JSON."
          },
          "change": {
            "type": "object",
            "description": "The function that gives the answer for each visit. See `DocChange`. One call of a pure procedure, as data, for the function (visit: DocVisit) => DocChange. It reads each parameter as {\"$ref\": \"<name>\"}: visit.",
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
                "visit"
              ],
              "inputs": [
                {
                  "$ref": "#/$defs/DocVisit"
                }
              ],
              "output": {
                "$ref": "#/$defs/DocChange"
              },
              "undefinedForNull": true
            }
          },
          "options": {
            "type": "object",
            "properties": {
              "declaredType": {
                "type": "string",
                "description": "The type of a bare root value."
              },
              "names": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "description": "The names that the host binds at the root."
              },
              "caps": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/Cap"
                },
                "description": "The capabilities at the root. With them, each visit gets the capabilities of its document."
              }
            },
            "additionalProperties": false,
            "description": "The type of a bare root value, and the names that the host binds at the root. The procedure does not take options.problem: it is not JSON."
          }
        },
        "required": [
          "world",
          "doc",
          "change"
        ],
        "additionalProperties": false
      },
      "output": {},
      "omitted": [
        "options.problem"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "mapRefs",
      "path": [
        "coeval",
        "mapRefs"
      ],
      "description": "This function changes the free references of a document. The document is not changed: the function gives a new document that shares each part without a change.",
      "params": [
        "world",
        "doc",
        "change",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "world": {
            "$ref": "#/$defs/World",
            "description": "The world of the kinds."
          },
          "doc": {
            "description": "The document, as JSON."
          },
          "change": {
            "type": "object",
            "description": "The function that gives the new document of a reference, or `undefined` to keep it. One call of a pure procedure, as data, for the function (use: RefUse) => unknown. It reads each parameter as {\"$ref\": \"<name>\"}: use.",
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
                "use"
              ],
              "inputs": [
                {
                  "$ref": "#/$defs/RefUse"
                }
              ],
              "output": {}
            }
          },
          "options": {
            "type": "object",
            "properties": {
              "declaredType": {
                "type": "string",
                "description": "The type of a bare root value."
              },
              "names": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "description": "The names that the host binds at the root."
              },
              "caps": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/Cap"
                },
                "description": "The capabilities at the root. With them, each visit gets the capabilities of its document."
              }
            },
            "additionalProperties": false,
            "description": "The type of a bare root value, and the names that the host binds at the root. The procedure does not take options.problem: it is not JSON."
          }
        },
        "required": [
          "world",
          "doc",
          "change"
        ],
        "additionalProperties": false
      },
      "output": {},
      "omitted": [
        "options.problem"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "member",
      "path": [
        "coeval",
        "member"
      ],
      "description": "This function tells if a value is a member of a value type (TYPE.MEMBER). It is the membership test that a cast at run time uses.",
      "params": [
        "value",
        "type",
        "domains"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "description": "The value."
          },
          "type": {
            "$ref": "#/$defs/ValueType",
            "description": "The value type."
          },
          "domains": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/Domain"
            },
            "description": "The domains of the machine. A domain of the kernel that the table does not name comes from `STD_DOMAINS`."
          }
        },
        "required": [
          "value",
          "type"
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
      "name": "mergeWorlds",
      "path": [
        "coeval",
        "mergeWorlds"
      ],
      "description": "This function merges worlds into one world, in the order of the parts. It does not change a part.",
      "params": [],
      "rest": "parts",
      "input": {
        "type": "object",
        "properties": {
          "parts": {
            "type": "array",
            "items": {
              "anyOf": [
                {
                  "type": "object",
                  "description": "One call of a pure procedure, as data, for the function (prev: World) => WorldPart. It reads each parameter as {\"$ref\": \"<name>\"}: prev.",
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
                      "prev"
                    ],
                    "inputs": [
                      {
                        "$ref": "#/$defs/World"
                      }
                    ],
                    "output": {
                      "$ref": "#/$defs/WorldPart"
                    }
                  }
                },
                {
                  "$ref": "#/$defs/WorldPart"
                }
              ]
            },
            "description": "The worlds, or functions that give a world from the merge before them."
          }
        },
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/World"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "narrow",
      "path": [
        "coeval",
        "narrow"
      ],
      "description": "This function narrows a context for a part. The part keeps the meet `intersectCaps` of its list and the list of its parent (CAP.MEET). Thus an evaluator cannot give a part more effects than it has. A context whose list the parent permits stays the same object.",
      "params": [
        "parent",
        "next"
      ],
      "input": {
        "type": "object",
        "properties": {
          "parent": {
            "$ref": "#/$defs/Context",
            "description": "The context of the parent."
          },
          "next": {
            "$ref": "#/$defs/Context",
            "description": "The context that the evaluator gives the part."
          }
        },
        "required": [
          "parent",
          "next"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Context"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "necessary",
      "path": [
        "coeval",
        "necessary"
      ],
      "description": "This function gives the nodes that a set of observed nodes needs (GRAPH.NECESSARY). These are the observed nodes, and each node with a path of edges from them. A push schedule evaluates only these nodes. An observed name that is not a node of the graph adds nothing.",
      "params": [
        "graph",
        "observed",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "graph": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {},
                {
                  "$ref": "#/$defs/GraphNode_Id"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map",
            "description": "The nodes, each with its edges."
          },
          "observed": {
            "type": "array",
            "items": {},
            "x-procedures-codec": "iterable",
            "description": "The nodes that the host shows or reads."
          },
          "options": {
            "$ref": "#/$defs/GraphOptions",
            "description": "The option `eager` keeps only the eager edges with a target node."
          }
        },
        "required": [
          "graph",
          "observed"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {},
        "x-procedures-codec": "set"
      },
      "generics": [
        "Id"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "nodeAt",
      "path": [
        "coeval",
        "nodeAt"
      ],
      "description": "This function finds a node of a trace by its path.",
      "params": [
        "trace",
        "path"
      ],
      "input": {
        "type": "object",
        "properties": {
          "trace": {
            "$ref": "#/$defs/TraceNode",
            "description": "The root of the trace."
          },
          "path": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Key"
            },
            "description": "The keys from the root."
          }
        },
        "required": [
          "trace",
          "path"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/TraceNode"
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
      "name": "nodeLayers",
      "path": [
        "coeval",
        "nodeLayers"
      ],
      "description": "This function puts the nodes in layers by their heights, in linear time (GRAPH.LAYERS). The first layer has the height 0. Two nodes of one layer read each other only inside one component. Thus a push schedule can evaluate the components of one layer at the same time.",
      "params": [
        "graph",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "graph": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {},
                {
                  "$ref": "#/$defs/GraphNode_Id"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map",
            "description": "The nodes, each with its edges."
          },
          "options": {
            "$ref": "#/$defs/GraphOptions",
            "description": "The option `eager` keeps only the eager edges with a target node."
          }
        },
        "required": [
          "graph"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "items": {}
        }
      },
      "generics": [
        "Id"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "normalForm",
      "path": [
        "coeval",
        "normalForm"
      ],
      "description": "This function gives the normal form of a document for its text (SYNTAX.NORMAL-FORM, D279). Some documents have the same meaning and the same text, and `parse` gives only one of them. The normal form is that one:",
      "params": [
        "profile",
        "doc"
      ],
      "input": {
        "type": "object",
        "properties": {
          "profile": {
            "type": "object",
            "properties": {
              "operators": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/SyntaxOperator"
                },
                "description": "The operators."
              },
              "literals": {
                "$ref": "#/$defs/SyntaxLiterals",
                "description": "The literal rules."
              },
              "calls": {
                "$ref": "#/$defs/SyntaxCalls",
                "description": "The call syntax."
              },
              "header": {
                "$ref": "#/$defs/SyntaxHeader",
                "description": "The text of the header of a document."
              },
              "constructs": {
                "$ref": "#/$defs/SyntaxConstructs",
                "description": "The text forms of the constructs. Without a field, the construct has no text."
              },
              "caseless": {
                "type": "boolean",
                "description": "`true` reads each word operator, each literal word and each root without case, for example `TRUE` as `true` (D382). The document has the word of the profile. `calls.caseless` is the same rule for the names of the calls."
              },
              "maxDepth": {
                "type": "number",
                "description": "The deepest nesting that `parse` accepts. The default is `256`. The count is the depth of the document, plus one level for each pair of parentheses. Thus each step of a chain counts one level: `a - b - c` nests `a` two times. A chain of a `flat` operator is one level for all its terms. The parser gives an issue at the operator, or at the term, that goes past the limit (SYNTAX.DEPTH). The limit of the kernel is `maxDepth` of the machine."
              }
            },
            "additionalProperties": false,
            "description": "The syntax profile. The procedure does not take profile.refs: it is not JSON."
          },
          "doc": {
            "description": "The document."
          }
        },
        "required": [
          "profile",
          "doc"
        ],
        "additionalProperties": false
      },
      "output": {},
      "omitted": [
        "profile.refs"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "ok",
      "path": [
        "coeval",
        "ok"
      ],
      "description": "This function makes a result with a value.",
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "description": "The value."
          }
        },
        "required": [
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result"
      },
      "generics": [
        "V"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parse",
      "path": [
        "coeval",
        "parse"
      ],
      "description": "This function reads a text into a document with the rules of a profile (SYNTAX.PARSE). It does not throw for a bad text. Each issue gives the offset, the length and a message (SYNTAX.SPAN). The field `issues` gives at most `MAX_SYNTAX_ISSUES` issues (SYNTAX.ISSUES-ALL). A host that reads the first issue reads the first fault of the text.",
      "params": [
        "profile",
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "profile": {
            "type": "object",
            "properties": {
              "operators": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/SyntaxOperator"
                },
                "description": "The operators."
              },
              "literals": {
                "$ref": "#/$defs/SyntaxLiterals",
                "description": "The literal rules."
              },
              "calls": {
                "$ref": "#/$defs/SyntaxCalls",
                "description": "The call syntax."
              },
              "header": {
                "$ref": "#/$defs/SyntaxHeader",
                "description": "The text of the header of a document."
              },
              "constructs": {
                "$ref": "#/$defs/SyntaxConstructs",
                "description": "The text forms of the constructs. Without a field, the construct has no text."
              },
              "caseless": {
                "type": "boolean",
                "description": "`true` reads each word operator, each literal word and each root without case, for example `TRUE` as `true` (D382). The document has the word of the profile. `calls.caseless` is the same rule for the names of the calls."
              },
              "maxDepth": {
                "type": "number",
                "description": "The deepest nesting that `parse` accepts. The default is `256`. The count is the depth of the document, plus one level for each pair of parentheses. Thus each step of a chain counts one level: `a - b - c` nests `a` two times. A chain of a `flat` operator is one level for all its terms. The parser gives an issue at the operator, or at the term, that goes past the limit (SYNTAX.DEPTH). The limit of the kernel is `maxDepth` of the machine."
              }
            },
            "additionalProperties": false,
            "description": "The syntax profile. The procedure does not take profile.refs: it is not JSON."
          },
          "text": {
            "type": "string",
            "description": "The text."
          }
        },
        "required": [
          "profile",
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ParseResult"
      },
      "omitted": [
        "profile.refs"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseSpans",
      "path": [
        "coeval",
        "parseSpans"
      ],
      "description": "This function reads a text as `parse` reads it, and it also gives the place of each part of the document (SYNTAX.SPANS, D382). A host uses it to mark the part of a formula that failed at evaluation. It costs more than `parse`, thus a host that needs only the document calls `parse`.",
      "params": [
        "profile",
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "profile": {
            "type": "object",
            "properties": {
              "operators": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/SyntaxOperator"
                },
                "description": "The operators."
              },
              "literals": {
                "$ref": "#/$defs/SyntaxLiterals",
                "description": "The literal rules."
              },
              "calls": {
                "$ref": "#/$defs/SyntaxCalls",
                "description": "The call syntax."
              },
              "header": {
                "$ref": "#/$defs/SyntaxHeader",
                "description": "The text of the header of a document."
              },
              "constructs": {
                "$ref": "#/$defs/SyntaxConstructs",
                "description": "The text forms of the constructs. Without a field, the construct has no text."
              },
              "caseless": {
                "type": "boolean",
                "description": "`true` reads each word operator, each literal word and each root without case, for example `TRUE` as `true` (D382). The document has the word of the profile. `calls.caseless` is the same rule for the names of the calls."
              },
              "maxDepth": {
                "type": "number",
                "description": "The deepest nesting that `parse` accepts. The default is `256`. The count is the depth of the document, plus one level for each pair of parentheses. Thus each step of a chain counts one level: `a - b - c` nests `a` two times. A chain of a `flat` operator is one level for all its terms. The parser gives an issue at the operator, or at the term, that goes past the limit (SYNTAX.DEPTH). The limit of the kernel is `maxDepth` of the machine."
              }
            },
            "additionalProperties": false,
            "description": "The syntax profile. The procedure does not take profile.refs: it is not JSON."
          },
          "text": {
            "type": "string",
            "description": "The text."
          }
        },
        "required": [
          "profile",
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SpannedResult"
      },
      "omitted": [
        "profile.refs"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "partCaps",
      "path": [
        "coeval",
        "partCaps"
      ],
      "description": "This function gives the capabilities that a kind gives one of its parts, by the capability rules of its contract. The kernel and the static kit both use it, thus a run and a check narrow the same way.",
      "params": [
        "rules",
        "path",
        "caps"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rules": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/CapsRule"
            },
            "description": "The capability rules of the kind (`Kind.caps`)."
          },
          "path": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Key"
            },
            "description": "The path of the part in the value of the document."
          },
          "caps": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Cap"
            },
            "description": "The capabilities of the document."
          }
        },
        "required": [
          "rules",
          "path",
          "caps"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Cap"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "partGrants",
      "path": [
        "coeval",
        "partGrants"
      ],
      "description": "This function gives the capabilities that the rules `grant` of a kind give one part (CAP.GRANT). The check and the walk read them from the document. The kernel gets the same list from the clauses of the runner.",
      "params": [
        "rules",
        "path",
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "rules": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/CapsRule"
            },
            "description": "The capability rules of the kind (`Kind.caps`)."
          },
          "path": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Key"
            },
            "description": "The path of the part in the value of the document."
          },
          "value": {
            "description": "The value of the document."
          }
        },
        "required": [
          "rules",
          "path",
          "value"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Cap"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "pathMatches",
      "path": [
        "coeval",
        "pathMatches"
      ],
      "description": "This function tells if the path of a part matches a pattern of a scope rule. The key `\"*\"` of a pattern matches each key.",
      "params": [
        "path",
        "pattern"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Key"
            },
            "description": "The path of the part."
          },
          "pattern": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Key"
            },
            "description": "The pattern."
          }
        },
        "required": [
          "path",
          "pattern"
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
      "name": "permits",
      "path": [
        "coeval",
        "permits"
      ],
      "description": "This function tells if the capabilities permit an effect. A capability permits the kind of its name, and each kind under it: `store` permits `store.update`. The comparison is key by key, thus `fs.read` does not permit the kind with the keys `fs` and `read.json`.",
      "params": [
        "caps",
        "kind"
      ],
      "input": {
        "type": "object",
        "properties": {
          "caps": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Cap"
            },
            "description": "The capabilities of the context."
          },
          "kind": {
            "$ref": "#/$defs/Cap",
            "description": "The kind of the effect: a text with dots, or its keys."
          }
        },
        "required": [
          "caps",
          "kind"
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
      "name": "placeOf",
      "path": [
        "coeval",
        "placeOf"
      ],
      "description": "This function gives the place of a node of the decorated tree: the keys from the root document to the document of the node (HOP.PLACE). A view puts each hop of a resolution on its node with it. The node keeps its place already, thus the function adds no record.",
      "params": [
        "thing"
      ],
      "input": {
        "type": "object",
        "properties": {
          "thing": {
            "description": "A thing, for example the thing of a hop."
          }
        },
        "required": [
          "thing"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Key"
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
      "name": "placed",
      "path": [
        "coeval",
        "placed"
      ],
      "description": "This function gives a failed result its place, when it has none. A result with a value, or an error with a place, stays the same object.",
      "params": [
        "result",
        "place"
      ],
      "input": {
        "type": "object",
        "properties": {
          "result": {
            "$ref": "#/$defs/Result",
            "description": "The result."
          },
          "place": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Key"
            },
            "description": "The keys from the root document to the document that failed."
          }
        },
        "required": [
          "result",
          "place"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result"
      },
      "generics": [
        "V"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "print",
      "path": [
        "coeval",
        "print"
      ],
      "description": "This function writes a document as text with the rules of a profile (SYNTAX.PRINT). It writes the fewest parentheses that keep the tree. `parse` reads the text back to the normal form of the document (SYNTAX.ROUNDTRIP), which `normalForm` gives.",
      "params": [
        "profile",
        "doc"
      ],
      "input": {
        "type": "object",
        "properties": {
          "profile": {
            "type": "object",
            "properties": {
              "operators": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/SyntaxOperator"
                },
                "description": "The operators."
              },
              "literals": {
                "$ref": "#/$defs/SyntaxLiterals",
                "description": "The literal rules."
              },
              "calls": {
                "$ref": "#/$defs/SyntaxCalls",
                "description": "The call syntax."
              },
              "header": {
                "$ref": "#/$defs/SyntaxHeader",
                "description": "The text of the header of a document."
              },
              "constructs": {
                "$ref": "#/$defs/SyntaxConstructs",
                "description": "The text forms of the constructs. Without a field, the construct has no text."
              },
              "caseless": {
                "type": "boolean",
                "description": "`true` reads each word operator, each literal word and each root without case, for example `TRUE` as `true` (D382). The document has the word of the profile. `calls.caseless` is the same rule for the names of the calls."
              },
              "maxDepth": {
                "type": "number",
                "description": "The deepest nesting that `parse` accepts. The default is `256`. The count is the depth of the document, plus one level for each pair of parentheses. Thus each step of a chain counts one level: `a - b - c` nests `a` two times. A chain of a `flat` operator is one level for all its terms. The parser gives an issue at the operator, or at the term, that goes past the limit (SYNTAX.DEPTH). The limit of the kernel is `maxDepth` of the machine."
              }
            },
            "additionalProperties": false,
            "description": "The syntax profile. The procedure does not take profile.refs: it is not JSON."
          },
          "doc": {
            "description": "The document."
          }
        },
        "required": [
          "profile",
          "doc"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Result_string"
      },
      "omitted": [
        "profile.refs"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "ref",
      "path": [
        "coeval",
        "ref"
      ],
      "description": "This function makes a reference document: a path from a root of the context.",
      "params": [],
      "rest": "path",
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Json"
            },
            "description": "The steps. The first step is a root: `self`, `names`, `world`, `event` or `caps`."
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
    },
    {
      "name": "refsOf",
      "path": [
        "coeval",
        "refsOf"
      ],
      "description": "This function finds each reference of a document: each document of the type `ref` that a walk reaches. A reference to a name that a kind around it binds is not free. The others are what the document reads from outside: its dependencies. When the kind `ref` has parts, the walk also finds the references in its step documents.",
      "params": [
        "world",
        "doc",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "world": {
            "$ref": "#/$defs/World",
            "description": "The world of the kinds."
          },
          "doc": {
            "description": "The document, as JSON."
          },
          "options": {
            "type": "object",
            "properties": {
              "declaredType": {
                "type": "string",
                "description": "The type of a bare root value."
              },
              "names": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "description": "The names that the host binds at the root."
              },
              "caps": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/Cap"
                },
                "description": "The capabilities at the root. With them, each visit gets the capabilities of its document."
              }
            },
            "additionalProperties": false,
            "description": "The type of a bare root value. The names of the host do not change the result. The procedure does not take options.problem: it is not JSON."
          }
        },
        "required": [
          "world",
          "doc"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/RefUse"
        }
      },
      "omitted": [
        "options.problem"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "replayer",
      "path": [
        "coeval",
        "replayer"
      ],
      "description": "This function makes a replayer: a function `perform` that answers each effect from a log, by its address (RUN.REPLAY). A recorded error comes again with its code, its reason, its place and its cause. The waits of each `all` settle in the recorded order. An effect that the log does not have at its address gives `#REPLAY!` (RUN.REPLAY-MISMATCH). The procedure calls the function that it gives with the inputs effect, and gives the result.",
      "params": [
        "log",
        "options"
      ],
      "secondCall": [
        "effect"
      ],
      "input": {
        "type": "object",
        "properties": {
          "log": {
            "$ref": "#/$defs/ReplayLog",
            "description": "The log of a recorder, or of `decodeLog`."
          },
          "options": {
            "$ref": "#/$defs/ReplayOptions",
            "description": "`wait: false` for an evaluation, and the rule of the host for payloads."
          },
          "effect": {
            "$ref": "#/$defs/Effect"
          }
        },
        "required": [
          "log",
          "effect"
        ],
        "additionalProperties": false
      },
      "output": {},
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "resolve",
      "path": [
        "coeval",
        "resolve"
      ],
      "description": "This function resolves a path from a context, and records each hop.",
      "params": [
        "nav",
        "ctx",
        "path",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "nav": {
            "type": "object",
            "properties": {
              "world": {
                "$ref": "#/$defs/World"
              },
              "plain": {
                "type": "boolean"
              },
              "roots": {
                "type": "array",
                "items": {
                  "enum": [
                    "caps",
                    "event",
                    "names",
                    "self",
                    "world"
                  ]
                }
              },
              "adopt": {
                "type": "object",
                "description": "One call of a pure procedure, as data, for the function (value: unknown) => unknown. It reads each parameter as {\"$ref\": \"<name>\"}: value.",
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
              "world"
            ],
            "additionalProperties": false,
            "description": "The world and the code of the evaluators. The procedure does not take nav.derefs, nav.walkers: they are not JSON."
          },
          "ctx": {
            "$ref": "#/$defs/Context",
            "description": "The context."
          },
          "path": {
            "type": "array",
            "items": {},
            "description": "The steps."
          },
          "options": {
            "$ref": "#/$defs/ResolveOptions",
            "description": "`hops: false` does not record the hops."
          }
        },
        "required": [
          "nav",
          "ctx",
          "path"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Resolution"
      },
      "omitted": [
        "nav.derefs",
        "nav.walkers"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "restrictWorld",
      "path": [
        "coeval",
        "restrictWorld"
      ],
      "description": "This function removes entries from a world, for a language that restricts another language. A path names an entry as `replaces` names it, for example `[\"kinds\", \"fn\"]`, `[\"kinds\", \"ops\", \"kinds\", \"mul\"]`, `[\"kinds\", \"ops\", \"fallback\"]`, `[\"defaults\", \"view\"]` or `[\"fallback\"]`. A path that names no entry changes nothing. The function does not change the world.",
      "params": [
        "world",
        "paths"
      ],
      "input": {
        "type": "object",
        "properties": {
          "world": {
            "$ref": "#/$defs/World",
            "description": "The world."
          },
          "paths": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Key"
              }
            },
            "description": "The paths of the entries to remove."
          }
        },
        "required": [
          "world",
          "paths"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/World"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sameResult",
      "path": [
        "coeval",
        "sameResult"
      ],
      "description": "This function tells if two results are the same for an early cutoff (RESULT.SAME). A schedule uses it to stop the work when a part that evaluates again gives the same result. A wrong `true` keeps a stale value, but a wrong `false` only costs work. Thus each rule gives `false` when it is not sure.",
      "params": [
        "a",
        "b",
        "equal"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/Result",
            "description": "The earlier result."
          },
          "b": {
            "$ref": "#/$defs/Result",
            "description": "The new result."
          },
          "equal": {
            "type": "object",
            "description": "The rule of the host for two values, for example two dates. It answers first, and `undefined` gives the rules above. One call of a pure procedure, as data, for the function (a: unknown, b: unknown) => boolean | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
                "a",
                "b"
              ],
              "inputs": [
                {},
                {}
              ],
              "output": {
                "type": "boolean"
              },
              "undefinedForNull": true
            }
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "sameValue",
      "path": [
        "coeval",
        "sameValue"
      ],
      "description": "This function tells if two values are the same for `agree`. Lists and plain records compare item by item and field by field, and the order of the fields does not matter. Each other leaf compares with `Object.is`, thus `-0` is not `0`, and `NaN` is `NaN`. The identity of a list or of a plain record is not compared.",
      "params": [
        "a",
        "b",
        "equal"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "description": "The first value."
          },
          "b": {
            "description": "The second value."
          },
          "equal": {
            "type": "object",
            "description": "The rule of the caller for other values. It answers first, and `undefined` gives the rules above. One call of a pure procedure, as data, for the function (a: unknown, b: unknown) => boolean | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: a, b.",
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
                "a",
                "b"
              ],
              "inputs": [
                {},
                {}
              ],
              "output": {
                "type": "boolean"
              },
              "undefinedForNull": true
            }
          }
        },
        "required": [
          "a",
          "b"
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
      "name": "spanAt",
      "path": [
        "coeval",
        "spanAt"
      ],
      "description": "This function gives the span of the part at a place, for example at the place of an `EvalError` (SYNTAX.SPANS). A key without a span ends the walk, thus the answer is then the nearest part around the place.",
      "params": [
        "spans",
        "place"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spans": {
            "$ref": "#/$defs/SyntaxSpan",
            "description": "The places that `parseSpans` gives."
          },
          "place": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Key"
            },
            "description": "The keys from the root document to the part."
          }
        },
        "required": [
          "spans",
          "place"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SyntaxSpan"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "stepLadder",
      "path": [
        "coeval",
        "stepLadder"
      ],
      "description": "This function makes a ladder of steps, and it checks the declaration (STEPS.LADDER). The list of steps must have one step or more, with no name two times. The step of each construct must be a step of the list.",
      "params": [
        "steps",
        "constructs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "steps": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "The names of the steps, from the lowest to the highest."
          },
          "constructs": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "string"
            },
            "description": "The step that each construct needs."
          }
        },
        "required": [
          "steps",
          "constructs"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/StepLadder_S"
      },
      "generics": [
        "S"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "stepOf",
      "path": [
        "coeval",
        "stepOf"
      ],
      "description": "This function gives the lowest step that a document needs, with the reason (STEPS.LOWEST, STEPS.REASON). The step is the highest step of the constructs of its nodes. The reason is the first node in document order with that step. The walk uses its own stack, thus a deep document does not overflow (STEPS.LINEAR). It visits a shared node one time, and it stops at the first node with the highest step of the ladder.",
      "params": [
        "ladder",
        "walk",
        "root"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ladder": {
            "$ref": "#/$defs/StepLadder_S",
            "description": "The ladder of the language."
          },
          "walk": {
            "$ref": "#/$defs/StepWalk_N",
            "description": "The construct and the child nodes of a node."
          },
          "root": {
            "description": "The root node of the document."
          }
        },
        "required": [
          "ladder",
          "walk",
          "root"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/StepNeed_N_S"
      },
      "generics": [
        "N",
        "S"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "stepRank",
      "path": [
        "coeval",
        "stepRank"
      ],
      "description": "This function gives the position of a step in its ladder. The lowest step has the position 0.",
      "params": [
        "ladder",
        "step"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ladder": {
            "$ref": "#/$defs/StepLadder_S",
            "description": "The ladder."
          },
          "step": {
            "type": "string",
            "description": "The step."
          }
        },
        "required": [
          "ladder",
          "step"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "number"
      },
      "generics": [
        "S"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "stepsCommute",
      "path": [
        "coeval",
        "stepsCommute"
      ],
      "description": "This function makes the relation of the steps that commute, for `effectEdges`, `isAllowedOrder` and `layers` (ORDER.COMMUTE). Two steps commute when each effect of one commutes with each effect of the other. A step without the field `effects` commutes with no step that has an effect. The procedure calls the function that it gives with the inputs a, b, and gives the result.",
      "params": [
        "world"
      ],
      "secondCall": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "world": {
            "$ref": "#/$defs/World",
            "description": "The world of the effect kinds."
          },
          "a": {
            "$ref": "#/$defs/StepSpec"
          },
          "b": {
            "$ref": "#/$defs/StepSpec"
          }
        },
        "required": [
          "world",
          "a",
          "b"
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
      "name": "stored",
      "path": [
        "coeval",
        "stored"
      ],
      "description": "This function reads a stored document: an envelope that also has the keys of a store, for example `{ _id, type, value }`. Only the keys in the list can be beside the keys of the envelope.",
      "params": [
        "value",
        "header"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "description": "The value to examine."
          },
          "header": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "The keys of the store that the document can have."
          }
        },
        "required": [
          "value",
          "header"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Stored"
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
      "name": "tag",
      "path": [
        "coeval",
        "tag"
      ],
      "description": "This function puts a value in an envelope with a type. The value does not change.",
      "params": [
        "value",
        "kind"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "$ref": "#/$defs/Json",
            "description": "The value."
          },
          "kind": {
            "type": "string",
            "description": "The name of the kind."
          }
        },
        "required": [
          "value",
          "kind"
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
      "name": "thrown",
      "path": [
        "coeval",
        "thrown"
      ],
      "description": "This function changes an exception into an error value. A `Failure` gives its error value. A stack overflow gives `#DEPTH!`. Each other exception gives `#CALC!`, with the exception as the cause.",
      "params": [
        "error",
        "who"
      ],
      "input": {
        "type": "object",
        "properties": {
          "error": {
            "description": "The exception."
          },
          "who": {
            "type": "string",
            "description": "A short text that names the code that threw, for example `the evaluator math.add`."
          }
        },
        "required": [
          "error",
          "who"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Failed"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "toJson",
      "path": [
        "coeval",
        "toJson"
      ],
      "description": "This function gives an envelope as a JSON record, for a store or for a view.",
      "params": [
        "doc"
      ],
      "input": {
        "type": "object",
        "properties": {
          "doc": {
            "$ref": "#/$defs/Envelope",
            "description": "The envelope."
          }
        },
        "required": [
          "doc"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/JsonRecord"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "typeFromSamples",
      "path": [
        "coeval",
        "typeFromSamples"
      ],
      "description": "This function infers a value type from sample values (TYPE.SAMPLES), as a type provider of F# does. A host uses it for the type of a root, for example from some events.",
      "params": [
        "values",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "values": {
            "type": "array",
            "items": {},
            "description": "The sample values."
          },
          "options": {
            "$ref": "#/$defs/SampleOptions",
            "description": "`closed: true` closes each record type."
          }
        },
        "required": [
          "values"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ValueType"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "typeFromSchema",
      "path": [
        "coeval",
        "typeFromSchema"
      ],
      "description": "This function makes a value type from a JSON Schema (TYPE.SCHEMA). A host uses it for the type of a root, for example the schema of a store for `world`. It reads this subset:",
      "params": [
        "schema"
      ],
      "input": {
        "type": "object",
        "properties": {
          "schema": {
            "description": "The schema, as JSON."
          }
        },
        "required": [
          "schema"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/TypeReading"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "typeIssues",
      "path": [
        "coeval",
        "typeIssues"
      ],
      "description": "This function lists the problems of a value type (TYPE.ISSUES). A problem is a term that is not a value type, a base type without a domain, or a term that is too deep. `fits` and `member` read each such term as `unknown`. Thus a check that reads a type from a contract can report it first.",
      "params": [
        "type",
        "domains"
      ],
      "input": {
        "type": "object",
        "properties": {
          "type": {
            "description": "The value type, as JSON."
          },
          "domains": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/Domain"
            },
            "description": "The domains of the machine. A domain of the kernel that the table does not name comes from `STD_DOMAINS`."
          }
        },
        "required": [
          "type"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/TypeIssue"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "typeName",
      "path": [
        "coeval",
        "typeName"
      ],
      "description": "This function gives the text of a type for a reader: its keys, joined with a dot.",
      "params": [
        "type"
      ],
      "input": {
        "type": "object",
        "properties": {
          "type": {
            "$ref": "#/$defs/TypeRef",
            "description": "The reference to the type."
          }
        },
        "required": [
          "type"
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
      "name": "typePath",
      "path": [
        "coeval",
        "typePath"
      ],
      "description": "This function gives the path of a reference to a type, from the root of the world.",
      "params": [
        "type"
      ],
      "input": {
        "type": "object",
        "properties": {
          "type": {
            "$ref": "#/$defs/TypeRef",
            "description": "The reference."
          }
        },
        "required": [
          "type"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Key"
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
      "name": "typeText",
      "path": [
        "coeval",
        "typeText"
      ],
      "description": "This function gives the text of a value type (TYPE.TEXT), for the reason of an issue. The function does not throw.",
      "params": [
        "type"
      ],
      "input": {
        "type": "object",
        "properties": {
          "type": {
            "$ref": "#/$defs/ValueType",
            "description": "The value type."
          }
        },
        "required": [
          "type"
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
      "name": "typed",
      "path": [
        "coeval",
        "typed"
      ],
      "description": "This function makes an envelope.",
      "params": [
        "type",
        "value",
        "header"
      ],
      "input": {
        "type": "object",
        "properties": {
          "type": {
            "$ref": "#/$defs/TypeRef",
            "description": "The reference to the kind."
          },
          "value": {
            "$ref": "#/$defs/Json",
            "description": "The value."
          },
          "header": {
            "type": "object",
            "properties": {
              "name": {
                "type": "string"
              },
              "own": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "type": "string"
                }
              }
            },
            "description": "The optional name and own entries."
          }
        },
        "required": [
          "type",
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
      "name": "typesOf",
      "path": [
        "coeval",
        "typesOf"
      ],
      "description": "This function lists the types of a world: each kind and each alias, also in a namespace. A namespace with a fallback gives no types, because each key names a kind.",
      "params": [
        "world"
      ],
      "input": {
        "type": "object",
        "properties": {
          "world": {
            "$ref": "#/$defs/World",
            "description": "The world."
          }
        },
        "required": [
          "world"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Key"
          }
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "valueOfThing",
      "path": [
        "coeval",
        "valueOfThing"
      ],
      "description": "This function gives the value of a thing: the value that a host thing gives, or else the thing itself.",
      "params": [
        "thing"
      ],
      "input": {
        "type": "object",
        "properties": {
          "thing": {
            "description": "The thing."
          }
        },
        "required": [
          "thing"
        ],
        "additionalProperties": false
      },
      "output": {},
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "walk",
      "path": [
        "coeval",
        "walk"
      ],
      "description": "This function visits each document of a document: the root and each part at each depth, by the contracts of the kinds. A part of a kind that the world does not have is not visited. With capabilities in the options, the walk narrows them for each part by the rules of its kind, as a run does. The walk uses no stack of the host for the depth, thus a deep document cannot overflow it. A visit makes the keys of its place and of its path only when a reader asks for them.",
      "params": [
        "world",
        "doc",
        "visit",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "world": {
            "$ref": "#/$defs/World",
            "description": "The world of the kinds."
          },
          "doc": {
            "description": "The document, as JSON."
          },
          "visit": {
            "type": "object",
            "description": "The function that gets each document. It gives `\"skip\"` to not visit the parts of a document. One call of a pure procedure, as data, for the function (visit: DocVisit) => void | \"skip\". It reads each parameter as {\"$ref\": \"<name>\"}: visit.",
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
                "visit"
              ],
              "inputs": [
                {
                  "$ref": "#/$defs/DocVisit"
                }
              ],
              "output": {
                "const": "skip"
              },
              "undefinedForNull": true
            }
          },
          "options": {
            "type": "object",
            "properties": {
              "declaredType": {
                "type": "string",
                "description": "The type of a bare root value."
              },
              "names": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "description": "The names that the host binds at the root."
              },
              "caps": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/Cap"
                },
                "description": "The capabilities at the root. With them, each visit gets the capabilities of its document."
              }
            },
            "additionalProperties": false,
            "description": "The type of a bare root value, the names, the capabilities and a function for the problems. The procedure does not take options.problem: it is not JSON."
          }
        },
        "required": [
          "world",
          "doc",
          "visit"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "null"
      },
      "omitted": [
        "options.problem"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "worldThing",
      "path": [
        "coeval",
        "worldThing"
      ],
      "description": "This function makes the thing of the root `world`: the entries of the world as JSON. An alias is a reference document in it, thus a walk through the world follows each alias (collapse). The thing of a world is made one time.",
      "params": [
        "world"
      ],
      "input": {
        "type": "object",
        "properties": {
          "world": {
            "$ref": "#/$defs/World",
            "description": "The world."
          }
        },
        "required": [
          "world"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Json"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "agree",
      "reason": "function-parameter",
      "detail": "machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "agreeRun",
      "reason": "function-parameter",
      "detail": "machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "agreeSchedule",
      "reason": "function-parameter",
      "detail": "engine: ScheduleEngineFactory"
    },
    {
      "name": "agreeTypes",
      "reason": "function-parameter",
      "detail": "machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "attributeGraph",
      "reason": "function-parameter",
      "detail": "machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "boundary",
      "reason": "function-parameter",
      "detail": "machines.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "check",
      "reason": "function-parameter",
      "detail": "machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "checkCycles",
      "reason": "input-not-json",
      "detail": "target: an object with the method graph"
    },
    {
      "name": "checkLatent",
      "reason": "function-parameter",
      "detail": "machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "checkProcedure",
      "reason": "function-parameter",
      "detail": "machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "checkWorld",
      "reason": "function-parameter",
      "detail": "machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "compilePath",
      "reason": "output-not-json",
      "detail": "nav.derefs: DerefCode"
    },
    {
      "name": "compose",
      "reason": "function-parameter",
      "detail": "languages.code: (prev: Machine) => LanguageCode"
    },
    {
      "name": "conforms",
      "reason": "function-parameter",
      "detail": "machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "defineLanguage",
      "reason": "output-not-json",
      "detail": "code: (prev: Machine) => LanguageCode"
    },
    {
      "name": "durable",
      "reason": "function-parameter",
      "detail": "machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "effectConflicts",
      "reason": "function-parameter",
      "detail": "machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "effectsOf",
      "reason": "function-parameter",
      "detail": "machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "evaluate",
      "reason": "function-parameter",
      "detail": "machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "extendDomain",
      "reason": "output-not-json",
      "detail": "the function that it gives: prev.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "factsOf",
      "reason": "function-parameter",
      "detail": "machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "formulaDefinitions",
      "reason": "output-not-json",
      "detail": "evaluators: EvalFn"
    },
    {
      "name": "formulaEvaluators",
      "reason": "output-not-json",
      "detail": "compile: (input: CompileInput) => Code"
    },
    {
      "name": "formulaMachine",
      "reason": "output-not-json",
      "detail": "evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "generateTreeKinds",
      "reason": "output-not-json",
      "detail": "options.data: (type: readonly Key[], random: Random) => Json | undefined"
    },
    {
      "name": "ifRunner",
      "reason": "output-not-json",
      "detail": "compileRun: (input: CompileInput) => RunCode"
    },
    {
      "name": "mergeMachines",
      "reason": "function-parameter",
      "detail": "parts: (prev: Machine) => MachinePart"
    },
    {
      "name": "nearestWalker",
      "reason": "output-not-json",
      "detail": "Walker"
    },
    {
      "name": "partsOf",
      "reason": "output-not-json",
      "detail": "split: an object with the method fill"
    },
    {
      "name": "planner",
      "reason": "function-parameter",
      "detail": "machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "prepare",
      "reason": "function-parameter",
      "detail": "machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "printReads",
      "reason": "output-not-json",
      "detail": "options.stamp: a function"
    },
    {
      "name": "random",
      "reason": "output-not-json",
      "detail": "an object with the method next"
    },
    {
      "name": "recorder",
      "reason": "output-not-json",
      "detail": "an object with the method log"
    },
    {
      "name": "reference",
      "reason": "function-parameter",
      "detail": "machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "referenceRun",
      "reason": "function-parameter",
      "detail": "machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "resolveCompiled",
      "reason": "function-parameter",
      "detail": "rt.machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "restrictMachine",
      "reason": "function-parameter",
      "detail": "machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "run",
      "reason": "function-parameter",
      "detail": "machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "schedule",
      "reason": "function-parameter",
      "detail": "machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "splitParts",
      "reason": "output-not-json",
      "detail": "an object with the method fill"
    },
    {
      "name": "stepper",
      "reason": "function-parameter",
      "detail": "machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "stepperNext",
      "reason": "function-parameter",
      "detail": "machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "stepperStart",
      "reason": "function-parameter",
      "detail": "machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "stepsOf",
      "reason": "function-parameter",
      "detail": "machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "syntaxFormat",
      "reason": "output-not-json",
      "detail": "evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "treeNodeEvaluator",
      "reason": "output-not-json",
      "detail": "compile: (input: CompileInput) => Code"
    },
    {
      "name": "typeCheck",
      "reason": "function-parameter",
      "detail": "machine.evaluators.compile: (input: CompileInput) => Code"
    },
    {
      "name": "verifyReads",
      "reason": "function-parameter",
      "detail": "target.evaluators.compile: (input: CompileInput) => Code"
    }
  ],
  "others": {
    "classes": [
      "Failure",
      "Held",
      "MergeError"
    ],
    "values": 27,
    "types": 264
  }
};
