// The manifest of @mark1russell7/ste-lint 0.12.5, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/ste-lint",
  "version": "0.12.5",
  "entry": ".",
  "namespace": [
    "steLint"
  ],
  "$defs": {
    "BaseConfigOptions": {
      "type": "object",
      "properties": {
        "root": {
          "type": "string",
          "description": "The directory that `include` and `ignore` are relative to. Default: the empty string."
        },
        "configFile": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        }
      }
    },
    "BlockOrigin": {
      "type": "object",
      "properties": {
        "source": {
          "enum": [
            "jsx",
            "markdown",
            "mdx",
            "tsdoc"
          ]
        },
        "tsdocSection": {
          "enum": [
            null,
            "remarks",
            "summary",
            "tag"
          ],
          "description": "For a doc comment: the summary, the `@remarks` section, or the text of another block tag."
        },
        "tsdocTag": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "For a doc comment: the block tag, for example `@param`, or null for the summary."
        },
        "tsdocLead": {
          "type": "boolean",
          "description": "True for the first block of the summary of a doc comment: the text that tells what the code is or does."
        }
      },
      "required": [
        "source",
        "tsdocSection",
        "tsdocTag"
      ]
    },
    "CliOptions": {
      "type": "object",
      "properties": {
        "patterns": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "format": {
          "enum": [
            "json",
            "text"
          ]
        },
        "maxWarnings": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ]
        },
        "configPath": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "help": {
          "type": "boolean"
        }
      },
      "required": [
        "patterns",
        "format",
        "maxWarnings",
        "configPath",
        "help"
      ]
    },
    "ExtractedBlock": {
      "type": "object",
      "properties": {
        "block": {
          "$ref": "#/$defs/ProseBlock"
        },
        "origin": {
          "$ref": "#/$defs/BlockOrigin"
        }
      },
      "required": [
        "block",
        "origin"
      ]
    },
    "Extraction": {
      "type": "object",
      "properties": {
        "blocks": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ExtractedBlock"
          }
        },
        "suppressions": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Suppression"
          }
        },
        "syntaxError": {
          "type": "string",
          "description": "The syntax error that hid a part of the text from the linter, for example the JSX text."
        },
        "textStart": {
          "type": "number",
          "description": "The file offset where the text of the file starts, when the blocks have added text before it. A finding does not start before this offset."
        }
      },
      "required": [
        "blocks",
        "suppressions"
      ]
    },
    "Finding": {
      "type": "object",
      "properties": {
        "file": {
          "type": "string"
        },
        "line": {
          "type": "number"
        },
        "column": {
          "type": "number"
        },
        "endLine": {
          "type": "number"
        },
        "endColumn": {
          "type": "number"
        },
        "ruleId": {
          "enum": [
            "about-quantity",
            "code-font",
            "doc-subject",
            "first-person",
            "gendered-pronoun",
            "ing-verb",
            "latin-abbreviation",
            "missing-subject",
            "modal-verb",
            "noun-cluster",
            "paragraph-length",
            "passive-instruction",
            "semicolon",
            "sentence-length",
            "unknown-word",
            "word-list"
          ]
        },
        "severity": {
          "$ref": "#/$defs/Severity"
        },
        "message": {
          "type": "string"
        },
        "failsFrom": {
          "type": "string",
          "description": "The day (`YYYY-MM-DD`, UTC) from which this finding counts. Until that day the finding is a warning that `--max-warnings` does not count."
        }
      },
      "required": [
        "file",
        "line",
        "column",
        "endLine",
        "endColumn",
        "ruleId",
        "severity",
        "message"
      ]
    },
    "LimitsConfig": {
      "type": "object",
      "properties": {
        "instructionWords": {
          "type": "number",
          "description": "The maximum number of words in an instruction. Default: 20 (STE Rule 5.1)."
        },
        "descriptionWords": {
          "type": "number",
          "description": "The maximum number of words in a description. Default: 25 (STE Rule 6.3)."
        },
        "paragraphSentences": {
          "type": "number",
          "description": "The maximum number of sentences in a paragraph. Default: 6 (STE Rule 6.6)."
        },
        "nounClusterNouns": {
          "type": "number",
          "description": "The maximum number of nouns in a noun cluster. Default: 3 (STE Rule 2.1)."
        }
      }
    },
    "Line": {
      "type": "object",
      "properties": {
        "text": {
          "type": "string"
        },
        "offset": {
          "type": "number"
        }
      },
      "required": [
        "text",
        "offset"
      ]
    },
    "ListContext": {
      "type": "object",
      "properties": {
        "ordered": {
          "type": "boolean"
        }
      },
      "required": [
        "ordered"
      ]
    },
    "LoadOptions": {
      "type": "object",
      "properties": {
        "cwd": {
          "type": "string"
        },
        "configPath": {
          "type": "string",
          "description": "An explicit configuration file. Without it, the linter looks for `ste.config.json`."
        },
        "env": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          }
        }
      },
      "required": [
        "cwd"
      ]
    },
    "ProseBlock": {
      "type": "object",
      "properties": {
        "kind": {
          "enum": [
            "heading",
            "paragraph",
            "table-cell"
          ]
        },
        "lines": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Line"
          },
          "description": "The text lines of the block, without Markdown block syntax."
        },
        "list": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/ListContext"
            }
          ],
          "description": "The innermost list that contains the block, or null."
        },
        "quote": {
          "type": "boolean"
        },
        "headingDepth": {
          "type": "number",
          "description": "1 to 6 for a heading, 0 for other blocks."
        },
        "tableHeader": {
          "type": "boolean",
          "description": "True for the cells of a table header row."
        }
      },
      "required": [
        "kind",
        "lines",
        "list",
        "quote",
        "headingDepth",
        "tableHeader"
      ]
    },
    "ResolveOptions": {
      "type": "object",
      "properties": {
        "root": {
          "type": "string",
          "description": "The directory of the configuration file, or the working directory."
        },
        "configFile": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "cwd": {
          "type": "string",
          "description": "The working directory. `STE_DICTIONARY` is relative to it."
        },
        "env": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          }
        }
      },
      "required": [
        "root"
      ]
    },
    "ResolvedConfig": {
      "type": "object",
      "properties": {
        "root": {
          "type": "string",
          "description": "The directory that `include` and `ignore` are relative to."
        },
        "configFile": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The configuration file, or null when the linter uses the defaults."
        },
        "include": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "ignore": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "technicalNouns": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "technicalVerbs": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "properNouns": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "allowedWords": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "rules": {
          "type": "object",
          "properties": {
            "sentence-length": {
              "enum": [
                "error",
                "off",
                "warning"
              ]
            },
            "paragraph-length": {
              "enum": [
                "error",
                "off",
                "warning"
              ]
            },
            "modal-verb": {
              "enum": [
                "error",
                "off",
                "warning"
              ]
            },
            "semicolon": {
              "enum": [
                "error",
                "off",
                "warning"
              ]
            },
            "latin-abbreviation": {
              "enum": [
                "error",
                "off",
                "warning"
              ]
            },
            "about-quantity": {
              "enum": [
                "error",
                "off",
                "warning"
              ]
            },
            "word-list": {
              "enum": [
                "error",
                "off",
                "warning"
              ]
            },
            "gendered-pronoun": {
              "enum": [
                "error",
                "off",
                "warning"
              ]
            },
            "first-person": {
              "enum": [
                "error",
                "off",
                "warning"
              ]
            },
            "passive-instruction": {
              "enum": [
                "error",
                "off",
                "warning"
              ]
            },
            "noun-cluster": {
              "enum": [
                "error",
                "off",
                "warning"
              ]
            },
            "missing-subject": {
              "enum": [
                "error",
                "off",
                "warning"
              ]
            },
            "doc-subject": {
              "enum": [
                "error",
                "off",
                "warning"
              ]
            },
            "ing-verb": {
              "enum": [
                "error",
                "off",
                "warning"
              ]
            },
            "unknown-word": {
              "enum": [
                "error",
                "off",
                "warning"
              ]
            },
            "code-font": {
              "enum": [
                "error",
                "off",
                "warning"
              ]
            }
          },
          "description": "The rule settings from the configuration. A rule without a setting uses its default severity."
        },
        "wordList": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/WordListEntry"
          }
        },
        "limits": {
          "type": "object",
          "properties": {
            "instructionWords": {
              "type": "number",
              "description": "The maximum number of words in an instruction. Default: 20 (STE Rule 5.1)."
            },
            "descriptionWords": {
              "type": "number",
              "description": "The maximum number of words in a description. Default: 25 (STE Rule 6.3)."
            },
            "paragraphSentences": {
              "type": "number",
              "description": "The maximum number of sentences in a paragraph. Default: 6 (STE Rule 6.6)."
            },
            "nounClusterNouns": {
              "type": "number",
              "description": "The maximum number of nouns in a noun cluster. Default: 3 (STE Rule 2.1)."
            }
          },
          "required": [
            "instructionWords",
            "descriptionWords",
            "paragraphSentences",
            "nounClusterNouns"
          ]
        },
        "dictionaryPath": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The absolute path of the local dictionary, or null."
        },
        "dictionarySource": {
          "enum": [
            null,
            "config",
            "env"
          ],
          "description": "Where the dictionary path came from."
        }
      },
      "required": [
        "root",
        "configFile",
        "include",
        "ignore",
        "technicalNouns",
        "technicalVerbs",
        "properNouns",
        "allowedWords",
        "rules",
        "wordList",
        "limits",
        "dictionaryPath",
        "dictionarySource"
      ]
    },
    "RuleCount": {
      "type": "object",
      "properties": {
        "errors": {
          "type": "number"
        },
        "warnings": {
          "type": "number"
        }
      },
      "required": [
        "errors",
        "warnings"
      ]
    },
    "RuleSetting": {
      "enum": [
        "error",
        "off",
        "warning"
      ]
    },
    "Severity": {
      "enum": [
        "error",
        "warning"
      ]
    },
    "SteConfigFile": {
      "type": "object",
      "properties": {
        "$schema": {
          "type": "string"
        },
        "include": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "ignore": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "technicalNouns": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "technicalVerbs": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "properNouns": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "allowedWords": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "rules": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/RuleSetting"
          }
        },
        "wordList": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/WordListEntryConfig"
          }
        },
        "limits": {
          "$ref": "#/$defs/LimitsConfig"
        },
        "dictionaryPath": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        }
      }
    },
    "Summary": {
      "type": "object",
      "properties": {
        "files": {
          "type": "number",
          "description": "The number of files that the linter examined."
        },
        "filesWithFindings": {
          "type": "number"
        },
        "errors": {
          "type": "number"
        },
        "warnings": {
          "type": "number"
        },
        "byRule": {
          "type": "object",
          "properties": {
            "sentence-length": {
              "$ref": "#/$defs/RuleCount"
            },
            "paragraph-length": {
              "$ref": "#/$defs/RuleCount"
            },
            "modal-verb": {
              "$ref": "#/$defs/RuleCount"
            },
            "semicolon": {
              "$ref": "#/$defs/RuleCount"
            },
            "latin-abbreviation": {
              "$ref": "#/$defs/RuleCount"
            },
            "about-quantity": {
              "$ref": "#/$defs/RuleCount"
            },
            "word-list": {
              "$ref": "#/$defs/RuleCount"
            },
            "gendered-pronoun": {
              "$ref": "#/$defs/RuleCount"
            },
            "first-person": {
              "$ref": "#/$defs/RuleCount"
            },
            "passive-instruction": {
              "$ref": "#/$defs/RuleCount"
            },
            "noun-cluster": {
              "$ref": "#/$defs/RuleCount"
            },
            "missing-subject": {
              "$ref": "#/$defs/RuleCount"
            },
            "doc-subject": {
              "$ref": "#/$defs/RuleCount"
            },
            "ing-verb": {
              "$ref": "#/$defs/RuleCount"
            },
            "unknown-word": {
              "$ref": "#/$defs/RuleCount"
            },
            "code-font": {
              "$ref": "#/$defs/RuleCount"
            }
          },
          "description": "The counts of each rule that has findings, in the order of the rule list."
        }
      },
      "required": [
        "files",
        "filesWithFindings",
        "errors",
        "warnings",
        "byRule"
      ]
    },
    "Suppression": {
      "type": "object",
      "properties": {
        "start": {
          "type": "number"
        },
        "end": {
          "type": "number"
        },
        "rules": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              },
              "x-procedures-codec": "set"
            }
          ],
          "description": "The rule IDs, or null for all rules."
        }
      },
      "required": [
        "start",
        "end",
        "rules"
      ]
    },
    "TextVoice": {
      "type": "object",
      "properties": {
        "sentences": {
          "type": "number",
          "description": "The count of the sentences."
        },
        "passive": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "Each sentence in the passive voice, in the order of the text."
        },
        "toBe": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "Each sentence with a form of \"to be\", in the order of the text."
        }
      },
      "required": [
        "sentences",
        "passive",
        "toBe"
      ]
    },
    "WordListEntry": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "A short name of the entry. A configuration entry with the same ID changes this entry."
        },
        "match": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The words and phrases to find. The match ignores case."
        },
        "suggest": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "The words to write instead, as the message shows them. Null when the fix is to remove the word."
        },
        "note": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ],
          "description": "More help for the message, or null."
        },
        "severity": {
          "$ref": "#/$defs/Severity"
        },
        "verbOnly": {
          "type": "boolean",
          "description": "True when the word can be a noun too. Then the rule reports the word only when the words near it show a verb (\"Run the tests\", but not \"a test run\")."
        },
        "context": {
          "enum": [
            null,
            "reference"
          ],
          "description": "A special context: \"reference\" finds \"see\" only where it tells the reader to look at other text."
        },
        "failsFrom": {
          "type": "string",
          "description": "The first day (`YYYY-MM-DD`, UTC) on which a finding of this entry counts. Refer to `Rule.failsFrom`."
        }
      },
      "required": [
        "id",
        "match",
        "suggest",
        "note",
        "severity",
        "verbOnly",
        "context"
      ]
    },
    "WordListEntryConfig": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The ID of a default entry to change. A new entry gets the first word of `match` as its ID."
        },
        "match": {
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
        "suggest": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "note": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "string"
            }
          ]
        },
        "severity": {
          "enum": [
            "error",
            "off",
            "warning"
          ]
        },
        "verbOnly": {
          "type": "boolean"
        }
      }
    }
  },
  "procedures": [
    {
      "name": "baseConfig",
      "path": [
        "steLint",
        "baseConfig"
      ],
      "description": "This function applies the defaults to a configuration file. It reads no file and no environment variable, thus the result has no dictionary path.",
      "params": [
        "file",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "$ref": "#/$defs/SteConfigFile"
          },
          "options": {
            "$ref": "#/$defs/BaseConfigOptions"
          }
        },
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ResolvedConfig"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "extractCode",
      "path": [
        "steLint",
        "extractCode"
      ],
      "description": "This function extracts the prose of the source text of a TypeScript or JavaScript file. `path` gives the kind of file.",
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
        "$ref": "#/$defs/Extraction"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "fileKind",
      "path": [
        "steLint",
        "fileKind"
      ],
      "description": "The kind of a file, from its extension, or null when the linter cannot read it.",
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
        "enum": [
          null,
          "markdown",
          "mdx",
          "typescript"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "findConfigFile",
      "path": [
        "steLint",
        "findConfigFile"
      ],
      "description": "The first `ste.config.json` in `cwd` or one of its parent directories, or null.",
      "params": [
        "cwd"
      ],
      "input": {
        "type": "object",
        "properties": {
          "cwd": {
            "type": "string"
          }
        },
        "required": [
          "cwd"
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
        "refuse": "it searches the parent folders, which can be outside the root"
      }
    },
    {
      "name": "formatJson",
      "path": [
        "steLint",
        "formatJson"
      ],
      "description": "The findings and the summary as JSON.",
      "params": [
        "findings",
        "summary"
      ],
      "input": {
        "type": "object",
        "properties": {
          "findings": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Finding"
            }
          },
          "summary": {
            "$ref": "#/$defs/Summary"
          }
        },
        "required": [
          "findings",
          "summary"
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
      "name": "formatText",
      "path": [
        "steLint",
        "formatText"
      ],
      "description": "The findings as text: one group for each file, then a summary and the counts by rule.",
      "params": [
        "findings",
        "summary"
      ],
      "input": {
        "type": "object",
        "properties": {
          "findings": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Finding"
            }
          },
          "summary": {
            "$ref": "#/$defs/Summary"
          }
        },
        "required": [
          "findings",
          "summary"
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
      "name": "isRuleId",
      "path": [
        "steLint",
        "isRuleId"
      ],
      "params": [
        "value"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {
            "type": "string"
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
      "name": "lintText",
      "path": [
        "steLint",
        "lintText"
      ],
      "description": "The findings in `text`, with a new linter. To lint many files, make one `Linter` and use it again.",
      "params": [
        "text",
        "path",
        "config",
        "lexicon"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "path": {
            "type": "string"
          },
          "config": {
            "$ref": "#/$defs/ResolvedConfig"
          },
          "lexicon": {
            "type": "object",
            "properties": {
              "config": {
                "$ref": "#/$defs/ResolvedConfig"
              }
            },
            "required": [
              "config"
            ],
            "additionalProperties": false,
            "description": "The input of buildLexicon: the procedure makes the Lexicon with buildLexicon(config) before the call. It does not take buildLexicon.dictionary.",
            "x-procedures-construct": {
              "function": "buildLexicon",
              "params": [
                "config"
              ]
            }
          }
        },
        "required": [
          "text",
          "path",
          "config"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Finding"
        }
      },
      "omitted": [
        "lexicon.dictionary"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "loadConfig",
      "path": [
        "steLint",
        "loadConfig"
      ],
      "description": "This function reads the configuration file, if there is one, and resolves it.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/LoadOptions"
          }
        },
        "required": [
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ResolvedConfig"
      },
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "refuse": "its folders are fields of the input options, so the root cannot examine them"
      }
    },
    {
      "name": "loadDictionary",
      "path": [
        "steLint",
        "loadDictionary"
      ],
      "description": "This function reads a dictionary file.",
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
        "type": "object",
        "description": "A handle of a @mark1russell7/ste-lint#Dictionary. The procedure that opens it gives it, and handle.close closes it.",
        "properties": {
          "handle": {
            "type": "string",
            "minLength": 1,
            "description": "The id of the handle. The procedure that opens the object gives it."
          }
        },
        "required": [
          "handle"
        ],
        "additionalProperties": false,
        "x-procedures-handle": "@mark1russell7/ste-lint#Dictionary"
      },
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [
          "handles"
        ],
        "idempotent": true
      },
      "fsRoot": {
        "paths": [
          "path"
        ]
      }
    },
    {
      "name": "mergeWordList",
      "path": [
        "steLint",
        "mergeWordList"
      ],
      "description": "This function merges the default word list and the entries of the configuration. An entry with the ID (or the first `match` word) of a default entry changes that entry. The severity \"off\" removes the entry with that ID, and it removes the `match` words from all entries.",
      "params": [
        "defaults",
        "overrides"
      ],
      "input": {
        "type": "object",
        "properties": {
          "defaults": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/WordListEntry"
            }
          },
          "overrides": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/WordListEntryConfig"
            }
          }
        },
        "required": [
          "defaults",
          "overrides"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/WordListEntry"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseArgs",
      "path": [
        "steLint",
        "parseArgs"
      ],
      "description": "This function reads the command-line arguments.",
      "params": [
        "argv"
      ],
      "input": {
        "type": "object",
        "properties": {
          "argv": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "argv"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/CliOptions"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseDictionary",
      "path": [
        "steLint",
        "parseDictionary"
      ],
      "description": "This function makes a dictionary from parsed JSON. `source` is the file name for error messages.",
      "params": [
        "value",
        "source"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {},
          "source": {
            "type": "string"
          }
        },
        "required": [
          "value",
          "source"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "description": "A handle of a @mark1russell7/ste-lint#Dictionary. The procedure that opens it gives it, and handle.close closes it.",
        "properties": {
          "handle": {
            "type": "string",
            "minLength": 1,
            "description": "The id of the handle. The procedure that opens the object gives it."
          }
        },
        "required": [
          "handle"
        ],
        "additionalProperties": false,
        "x-procedures-handle": "@mark1russell7/ste-lint#Dictionary"
      },
      "effects": {
        "reads": [],
        "writes": [
          "handles"
        ]
      }
    },
    {
      "name": "resolveConfig",
      "path": [
        "steLint",
        "resolveConfig"
      ],
      "description": "This function applies the defaults and the environment to a configuration file.",
      "params": [
        "file",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "$ref": "#/$defs/SteConfigFile"
          },
          "options": {
            "$ref": "#/$defs/ResolveOptions"
          }
        },
        "required": [
          "file",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ResolvedConfig"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "summarize",
      "path": [
        "steLint",
        "summarize"
      ],
      "description": "This function counts the findings, by severity and by rule.",
      "params": [
        "findings",
        "files"
      ],
      "input": {
        "type": "object",
        "properties": {
          "findings": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Finding"
            }
          },
          "files": {
            "type": "number"
          }
        },
        "required": [
          "findings",
          "files"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Summary"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "textVoice",
      "path": [
        "steLint",
        "textVoice"
      ],
      "description": "This function gives the voice of a Markdown text. It reads no file and changes nothing.",
      "params": [
        "text",
        "linter"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string",
            "description": "The Markdown text. For a page of HTML, give its words, with an empty line after each block."
          },
          "linter": {
            "type": "object",
            "description": "The linter that divides the text into sentences. The default has no project words. A handle of a @mark1russell7/ste-lint#ProseLinter. The procedure that opens it gives it, and handle.close closes it.",
            "properties": {
              "handle": {
                "type": "string",
                "minLength": 1,
                "description": "The id of the handle. The procedure that opens the object gives it."
              }
            },
            "required": [
              "handle"
            ],
            "additionalProperties": false,
            "x-procedures-handle": "@mark1russell7/ste-lint#ProseLinter"
          }
        },
        "required": [
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/TextVoice"
      },
      "effects": {
        "reads": [
          "handles"
        ],
        "writes": []
      }
    },
    {
      "name": "validateConfig",
      "path": [
        "steLint",
        "validateConfig"
      ],
      "description": "This function makes sure that `value` is a valid configuration. It throws a `ConfigError` that lists all problems.",
      "params": [
        "value",
        "source"
      ],
      "input": {
        "type": "object",
        "properties": {
          "value": {},
          "source": {
            "type": "string"
          }
        },
        "required": [
          "value",
          "source"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SteConfigFile"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "buildLexicon",
      "reason": "output-not-json",
      "detail": "glossaryPhrases: an instance of the class PhraseMatcher"
    },
    {
      "name": "getRule",
      "reason": "output-not-json",
      "detail": "an object with the method check"
    },
    {
      "name": "runCli",
      "reason": "function-parameter",
      "detail": "io.stdout: (text: string) => void"
    }
  ],
  "others": {
    "classes": [
      "ConfigError",
      "Dictionary",
      "DictionaryError",
      "Linter",
      "ProseLinter"
    ],
    "values": 11,
    "types": 23
  }
};
