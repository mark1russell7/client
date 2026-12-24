// The manifest of @mark1russell7/conventions 0.69.1, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/conventions",
  "version": "0.69.1",
  "entry": ".",
  "namespace": [
    "conventions"
  ],
  "$defs": {
    "Advisory": {
      "type": "object",
      "properties": {
        "file": {
          "type": "string",
          "description": "The name of the workflow file, for example `ci.yml`."
        },
        "job": {
          "type": "string"
        },
        "until": {
          "type": "string",
          "description": "The last day of the exception (`YYYY-MM-DD`)."
        },
        "reason": {
          "type": "string"
        }
      },
      "required": [
        "file",
        "job",
        "until",
        "reason"
      ]
    },
    "AllowedHit": {
      "type": "object",
      "properties": {
        "repo": {
          "type": "string",
          "description": "The name of the repository, with no owner. A value `owner/name` is also correct. Case is not significant."
        },
        "path": {
          "type": "string",
          "description": "The path of the file from the root of the repository, with `/`."
        },
        "name": {
          "type": "string",
          "description": "The id of the permitted name. With no id, each name of the list is permitted in the file."
        },
        "why": {
          "type": "string",
          "description": "The reason of the person."
        }
      },
      "required": [
        "repo",
        "path",
        "why"
      ]
    },
    "Break": {
      "type": "object",
      "properties": {
        "file": {
          "type": "string",
          "description": "The file, relative to the root, with `/`."
        },
        "line": {
          "type": "number",
          "description": "The line in the file, from 1."
        },
        "message": {
          "type": "string"
        },
        "fix": {
          "type": "string",
          "description": "A fix for this break. The fix of the rule applies when this field is missing."
        },
        "edits": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Edit"
          },
          "description": "The changes of files that fix this break, for `conventions fix`. A break with no edits needs a person."
        }
      },
      "required": [
        "file",
        "message"
      ]
    },
    "CheckResult": {
      "type": "object",
      "properties": {
        "rules": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RuleResult"
          }
        },
        "failed": {
          "type": "boolean",
          "description": "True when a rule has a break or an error."
        }
      },
      "required": [
        "rules",
        "failed"
      ]
    },
    "ConsoleGate": {
      "type": "object",
      "properties": {
        "fails": {
          "type": "boolean",
          "description": "True when the calls fail the check."
        },
        "why": {
          "type": "string",
          "description": "The reason, in words for the owner of the repository."
        },
        "summary": {
          "type": "boolean",
          "description": "True when the reason is a problem of the options or the baseline, so the check gives it as a break of `package.json`."
        }
      },
      "required": [
        "fails",
        "why",
        "summary"
      ]
    },
    "ConsoleKind": {
      "enum": [
        "diagnostic",
        "output"
      ]
    },
    "ConventionsConfig": {
      "type": "object",
      "properties": {
        "packages": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The globs of the package folders. The default is the globs of the workspace."
        },
        "rules": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/RuleConfig"
          },
          "description": "The configuration of each rule, by its id."
        }
      },
      "required": [
        "rules"
      ]
    },
    "Edit": {
      "type": "object",
      "properties": {
        "file": {
          "type": "string",
          "description": "The file, relative to the root, with `/`."
        },
        "before": {
          "type": "string",
          "description": "The whole text of the file before the change. An empty text makes a file that does not exist."
        },
        "after": {
          "type": "string",
          "description": "The whole text of the file after the change."
        }
      },
      "required": [
        "file",
        "before",
        "after"
      ]
    },
    "ExpressionValue": {
      "type": "object",
      "properties": {
        "parts": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RunPart"
          },
          "x-procedures-codec": "set"
        },
        "truthy": {
          "type": "boolean"
        },
        "text": {
          "type": "string",
          "description": "The text of a value that the reader knows, for `==` and `!=`."
        }
      },
      "required": [
        "parts"
      ]
    },
    "FixResult": {
      "type": "object",
      "properties": {
        "changed": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The files that the edits changed, relative to the root, with `/`, in the order of the first change."
        },
        "passes": {
          "type": "number",
          "description": "The number of checks."
        },
        "result": {
          "$ref": "#/$defs/CheckResult",
          "description": "The result of the last check, after the edits."
        }
      },
      "required": [
        "changed",
        "passes",
        "result"
      ]
    },
    "FunctionShape": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "line": {
          "type": "number"
        },
        "tokens": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "required": [
        "name",
        "line",
        "tokens"
      ]
    },
    "HiddenFailure": {
      "type": "object",
      "properties": {
        "job": {
          "type": "string",
          "description": "The id of the job."
        },
        "line": {
          "type": "number",
          "description": "The line, from 1."
        },
        "kind": {
          "enum": [
            "job",
            "or",
            "step"
          ],
          "description": "The key `continue-on-error` of the job (`job`) or of a test step (`step`), or a test command with `||` (`or`)."
        },
        "value": {
          "type": "string",
          "description": "The value of `continue-on-error`, or the text of the command."
        }
      },
      "required": [
        "job",
        "line",
        "kind",
        "value"
      ]
    },
    "Home": {
      "type": "object",
      "properties": {
        "area": {
          "type": "string",
          "description": "The id of the area, in kebab case of lower-case letters and digits, for example `3d-stages`."
        },
        "title": {
          "type": "string",
          "description": "The area in a few plain words."
        },
        "covers": {
          "type": "string",
          "description": "The code that belongs in the home."
        },
        "packages": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The packages of the home. A planned home has no package yet."
        },
        "repo": {
          "type": "string",
          "description": "The repository of the home, as owner/name. The rules of the homes take the name under each owner of `OWNERS`, so a move between the owners does not wait on this field."
        },
        "alsoIn": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The other repositories that hold code of the home while it moves, as owner/name: the source or the target of the move. The rule home-package does not break in them. Remove an entry when the move ends."
        },
        "pending": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The package names of the home that are not on npm yet. A name of a published or unpublished home is also in `packages`. A planned home has no packages, so its names here are the planned names. The function `npmDrift` reads each name of the map on npm."
        },
        "state": {
          "$ref": "#/$defs/HomeState",
          "description": "The state of the home."
        },
        "words": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "More words that find the area in a search."
        },
        "signatures": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the functions that only the home has: each is a regular expression of a whole name, for example `median(Of)?`. The rule home-package of conventions breaks on a new function with such a name in another repository. Names that many areas use (for example `parse` or `record`) are not signatures: they give false breaks."
        },
        "modules": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The modules that only the home imports at run time, for example `node:sqlite`. The rule home-module of conventions breaks on a value import of such a module in another repository. An `import type` does not break."
        },
        "note": {
          "type": "string",
          "description": "A note: the code that goes to another home, or a known split."
        }
      },
      "required": [
        "area",
        "title",
        "covers",
        "packages",
        "repo",
        "state",
        "words"
      ]
    },
    "HomeModule": {
      "type": "object",
      "properties": {
        "home": {
          "$ref": "#/$defs/Home"
        },
        "specifier": {
          "type": "string"
        }
      },
      "required": [
        "home",
        "specifier"
      ]
    },
    "HomeShape": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "pkg": {
          "type": "string"
        },
        "home": {
          "$ref": "#/$defs/Home"
        },
        "tokens": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "required": [
        "name",
        "pkg",
        "home",
        "tokens"
      ]
    },
    "HomeState": {
      "enum": [
        "none",
        "planned",
        "published",
        "unpublished"
      ]
    },
    "JobPeak": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "line": {
          "type": "number"
        },
        "jobs": {
          "type": "number"
        },
        "runs": {
          "type": "number"
        },
        "slots": {
          "type": "number",
          "description": "The `slots` of a step `give-way` in a job that the job needs, when the step holds its runs. Else undefined."
        },
        "known": {
          "type": "boolean",
          "description": "False when the reader could not count the jobs: a call of an unknown workflow counts 1."
        }
      },
      "required": [
        "id",
        "line",
        "jobs",
        "runs",
        "known"
      ]
    },
    "KnownPackage": {
      "type": "object",
      "properties": {
        "key": {
          "type": "string"
        },
        "item": {
          "type": "string"
        }
      },
      "required": [
        "key",
        "item"
      ]
    },
    "LinePlace": {
      "type": "object",
      "properties": {
        "repo": {
          "type": "string",
          "description": "The repository: `owner/name` or `name`."
        },
        "path": {
          "type": "string",
          "description": "The path of the file from the root of the repository."
        }
      }
    },
    "ModuleUse": {
      "type": "object",
      "properties": {
        "specifier": {
          "type": "string"
        },
        "line": {
          "type": "number"
        }
      },
      "required": [
        "specifier",
        "line"
      ]
    },
    "NameHit": {
      "type": "object",
      "properties": {
        "name": {
          "type": "number",
          "description": "The index of the name in the list, from 1."
        },
        "rule": {
          "$ref": "#/$defs/NameRule",
          "description": "The entry of the name. A break does not show it."
        },
        "index": {
          "type": "number",
          "description": "The position of the match in the text, from 0."
        }
      },
      "required": [
        "name",
        "rule",
        "index"
      ]
    },
    "NameRule": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "description": "The short name of the entry. An entry of `allow` refers to it. The check does not show it."
        },
        "project": {
          "type": "string",
          "description": "The private project of the name, as a note for persons. The check does not read it."
        },
        "seeds": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The fixed texts of the name, with case. A line that has no seed of the list is no hit. A seed is a fast filter, so each text that a pattern or the word finds must contain a seed."
        },
        "patterns": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The regular expressions of the name, with no flags. A match in a line or in a path is a hit."
        },
        "word": {
          "type": "string",
          "description": "A word that is also a common word. A match of the whole word is a hit only in a sentence about the project. The word in code, in a title or before a noun is no hit."
        },
        "commonAfter": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The lower-case words that make the word a common word when they come next, for example `corp` after `Acme`."
        }
      },
      "required": [
        "id",
        "project",
        "seeds",
        "patterns"
      ]
    },
    "NpmDrift": {
      "type": "object",
      "properties": {
        "area": {
          "type": "string"
        },
        "kind": {
          "$ref": "#/$defs/NpmDriftKind"
        },
        "name": {
          "type": "string"
        },
        "text": {
          "type": "string"
        }
      },
      "required": [
        "area",
        "kind",
        "text"
      ]
    },
    "NpmDriftKind": {
      "enum": [
        "missing",
        "no-read",
        "stale-pending",
        "stale-state",
        "unnamed"
      ]
    },
    "NpmPresence": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "error": {
              "type": "string"
            }
          },
          "required": [
            "error"
          ]
        },
        {
          "type": "object",
          "properties": {
            "onNpm": {
              "type": "boolean"
            }
          },
          "required": [
            "onNpm"
          ]
        }
      ]
    },
    "OptionValue": {
      "anyOf": [
        {
          "type": "boolean"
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
            "type": "string"
          }
        }
      ]
    },
    "Owner": {
      "type": "object",
      "properties": {
        "login": {
          "type": "string",
          "description": "The login of the account."
        },
        "kind": {
          "enum": [
            "organization",
            "user"
          ],
          "description": "The kind of the account. The path `users/<login>/repos` of the API lists the repositories of both kinds."
        },
        "plan": {
          "enum": [
            "pro",
            "team"
          ],
          "description": "The plan of the account."
        },
        "jobs": {
          "type": "number",
          "description": "The concurrent jobs of the plan: 40 for GitHub Pro, 60 for an organization on GitHub Team."
        },
        "macos": {
          "type": "number",
          "description": "The concurrent macOS jobs of the plan."
        }
      },
      "required": [
        "login",
        "kind",
        "plan",
        "jobs",
        "macos"
      ]
    },
    "PackageInfo": {
      "type": "object",
      "properties": {
        "folder": {
          "type": "string",
          "description": "The folder, relative to the root, with `/`. The root is `\"\"`."
        },
        "dir": {
          "type": "string",
          "description": "The absolute path of the folder."
        },
        "file": {
          "type": "string",
          "description": "The path of the `package.json` file, relative to the root, with `/`."
        },
        "text": {
          "type": "string",
          "description": "The text of the `package.json` file."
        },
        "manifest": {
          "type": "object",
          "properties": {},
          "additionalProperties": {}
        }
      },
      "required": [
        "folder",
        "dir",
        "file",
        "text",
        "manifest"
      ]
    },
    "PagesCall": {
      "type": "object",
      "properties": {
        "line": {
          "type": "number"
        },
        "deploys": {
          "type": "boolean"
        }
      },
      "required": [
        "line",
        "deploys"
      ]
    },
    "ParsedConcurrency": {
      "type": "object",
      "properties": {
        "group": {
          "type": "string",
          "description": "The group, as text. An expression stays as it is, so two runs share the group when it gives the same text for both."
        },
        "cancelInProgress": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "type": "string"
            }
          ],
          "description": "The value of `cancel-in-progress`: true, false, or the text of an expression. No key is false, as GitHub reads it."
        }
      },
      "required": [
        "group",
        "cancelInProgress"
      ]
    },
    "ParsedJob": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "line": {
          "type": "number",
          "description": "The line (from 1) of the id of the job."
        },
        "lines": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "The line of each key of the job, two keys deep."
        },
        "name": {
          "type": "string",
          "description": "The value of `name`, or the id. The Actions API names each run of a matrix job by this text and its matrix values."
        },
        "maxParallel": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The `strategy.max-parallel` of the job: a number, or null when the job has none or an expression gives it. GitHub then runs the jobs of the matrix with no limit of the file."
        },
        "matrixJobs": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The count of the jobs of `strategy.matrix`, as GitHub expands it. It is the product of the lists, less the combinations of `exclude`. Each entry of `include` that adds to no combination adds one job. A job with no matrix gives 1. The value is null when an expression gives the matrix or a part of it, or the product is above {@link MATRIX_EXPAND_MAX}."
        },
        "concurrency": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/ParsedConcurrency"
            }
          ],
          "description": "The `concurrency` of the job, or null when the job has none."
        },
        "if": {
          "type": "string",
          "description": "The condition of the job (`if`), or an empty text."
        },
        "needs": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "uses": {
          "type": "string",
          "description": "The workflow that the job calls (`uses`), with no pin, or an empty text."
        },
        "with": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The inputs of the workflow that the job calls (`with`), each as text. An expression stays as it is. A job with no inputs has an empty map."
        },
        "permissions": {
          "$ref": "#/$defs/WorkflowPermissions"
        },
        "secrets": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The secrets that the job and its steps read. The name `inherit` is `secrets: inherit`, and `*` is the whole context."
        },
        "steps": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ParsedStep"
          }
        },
        "defaultDirectory": {
          "type": "string",
          "description": "The folder of `defaults.run.working-directory` of the job, else of the workflow, or an empty text. The steps `run` start in it. A step `uses` does not: an action takes its folder from its own input."
        }
      },
      "required": [
        "id",
        "line",
        "lines",
        "name",
        "maxParallel",
        "matrixJobs",
        "concurrency",
        "if",
        "needs",
        "uses",
        "with",
        "permissions",
        "secrets",
        "steps",
        "defaultDirectory"
      ]
    },
    "ParsedStep": {
      "type": "object",
      "properties": {
        "label": {
          "type": "string",
          "description": "The name of the step, or else its action, its first command or its id, as in {@link WorkflowStep}."
        },
        "if": {
          "type": "string",
          "description": "The condition of the step (`if`), or an empty text."
        },
        "uses": {
          "type": "string",
          "description": "The action of the step (`uses`), with no pin, or an empty text."
        },
        "secrets": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The secrets that the expressions of the step read. The name `*` is the whole context, as in `toJSON(secrets)`."
        },
        "with": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The inputs of the action of the step (`with`), each as text. An expression stays as it is. A step with no inputs has an empty map."
        },
        "run": {
          "type": "string",
          "description": "The shell script of the step (`run`), or an empty text."
        },
        "line": {
          "type": "number",
          "description": "The line (from 1) of the first key of the step. A rule gives the line of a break of the step from it."
        }
      },
      "required": [
        "label",
        "if",
        "uses",
        "secrets",
        "with",
        "run",
        "line"
      ]
    },
    "ParsedWorkflow": {
      "type": "object",
      "properties": {
        "file": {
          "type": "string",
          "description": "The file name, for example `ci.yml`."
        },
        "name": {
          "type": "string",
          "description": "The value of `name`, or the file name."
        },
        "triggers": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The events of `on`, in the order of the file."
        },
        "filters": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "object",
            "properties": {
              "paths": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              },
              "paths-ignore": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              },
              "branches": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              },
              "branches-ignore": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              },
              "tags": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              },
              "tags-ignore": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            }
          },
          "description": "The filters of each event that has one. The keys are `paths`, `paths-ignore`, `branches`, `branches-ignore`, `tags` and `tags-ignore`, each with its patterns in the order of the file. An event with no filter is not a key."
        },
        "permissions": {
          "$ref": "#/$defs/WorkflowPermissions"
        },
        "concurrency": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "$ref": "#/$defs/ParsedConcurrency"
            }
          ],
          "description": "The `concurrency` at the top of the file, or null when the file has none."
        },
        "secrets": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The secrets that each part of the file reads, with each job."
        },
        "jobs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/ParsedJob"
          }
        },
        "lines": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "The line of each key at the top of the file, two keys deep: `jobs`, `on.push`. A file with a fault gives none."
        },
        "faults": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/YamlFault"
          },
          "description": "The faults of the file. GitHub starts no job of a file that does not parse, so a file with a fault gives no trigger and no job. A gate fails on each fault. The reader also refuses two documents in one file. It refuses a version of YAML that is not 1.2, because YAML 1.1 reads the key `on` as `true`."
        }
      },
      "required": [
        "file",
        "name",
        "triggers",
        "filters",
        "permissions",
        "concurrency",
        "secrets",
        "jobs",
        "lines",
        "faults"
      ]
    },
    "PathFilter": {
      "type": "object",
      "properties": {
        "line": {
          "type": "number"
        },
        "trigger": {
          "type": "string"
        },
        "key": {
          "type": "string"
        }
      },
      "required": [
        "line",
        "trigger",
        "key"
      ]
    },
    "PeakOptions": {
      "type": "object",
      "properties": {
        "burst": {
          "type": "number",
          "description": "The runs of pull requests that start in a busy minute. It is also the runs of `push` when `pushBurst` is not given."
        },
        "pushBurst": {
          "type": "number",
          "description": "The runs of `push` (a burst of merges) that start in a busy minute. The default is `burst`."
        },
        "called": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "The jobs of each run of a called workflow of another repository, by its file name (`reusable-ci.yml`)."
        },
        "runs": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "number"
          },
          "description": "The measured runs at one time of a workflow and a class, by `<file>@<class>` (`lab.yml@pull`). They replace the burst."
        }
      },
      "required": [
        "burst",
        "called"
      ]
    },
    "PortHit": {
      "type": "object",
      "properties": {
        "line": {
          "type": "number",
          "description": "The line, from 1."
        },
        "shape": {
          "type": "string",
          "description": "The name of the shape, from `PORT_SHAPES`."
        }
      },
      "required": [
        "line",
        "shape"
      ]
    },
    "PrePushArgs": {
      "type": "object",
      "properties": {
        "remote": {
          "type": "string",
          "description": "The name of the remote. A check in CI (`base`) uses `origin`."
        },
        "url": {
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
        "remote"
      ]
    },
    "PrivateNameList": {
      "type": "object",
      "properties": {
        "names": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/NameRule"
          }
        },
        "allow": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/AllowedHit"
          }
        }
      },
      "required": [
        "names",
        "allow"
      ]
    },
    "PrivatePattern": {
      "type": "object",
      "properties": {
        "source": {
          "type": "string",
          "description": "The regular expression, as text. The check uses it with the flag `g`, and case is significant."
        },
        "line": {
          "type": "number",
          "description": "The line of the pattern in its source, from 1."
        },
        "label": {
          "type": "string",
          "description": "The name of the source in a break: `CONVENTIONS_PRIVATE_PATTERNS`."
        }
      },
      "required": [
        "source",
        "line",
        "label"
      ]
    },
    "PrivateSources": {
      "type": "object",
      "properties": {
        "names": {
          "$ref": "#/$defs/PrivateNameList",
          "description": "The private name list, from `parsePrivateNames`."
        },
        "patterns": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/PrivatePattern"
          },
          "description": "The private patterns, from `privatePatterns`."
        }
      }
    },
    "RawLoop": {
      "type": "object",
      "properties": {
        "line": {
          "type": "number",
          "description": "The line, from 1."
        },
        "kind": {
          "$ref": "#/$defs/RawLoopKind"
        }
      },
      "required": [
        "line",
        "kind"
      ]
    },
    "RawLoopKind": {
      "enum": [
        "await-timer",
        "interval",
        "timeout-again"
      ]
    },
    "RepoRef": {
      "type": "object",
      "properties": {
        "owner": {
          "type": "string",
          "description": "The login of the owner."
        },
        "name": {
          "type": "string",
          "description": "The name of the repository."
        }
      },
      "required": [
        "owner",
        "name"
      ]
    },
    "RetiredFile": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string",
          "description": "The path of the file from the root of a repository."
        },
        "since": {
          "type": "string",
          "description": "The day on which the template stopped giving the file (`YYYY-MM-DD`)."
        },
        "reason": {
          "type": "string",
          "description": "Why the template stopped giving the file."
        }
      },
      "required": [
        "path",
        "since",
        "reason"
      ]
    },
    "RuleConfig": {
      "type": "object",
      "properties": {
        "off": {
          "type": "string",
          "description": "The reason why the rule is off. The rule is on when this field is missing."
        },
        "ignore": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The globs of files that the rule does not report."
        },
        "generated": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The globs of build output that the rule does not report, for example `dist/**`. A build makes these files from source that the rules examine, so a file that the change adds is also not reported."
        },
        "reason": {
          "type": "string",
          "description": "The reason of `ignore`, of `generated` or of the changed options."
        },
        "options": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/OptionValue"
          },
          "description": "The options of the rule, with the defaults."
        }
      },
      "required": [
        "ignore",
        "options"
      ]
    },
    "RuleResult": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "title": {
          "type": "string"
        },
        "fix": {
          "type": "string"
        },
        "status": {
          "enum": [
            "break",
            "error",
            "off",
            "pass",
            "skipped",
            "warn"
          ],
          "description": "`pass`: no break. `break`: one or more breaks. `warn`: one or more breaks before the day `failsFrom` of the rule, so the check passes. `off`: the configuration turns the rule off. `skipped`: the rule did not start. `error`: the rule threw."
        },
        "breaks": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Break"
          }
        },
        "ignored": {
          "type": "number",
          "description": "The number of breaks in the files of `ignore`."
        },
        "note": {
          "type": "string",
          "description": "The reason of `off`, of `ignore`, of `skipped`, or the message of `error`."
        },
        "noRead": {
          "type": "string",
          "description": "The reason why the rule did not read a part of its cases (`Rule.noRead`). The output then shows \"no read\" with the status, so the part does not show as a pass. The status does not change."
        }
      },
      "required": [
        "id",
        "title",
        "fix",
        "status",
        "breaks",
        "ignored"
      ]
    },
    "RunPart": {
      "enum": [
        "commit",
        "input",
        "other",
        "ref",
        "run"
      ]
    },
    "SecurityCaller": {
      "type": "object",
      "properties": {
        "line": {
          "type": "number"
        },
        "id": {
          "type": "string"
        }
      },
      "required": [
        "line",
        "id"
      ]
    },
    "SummaryJob": {
      "type": "object",
      "properties": {
        "jobIndent": {
          "type": "string"
        },
        "unit": {
          "type": "string"
        },
        "id": {
          "type": "string"
        },
        "name": {
          "type": "string"
        },
        "needs": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "allow": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "grouped": {
          "type": "boolean",
          "description": "True when the workflow has its own `concurrency`, so the job needs no group of its own."
        },
        "commit": {
          "type": "string"
        }
      },
      "required": [
        "jobIndent",
        "unit",
        "id",
        "name",
        "needs",
        "allow",
        "grouped",
        "commit"
      ]
    },
    "TextBreakOptions": {
      "type": "object",
      "properties": {
        "allow": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "More user names that do not identify a person, after `DEFAULT_ALLOWED`."
        },
        "patterns": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "Public regular expressions, from the option `patterns`. A break of a public pattern shows the text."
        },
        "rootPackage": {
          "type": "boolean",
          "description": "The value `true` tells that the text is the root `package.json`. Then the reason of an exception can quote a home folder, and the line that names a public pattern is no break. A private pattern still counts there."
        },
        "homes": {
          "type": "boolean",
          "description": "The value `false` turns off the breaks of home folders. The default is `true`."
        },
        "firstLine": {
          "type": "number",
          "description": "The line of the first line of the text, from 1. The default is 1."
        },
        "repo": {
          "type": "string",
          "description": "The repository of the text, `owner/name`. The list `allow` of the private name list uses it."
        },
        "path": {
          "type": "string",
          "description": "The path of the file of the text, from the root of the repository. The list `allow` of the private name list uses it."
        },
        "isPath": {
          "type": "boolean",
          "description": "The value `true` tells that the text is a path of a file. Then only the patterns of the private name list apply."
        }
      }
    },
    "Workflow": {
      "type": "object",
      "properties": {
        "file": {
          "type": "string",
          "description": "The file name, for example `reusable-pages.yml`."
        },
        "kind": {
          "const": "action",
          "description": "The value `action` marks a composite action of {@link readAction}. A workflow has no value here."
        },
        "name": {
          "type": "string",
          "description": "The value of `name`."
        },
        "summary": {
          "type": "string",
          "description": "The first lines of the comment at the top of the file."
        },
        "inputs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/WorkflowInput"
          }
        },
        "jobs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/WorkflowJob"
          }
        }
      },
      "required": [
        "file",
        "name",
        "summary",
        "inputs",
        "jobs"
      ]
    },
    "WorkflowInput": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "type": {
          "type": "string"
        },
        "description": {
          "type": "string"
        },
        "default": {
          "type": "string",
          "description": "The default value, as YAML text. An empty text is no default."
        },
        "required": {
          "type": "boolean"
        }
      },
      "required": [
        "name",
        "type",
        "description",
        "default",
        "required"
      ]
    },
    "WorkflowJob": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "if": {
          "type": "string"
        },
        "needs": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "steps": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/WorkflowStep"
          }
        }
      },
      "required": [
        "id",
        "if",
        "needs",
        "steps"
      ]
    },
    "WorkflowPeak": {
      "type": "object",
      "properties": {
        "file": {
          "type": "string"
        },
        "peak": {
          "type": "number"
        },
        "classes": {
          "type": "object",
          "properties": {
            "push": {
              "type": "object",
              "properties": {
                "event": {
                  "type": "string"
                },
                "peak": {
                  "type": "number"
                },
                "jobs": {
                  "type": "array",
                  "items": {
                    "$ref": "#/$defs/JobPeak"
                  }
                },
                "measured": {
                  "type": "number"
                }
              },
              "required": [
                "event",
                "peak",
                "jobs"
              ]
            },
            "pull": {
              "type": "object",
              "properties": {
                "event": {
                  "type": "string"
                },
                "peak": {
                  "type": "number"
                },
                "jobs": {
                  "type": "array",
                  "items": {
                    "$ref": "#/$defs/JobPeak"
                  }
                },
                "measured": {
                  "type": "number"
                }
              },
              "required": [
                "event",
                "peak",
                "jobs"
              ]
            },
            "other": {
              "type": "object",
              "properties": {
                "event": {
                  "type": "string"
                },
                "peak": {
                  "type": "number"
                },
                "jobs": {
                  "type": "array",
                  "items": {
                    "$ref": "#/$defs/JobPeak"
                  }
                },
                "measured": {
                  "type": "number"
                }
              },
              "required": [
                "event",
                "peak",
                "jobs"
              ]
            }
          },
          "description": "The peak of each class of events. The peak of the workflow is their sum."
        }
      },
      "required": [
        "file",
        "peak",
        "classes"
      ]
    },
    "WorkflowPermissions": {
      "anyOf": [
        {
          "type": "null"
        },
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
      ]
    },
    "WorkflowStep": {
      "type": "object",
      "properties": {
        "label": {
          "type": "string",
          "description": "The name of the step, or else its action, its id or its first command."
        },
        "if": {
          "type": "string",
          "description": "The condition of the step (`if`), or an empty text."
        },
        "uses": {
          "type": "string",
          "description": "The action of the step (`uses`), with no pin, or an empty text."
        }
      },
      "required": [
        "label",
        "if",
        "uses"
      ]
    },
    "YamlFault": {
      "type": "object",
      "properties": {
        "line": {
          "type": "number"
        },
        "column": {
          "type": "number"
        },
        "message": {
          "type": "string"
        }
      },
      "required": [
        "line",
        "column",
        "message"
      ]
    }
  },
  "procedures": [
    {
      "name": "addReleaseMode",
      "path": [
        "conventions",
        "addReleaseMode"
      ],
      "description": "This function gives the release.yml with four changes. The job `version` (pinned to the commit of its build job) comes before the job publish. The jobs publish and tag get the condition of the mode. The path filter of `on.push` gets `.changeset/*.md`. The condition of the job version reads the output drift of the build (addDrift). For a form that it does not know, it gives a reason and the text as it is. A file that has all three already does not change.",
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
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "reason": {
            "type": "string"
          }
        },
        "required": [
          "text"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "addSummaryJob",
      "path": [
        "conventions",
        "addSummaryJob"
      ],
      "description": "This function adds a summary job `<Name> OK` with the action gate-summary at the end of the jobs. It needs each job. A job with its own `if`, and each job that needs one, can be skipped. The function gives the new text, or the reason why a person must add the job.",
      "params": [
        "text",
        "file",
        "commit"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "file": {
            "type": "string"
          },
          "commit": {
            "type": "string"
          }
        },
        "required": [
          "text",
          "file"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "reason": {
                "type": "string"
              }
            },
            "required": [
              "reason"
            ]
          },
          {
            "type": "object",
            "properties": {
              "text": {
                "type": "string"
              }
            },
            "required": [
              "text"
            ]
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "annotations",
      "path": [
        "conventions",
        "annotations"
      ],
      "description": "This function gives an `::error` workflow command for each break, so that GitHub shows each break on its line in the pull request. A break of a rule that only warns gives a `::warning` command. A rule with no read of a part gives a `::warning` command with the reason.",
      "params": [
        "result"
      ],
      "input": {
        "type": "object",
        "properties": {
          "result": {
            "$ref": "#/$defs/CheckResult"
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
      "name": "applyKnown",
      "path": [
        "conventions",
        "applyKnown"
      ],
      "description": "This function applies the ratchet. It takes the breaks of each package (`byPackage`, by the key of the package, with the packages that pass and have no breaks) and the option `known`. It drops the breaks of each known package. It adds a break for each known package that passes and for each known package that the repository does not have.",
      "params": [
        "ruleId",
        "options",
        "rootText",
        "byPackage"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ruleId": {
            "type": "string"
          },
          "options": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/OptionValue"
            }
          },
          "rootText": {
            "type": "string"
          },
          "byPackage": {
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
                    "$ref": "#/$defs/Break"
                  }
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map"
          }
        },
        "required": [
          "ruleId",
          "options",
          "rootText",
          "byPackage"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Break"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "authorOf",
      "path": [
        "conventions",
        "authorOf"
      ],
      "description": "This function gives the name of the author of a manifest: the string before `<` or `(`, or the field `name`.",
      "params": [
        "author"
      ],
      "input": {
        "type": "object",
        "properties": {
          "author": {}
        },
        "required": [
          "author"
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
      "name": "blockHash",
      "path": [
        "conventions",
        "blockHash"
      ],
      "description": "This function gives the SHA-256 of the lines of a block: the lines with LF line ends, and a last LF.",
      "params": [
        "body"
      ],
      "input": {
        "type": "object",
        "properties": {
          "body": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "body"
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
      "name": "calledJobs",
      "path": [
        "conventions",
        "calledJobs"
      ],
      "description": "This function reads the options `called` and `runs`: a list of `<key>=<count>`. A pair that does not parse is left out.",
      "params": [
        "values"
      ],
      "input": {
        "type": "object",
        "properties": {
          "values": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "values"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "number"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "callsReleaseBuild",
      "path": [
        "conventions",
        "callsReleaseBuild"
      ],
      "description": "This function tells if a release.yml calls the build of the template at a commit. A file of the template itself calls `./`.",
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
        "type": "boolean"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "callsSharedCi",
      "path": [
        "conventions",
        "callsSharedCi"
      ],
      "description": "This function tells if a job of a workflow text uses the shared CI of the template.",
      "params": [
        "file",
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "type": "string"
          },
          "text": {
            "type": "string"
          }
        },
        "required": [
          "file",
          "text"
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
      "name": "changelogSection",
      "path": [
        "conventions",
        "changelogSection"
      ],
      "description": "This function gives the text of the section of a version in a changelog, or undefined.",
      "params": [
        "markdown",
        "version",
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "markdown": {
            "type": "string"
          },
          "version": {
            "type": "string"
          },
          "name": {
            "type": "string"
          }
        },
        "required": [
          "markdown",
          "version",
          "name"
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
      "name": "cleanPath",
      "path": [
        "conventions",
        "cleanPath"
      ],
      "description": "This function removes `./` at the start of a path.",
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
        "type": "string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "codePackages",
      "path": [
        "conventions",
        "codePackages"
      ],
      "description": "This function gives the packages that hold code: the packages of the workspace, or the root package when the repository has no workspace packages (a repository of one package).",
      "params": [
        "context"
      ],
      "input": {
        "type": "object",
        "properties": {
          "context": {
            "type": "object",
            "properties": {
              "rootPackage": {
                "$ref": "#/$defs/PackageInfo",
                "description": "The root `package.json`."
              },
              "packages": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/PackageInfo"
                },
                "description": "The packages of the workspace, without the root. A repository with no workspace has no packages here."
              }
            },
            "required": [
              "rootPackage",
              "packages"
            ]
          }
        },
        "required": [
          "context"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/PackageInfo"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "configsOfScript",
      "path": [
        "conventions",
        "configsOfScript"
      ],
      "description": "This function gives the configs that one `typecheck` script examines, relative to the folder of the package.",
      "params": [
        "script"
      ],
      "input": {
        "type": "object",
        "properties": {
          "script": {
            "type": "string"
          }
        },
        "required": [
          "script"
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
      "name": "consoleBreaks",
      "path": [
        "conventions",
        "consoleBreaks"
      ],
      "description": "This function gives a break for each call of `console` in the text of one source file. In a page or a component, the function reads only the text of its scripts.",
      "params": [
        "file",
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "type": "string"
          },
          "text": {
            "type": "string"
          }
        },
        "required": [
          "file",
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Break"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "consoleGate",
      "path": [
        "conventions",
        "consoleGate"
      ],
      "description": "This function decides the rule for a repository: the options, the count of the calls in its sources and the day of the check. A baseline of -1 is no baseline.",
      "params": [
        "options",
        "count",
        "today"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/OptionValue"
            }
          },
          "count": {
            "type": "number"
          },
          "today": {
            "type": "string"
          }
        },
        "required": [
          "options",
          "count",
          "today"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ConsoleGate"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "consoleKind",
      "path": [
        "conventions",
        "consoleKind"
      ],
      "description": "This function gives the kind of a call of `console.<method>` in a file.",
      "params": [
        "cli",
        "method"
      ],
      "input": {
        "type": "object",
        "properties": {
          "cli": {
            "type": "boolean"
          },
          "method": {
            "type": "string"
          }
        },
        "required": [
          "cli",
          "method"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ConsoleKind"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "containedHome",
      "path": [
        "conventions",
        "containedHome"
      ],
      "description": "This function gives the first function of `shapes` whose body is a contiguous run of `tokens`, or undefined.",
      "params": [
        "tokens",
        "shapes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "tokens": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "shapes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/HomeShape"
            }
          }
        },
        "required": [
          "tokens",
          "shapes"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/HomeShape"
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
      "name": "convertGate",
      "path": [
        "conventions",
        "convertGate"
      ],
      "description": "This function converts a gate workflow with a path filter on its pull request trigger. The trigger loses the filter, and a job `changes` gets the same patterns. Each other job needs it and runs only on a match. A summary job `<Name> OK` with the action gate-summary needs each job. The function gives the new text, or the reason why a person must convert the workflow.",
      "params": [
        "text",
        "file",
        "commit"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "file": {
            "type": "string"
          },
          "commit": {
            "type": "string"
          }
        },
        "required": [
          "text",
          "file"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "object",
            "properties": {
              "reason": {
                "type": "string"
              }
            },
            "required": [
              "reason"
            ]
          },
          {
            "type": "object",
            "properties": {
              "text": {
                "type": "string"
              }
            },
            "required": [
              "text"
            ]
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "declaredName",
      "path": [
        "conventions",
        "declaredName"
      ],
      "description": "This function gives the name of the function that a line declares, or undefined.",
      "params": [
        "line"
      ],
      "input": {
        "type": "object",
        "properties": {
          "line": {
            "type": "string"
          }
        },
        "required": [
          "line"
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
      "name": "declaresProcedures",
      "path": [
        "conventions",
        "declaresProcedures"
      ],
      "description": "This function tells if a package declares procedures: its `package.json` has the field `client.procedures`.",
      "params": [
        "info"
      ],
      "input": {
        "type": "object",
        "properties": {
          "info": {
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
            ]
          }
        },
        "required": [
          "info"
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
      "name": "dependencySpecifiers",
      "path": [
        "conventions",
        "dependencySpecifiers"
      ],
      "description": "This function gives each specifier of a manifest as [field, name, specifier]: the dependency fields, then the fields of overrides. The rules `pinned-git-deps` and `git-pin-on-npm` read these specifiers.",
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
          "type": "array",
          "prefixItems": [
            {
              "type": "string"
            },
            {
              "type": "string"
            },
            {
              "type": "string"
            }
          ],
          "minItems": 3,
          "maxItems": 3
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "evaluateExpression",
      "path": [
        "conventions",
        "evaluateExpression"
      ],
      "description": "This function reads an expression on the event. It gives undefined when the expression does not parse.",
      "params": [
        "body",
        "event"
      ],
      "input": {
        "type": "object",
        "properties": {
          "body": {
            "type": "string"
          },
          "event": {
            "type": "string"
          }
        },
        "required": [
          "body",
          "event"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/ExpressionValue"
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
      "name": "eventClass",
      "path": [
        "conventions",
        "eventClass"
      ],
      "description": "This function gives the class of an event, or undefined for `workflow_call`: the caller counts the jobs of a called workflow.",
      "params": [
        "event"
      ],
      "input": {
        "type": "object",
        "properties": {
          "event": {
            "type": "string"
          }
        },
        "required": [
          "event"
        ],
        "additionalProperties": false
      },
      "output": {
        "enum": [
          "other",
          "pull",
          "push",
          null
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "findHomes",
      "path": [
        "conventions",
        "findHomes"
      ],
      "description": "This function gives the homes that match each word of `query`, best match first.",
      "params": [
        "query",
        "homes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "query": {
            "type": "string"
          },
          "homes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Home"
            }
          }
        },
        "required": [
          "query"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Home"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "firstNameMatch",
      "path": [
        "conventions",
        "firstNameMatch"
      ],
      "description": "This function gives the first name of `names` in `line`, or undefined. For each name in sequence, a pattern match is a hit. A match of the word is a hit when `isCommonUse` is false. It does not use the seeds or the list `allow`.",
      "params": [
        "line",
        "names"
      ],
      "input": {
        "type": "object",
        "properties": {
          "line": {
            "type": "string"
          },
          "names": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/NameRule"
            }
          }
        },
        "required": [
          "line",
          "names"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/NameHit"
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
      "name": "formatResult",
      "path": [
        "conventions",
        "formatResult"
      ],
      "description": "This function gives the text of a result for a terminal or a CI log.",
      "params": [
        "result"
      ],
      "input": {
        "type": "object",
        "properties": {
          "result": {
            "$ref": "#/$defs/CheckResult"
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
      "name": "giveWaySlots",
      "path": [
        "conventions",
        "giveWaySlots"
      ],
      "description": "This function gives the runs at one time that a step `give-way` of the job lets past on the event: its input `slots`. The default of `slots` is 1. The cap holds when the step can run on the event, and the event is in its input `events`. The default of `events` is `pull_request`. The step passes after its `wait-minutes`. Thus the cap holds in a busy minute, not in a long queue. A value that the reader cannot read gives no cap.",
      "params": [
        "job",
        "event"
      ],
      "input": {
        "type": "object",
        "properties": {
          "job": {
            "$ref": "#/$defs/ParsedJob"
          },
          "event": {
            "type": "string"
          }
        },
        "required": [
          "job",
          "event"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "number"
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
      "name": "globFolders",
      "path": [
        "conventions",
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
      "name": "groupParts",
      "path": [
        "conventions",
        "groupParts"
      ],
      "description": "This function gives the parts of a run that a concurrency group depends on, on the event. A group with no expression depends on no part: all runs share it. An expression that does not parse depends on the run, so each run has its own group.",
      "params": [
        "group",
        "event"
      ],
      "input": {
        "type": "object",
        "properties": {
          "group": {
            "type": "string"
          },
          "event": {
            "type": "string"
          }
        },
        "required": [
          "group",
          "event"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/RunPart"
        },
        "x-procedures-codec": "set"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "hasFile",
      "path": [
        "conventions",
        "hasFile"
      ],
      "description": "This function tells if `file` exists in the folder `dir`.",
      "params": [
        "dir",
        "file"
      ],
      "input": {
        "type": "object",
        "properties": {
          "dir": {
            "type": "string"
          },
          "file": {
            "type": "string"
          }
        },
        "required": [
          "dir",
          "file"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
      },
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "cwd": "dir",
        "names": [
          "file"
        ]
      }
    },
    {
      "name": "hasImportMetaMain",
      "path": [
        "conventions",
        "hasImportMetaMain"
      ],
      "description": "This function tells if each Node version of the range has `import.meta.main`: 22.18 and later in 22, and 24.2 and later. Node 23 does not have it.",
      "params": [
        "range"
      ],
      "input": {
        "type": "object",
        "properties": {
          "range": {}
        },
        "required": [
          "range"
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
      "name": "hasReleaseMode",
      "path": [
        "conventions",
        "hasReleaseMode"
      ],
      "description": "This function tells if a release.yml reads the mode of the build.",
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
        "type": "boolean"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "hasSummaryJob",
      "path": [
        "conventions",
        "hasSummaryJob"
      ],
      "description": "This function tells if a workflow has a summary job: a job with a name that ends with ` OK`, or with the action gate-summary.",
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
        "type": "boolean"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "hasTests",
      "path": [
        "conventions",
        "hasTests"
      ],
      "description": "This function tells if git tracks a test file in the package folder `folder` (`\"\"` is the root).",
      "params": [
        "files",
        "folder"
      ],
      "input": {
        "type": "object",
        "properties": {
          "files": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "folder": {
            "type": "string"
          }
        },
        "required": [
          "files",
          "folder"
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
      "name": "hashReadBreaks",
      "path": [
        "conventions",
        "hashReadBreaks"
      ],
      "description": "This function gives the break of one source file. The break is the first line that reads `location.hash`, when the file does not follow the changes of the hash. A file that follows the changes gives no break. A file that only writes the hash, or only carries it into `history.replaceState`, gives no break too.",
      "params": [
        "file",
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "type": "string"
          },
          "text": {
            "type": "string"
          }
        },
        "required": [
          "file",
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Break"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "hiddenFailures",
      "path": [
        "conventions",
        "hiddenFailures"
      ],
      "description": "This function gives each place of a workflow where a failure does not fail its job or its run. It does not read comments.",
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
          "$ref": "#/$defs/HiddenFailure"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "homeShapesOf",
      "path": [
        "conventions",
        "homeShapesOf"
      ],
      "description": "This function gives the functions of the homes of `index` that a repository can use. These are the homes on npm, and the homes in a repository with a pin. A package that no home of `homes` names gives no function.",
      "params": [
        "homes",
        "index"
      ],
      "input": {
        "type": "object",
        "properties": {
          "homes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Home"
            }
          },
          "index": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "object",
              "properties": {
                "version": {
                  "type": "string"
                },
                "functions": {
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
                      "tokens": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      }
                    },
                    "required": [
                      "name",
                      "tokens"
                    ]
                  }
                }
              },
              "required": [
                "version",
                "functions"
              ]
            }
          }
        },
        "required": [
          "homes"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/HomeShape"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "importsTelemetryEntry",
      "path": [
        "conventions",
        "importsTelemetryEntry"
      ],
      "description": "This function tells if a text imports the entry `@mark1russell7/rigor-testkit/otel`.",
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
        "type": "boolean"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "inFolder",
      "path": [
        "conventions",
        "inFolder"
      ],
      "description": "This function joins a folder and a file name as a path relative to the root.",
      "params": [
        "folder",
        "file"
      ],
      "input": {
        "type": "object",
        "properties": {
          "folder": {
            "type": "string"
          },
          "file": {
            "type": "string"
          }
        },
        "required": [
          "folder",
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
      "name": "invalidPatternBreaks",
      "path": [
        "conventions",
        "invalidPatternBreaks"
      ],
      "description": "This function gives a break for each private pattern that is not a valid regular expression. A break does not show the pattern.",
      "params": [
        "patterns"
      ],
      "input": {
        "type": "object",
        "properties": {
          "patterns": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PrivatePattern"
            }
          }
        },
        "required": [
          "patterns"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Break"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "isAllowedHit",
      "path": [
        "conventions",
        "isAllowedHit"
      ],
      "description": "This function tells if the list `allow` permits the name `id` in the file `path` of the repository `repo`. An entry with the repository `name` or `owner/name` matches the repository `owner/name`. Case of a repository is not significant.",
      "params": [
        "allow",
        "repo",
        "path",
        "id"
      ],
      "input": {
        "type": "object",
        "properties": {
          "allow": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/AllowedHit"
            }
          },
          "repo": {
            "type": "string"
          },
          "path": {
            "type": "string"
          },
          "id": {
            "type": "string"
          }
        },
        "required": [
          "allow",
          "repo",
          "path",
          "id"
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
      "name": "isCliFile",
      "path": [
        "conventions",
        "isCliFile"
      ],
      "description": "This function tells if a source file is a CLI file: it starts with `#!`, its path names a CLI, or it reads `process.argv`.",
      "params": [
        "file",
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "type": "string"
          },
          "text": {
            "type": "string"
          }
        },
        "required": [
          "file",
          "text"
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
      "name": "isCommonUse",
      "path": [
        "conventions",
        "isCommonUse"
      ],
      "description": "This function tells if the word of `rule` at `index` of `line` is a common word or code, and not the name of the project. Code is a type, a key or a part of a path. A common word comes after an article, in a title or before a noun.",
      "params": [
        "line",
        "index",
        "rule"
      ],
      "input": {
        "type": "object",
        "properties": {
          "line": {
            "type": "string"
          },
          "index": {
            "type": "number"
          },
          "rule": {
            "$ref": "#/$defs/NameRule"
          }
        },
        "required": [
          "line",
          "index",
          "rule"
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
      "name": "isConsoleSource",
      "path": [
        "conventions",
        "isConsoleSource"
      ],
      "description": "This function tells if the rule reads a file of a repository. The file is a source of JavaScript or TypeScript, or a page or component that holds scripts. No glob of `skip` matches its path. The audit of the conventions check uses it too.",
      "params": [
        "path",
        "skip"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string"
          },
          "skip": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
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
      "name": "isGitSpecifier",
      "path": [
        "conventions",
        "isGitSpecifier"
      ],
      "description": "This function tells if a specifier gets the package from git, not from a registry or the workspace.",
      "params": [
        "spec"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "type": "string"
          }
        },
        "required": [
          "spec"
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
      "name": "isPinned",
      "path": [
        "conventions",
        "isPinned"
      ],
      "description": "This function tells if a git specifier names a commit. A specifier names a commit when its ref (after `#`) is a commit SHA, or when a tarball URL has the SHA in its path.",
      "params": [
        "spec",
        "fullSha"
      ],
      "input": {
        "type": "object",
        "properties": {
          "spec": {
            "type": "string"
          },
          "fullSha": {
            "type": "boolean"
          }
        },
        "required": [
          "spec",
          "fullSha"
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
      "name": "isSecurityGate",
      "path": [
        "conventions",
        "isSecurityGate"
      ],
      "description": "This function tells if a workflow is a security gate. A security gate has a job `Security OK`, a step with the action security-scan, or a job that uses the shared workflow of the scans. It reads each line with the reader of the workflows.",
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
        "type": "boolean"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "isServerPackage",
      "path": [
        "conventions",
        "isServerPackage"
      ],
      "description": "This function tells if a package is a server package. A server package has a dependency on the service package and the entry `main` (`src/main.ts`). The preset `service` of `pnpm package add` writes such a package.",
      "params": [
        "info",
        "main"
      ],
      "input": {
        "type": "object",
        "properties": {
          "info": {
            "type": "object",
            "properties": {
              "manifest": {
                "type": "object",
                "properties": {},
                "additionalProperties": {}
              },
              "dir": {
                "type": "string",
                "description": "The absolute path of the folder."
              }
            },
            "required": [
              "manifest",
              "dir"
            ]
          },
          "main": {
            "type": "string"
          }
        },
        "required": [
          "info"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "boolean"
      },
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "refuse": "the folder is a field of its input, so the root cannot examine it"
      }
    },
    {
      "name": "isSourcePath",
      "path": [
        "conventions",
        "isSourcePath"
      ],
      "description": "This function tells if a path is a source file: a file in `src/`, or a TypeScript file that is not a declaration file.",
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
        "type": "boolean"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "isWorkspaceFolder",
      "path": [
        "conventions",
        "isWorkspaceFolder"
      ],
      "description": "This function tells if a folder is a package folder of the workspace globs, as in pnpm. The folder is a `/` path relative to the root, or `.` for the root. A glob matches it, and no `!` glob matches it. No part of it starts with `.` or is a folder of the default ignore of pnpm. The function does not look for a `package.json` file.",
      "params": [
        "folder",
        "globs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "folder": {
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
          "folder",
          "globs"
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
      "name": "keyLine",
      "path": [
        "conventions",
        "keyLine"
      ],
      "description": "This function gives the line of the key `\"name\":` in `package.json`, after the line of the field `field`.",
      "params": [
        "text",
        "field",
        "name"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "field": {
            "type": "string"
          },
          "name": {
            "type": "string"
          }
        },
        "required": [
          "text",
          "field",
          "name"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "number"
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
      "name": "licenseFileOf",
      "path": [
        "conventions",
        "licenseFileOf"
      ],
      "description": "This function gives the name of the license file in a folder, or undefined.",
      "params": [
        "dir"
      ],
      "input": {
        "type": "object",
        "properties": {
          "dir": {
            "type": "string"
          }
        },
        "required": [
          "dir"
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
      "name": "lineNameHit",
      "path": [
        "conventions",
        "lineNameHit"
      ],
      "description": "This function gives the first name of the list in one line of a file or of a message, or undefined. It is the first hit of `lineNameHits`, so a permitted hit does not hide a hit of another name.",
      "params": [
        "list",
        "line",
        "place"
      ],
      "input": {
        "type": "object",
        "properties": {
          "list": {
            "$ref": "#/$defs/PrivateNameList"
          },
          "line": {
            "type": "string"
          },
          "place": {
            "$ref": "#/$defs/LinePlace"
          }
        },
        "required": [
          "list",
          "line"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/NameHit"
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
      "name": "lineNameHits",
      "path": [
        "conventions",
        "lineNameHits"
      ],
      "description": "This function gives each name of the list in one line of a file or of a message, in the sequence of the list. The line must have a seed of the list. Each name gives one hit at most. A permitted hit at the place does not count.",
      "params": [
        "list",
        "line",
        "place"
      ],
      "input": {
        "type": "object",
        "properties": {
          "list": {
            "$ref": "#/$defs/PrivateNameList"
          },
          "line": {
            "type": "string"
          },
          "place": {
            "$ref": "#/$defs/LinePlace"
          }
        },
        "required": [
          "list",
          "line"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/NameHit"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "lineOf",
      "path": [
        "conventions",
        "lineOf"
      ],
      "description": "This function gives the line (from 1) of the first line of `text` that contains `needle`, from the line `from`.",
      "params": [
        "text",
        "needle",
        "from"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "needle": {
            "type": "string"
          },
          "from": {
            "type": "number"
          }
        },
        "required": [
          "text",
          "needle"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "number"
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
      "name": "listRules",
      "path": [
        "conventions",
        "listRules"
      ],
      "description": "This function gives the text of `--list`: each rule, its reason, its fix, its options, its state and its audit sources.",
      "params": [
        "config",
        "rules"
      ],
      "input": {
        "type": "object",
        "properties": {
          "config": {
            "$ref": "#/$defs/ConventionsConfig"
          }
        },
        "required": [
          "config"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "string"
      },
      "omitted": [
        "rules"
      ],
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "lockedVersions",
      "path": [
        "conventions",
        "lockedVersions"
      ],
      "description": "This function gives the locked version of each dependency of each importer of the text of a `pnpm-lock.yaml` file. The key of the outer map is the folder of the importer, with `\"\"` for the root.",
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
      "name": "mapMarkdown",
      "path": [
        "conventions",
        "mapMarkdown"
      ],
      "description": "This function writes the map as a Markdown table, with the rule first.",
      "params": [
        "homes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "homes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Home"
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
      "name": "mapText",
      "path": [
        "conventions",
        "mapText"
      ],
      "description": "This function writes the homes as plain text for a terminal.",
      "params": [
        "homes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "homes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Home"
            }
          }
        },
        "required": [
          "homes"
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
      "name": "maskText",
      "path": [
        "conventions",
        "maskText"
      ],
      "description": "This function gives the text with each comment and the content of each string, template and regular expression replaced by spaces. Each line break stays, so each offset and each line keep their place.",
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
        "type": "string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "matchesAny",
      "path": [
        "conventions",
        "matchesAny"
      ],
      "description": "This function tells if a path matches one of the globs.",
      "params": [
        "path",
        "globs"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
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
          "path",
          "globs"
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
      "name": "matrixPeak",
      "path": [
        "conventions",
        "matrixPeak"
      ],
      "description": "This function gives the jobs of one run of a job that calls no workflow: 1, or the jobs of its matrix that run together.",
      "params": [
        "job"
      ],
      "input": {
        "type": "object",
        "properties": {
          "job": {
            "$ref": "#/$defs/ParsedJob"
          }
        },
        "required": [
          "job"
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
      "name": "mayRun",
      "path": [
        "conventions",
        "mayRun"
      ],
      "description": "This function tells if a job with the condition `condition` (an `if`, with or with no `${{ }}`) can run on the event. It is false only when the condition is false on each run of the event.",
      "params": [
        "condition",
        "event"
      ],
      "input": {
        "type": "object",
        "properties": {
          "condition": {
            "type": "string"
          },
          "event": {
            "type": "string"
          }
        },
        "required": [
          "condition",
          "event"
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
      "name": "mergeHomes",
      "path": [
        "conventions",
        "mergeHomes"
      ],
      "description": "This function merges the homes. A home of `extra` with the area of a home of `base` takes its place.",
      "params": [
        "base",
        "extra"
      ],
      "input": {
        "type": "object",
        "properties": {
          "base": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Home"
            }
          },
          "extra": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Home"
            }
          }
        },
        "required": [
          "base",
          "extra"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Home"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "mergePrivateNames",
      "path": [
        "conventions",
        "mergePrivateNames"
      ],
      "description": "This function merges private name lists into one list, in order. The names of each list come after the names of the lists before it. Thus the index of a name in a result counts across the lists. `parsePrivateNames` makes sure that an entry of `allow` refers to a name of its own list. The function throws a `PrivateNameListError` when two lists have the same id. Then an entry of `allow` can refer to the two names.",
      "params": [
        "lists"
      ],
      "input": {
        "type": "object",
        "properties": {
          "lists": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/PrivateNameList"
            }
          }
        },
        "required": [
          "lists"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/PrivateNameList"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "messageOf",
      "path": [
        "conventions",
        "messageOf"
      ],
      "description": "This function gives the message of a break: the home, and if the home already exports the name.",
      "params": [
        "file",
        "name",
        "home"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "type": "string"
          },
          "name": {
            "type": "string"
          },
          "home": {
            "$ref": "#/$defs/Home"
          }
        },
        "required": [
          "file",
          "name",
          "home"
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
      "name": "minorOf",
      "path": [
        "conventions",
        "minorOf"
      ],
      "description": "This function gives the major and the minor of a release version, or undefined for a pre-release and for other text.",
      "params": [
        "version"
      ],
      "input": {
        "type": "object",
        "properties": {
          "version": {
            "type": "string"
          }
        },
        "required": [
          "version"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "array",
            "prefixItems": [
              {
                "type": "number"
              },
              {
                "type": "number"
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
      "name": "mitText",
      "path": [
        "conventions",
        "mitText"
      ],
      "description": "This function gives the text of the MIT license.",
      "params": [
        "year",
        "holder"
      ],
      "input": {
        "type": "object",
        "properties": {
          "year": {
            "type": "number"
          },
          "holder": {
            "type": "string"
          }
        },
        "required": [
          "year",
          "holder"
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
      "name": "moduleMessage",
      "path": [
        "conventions",
        "moduleMessage"
      ],
      "description": "This function gives the message of a break: the module, its home, and the exception.",
      "params": [
        "file",
        "specifier",
        "home"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "type": "string"
          },
          "specifier": {
            "type": "string"
          },
          "home": {
            "$ref": "#/$defs/Home"
          }
        },
        "required": [
          "file",
          "specifier",
          "home"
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
      "name": "moduleUses",
      "path": [
        "conventions",
        "moduleUses"
      ],
      "description": "This function gives each use of a module that loads the module at run time, in the order of the text. `import type` and `export type` do not load the module. `typeof import(\"x\")` and `import(\"x\").Name` are types. A call after `//` on its line, or on a line of a block comment that starts with `*`, is a comment.",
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
          "$ref": "#/$defs/ModuleUse"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "modulesOf",
      "path": [
        "conventions",
        "modulesOf"
      ],
      "description": "This function gives the modules of the homes that a repository can use in their place: on npm, or in a repository.",
      "params": [
        "homes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "homes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Home"
            }
          }
        },
        "required": [
          "homes"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/HomeModule"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "nameMatches",
      "path": [
        "conventions",
        "nameMatches"
      ],
      "description": "This function gives each name of `names` in `line`, in the sequence of the list. Each name gives one hit at most: its first pattern match, or else its first word match that is not a common use.",
      "params": [
        "line",
        "names"
      ],
      "input": {
        "type": "object",
        "properties": {
          "line": {
            "type": "string"
          },
          "names": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/NameRule"
            }
          }
        },
        "required": [
          "line",
          "names"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/NameHit"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "namedVersions",
      "path": [
        "conventions",
        "namedVersions"
      ],
      "description": "This function gives the versions that a title names, in their order, each one time.",
      "params": [
        "title"
      ],
      "input": {
        "type": "object",
        "properties": {
          "title": {
            "type": "string"
          }
        },
        "required": [
          "title"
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
      "name": "npmDrift",
      "path": [
        "conventions",
        "npmDrift"
      ],
      "description": "This function compares the map with the answers of npm (`facts`, by package name). A name with no answer is a no read. It gives each difference, in the order of the homes. An empty list means that each name of the map agrees with npm.",
      "params": [
        "homes",
        "facts"
      ],
      "input": {
        "type": "object",
        "properties": {
          "homes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Home"
            }
          },
          "facts": {
            "type": "array",
            "items": {
              "type": "array",
              "prefixItems": [
                {
                  "type": "string"
                },
                {
                  "$ref": "#/$defs/NpmPresence"
                }
              ],
              "minItems": 2,
              "maxItems": 2
            },
            "x-procedures-codec": "map"
          }
        },
        "required": [
          "homes",
          "facts"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/NpmDrift"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "npmNames",
      "path": [
        "conventions",
        "npmNames"
      ],
      "description": "This function gives each package name of the homes that npm must answer for: the packages and the pending names.",
      "params": [
        "homes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "homes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Home"
            }
          }
        },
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
      "name": "npmPackagesOf",
      "path": [
        "conventions",
        "npmPackagesOf"
      ],
      "description": "This function gives the package names that the map of homes gives as on npm. These are the packages of each published home, except the names of its field `pending`.",
      "params": [
        "homes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "homes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Home"
            }
          }
        },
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
      "name": "npmUrl",
      "path": [
        "conventions",
        "npmUrl"
      ],
      "description": "This function gives the address of a version on npm.",
      "params": [
        "name",
        "version"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "version": {
            "type": "string"
          }
        },
        "required": [
          "name",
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
      "name": "otelRegistrations",
      "path": [
        "conventions",
        "otelRegistrations"
      ],
      "description": "This function gives the line (from 1) and the call of each registration of a global part of OpenTelemetry in a text.",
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
            "line": {
              "type": "number"
            },
            "what": {
              "type": "string"
            }
          },
          "required": [
            "line",
            "what"
          ]
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "ownerOf",
      "path": [
        "conventions",
        "ownerOf"
      ],
      "description": "This function gives the owner with this login, with no regard to case, or undefined.",
      "params": [
        "login"
      ],
      "input": {
        "type": "object",
        "properties": {
          "login": {
            "type": "string"
          }
        },
        "required": [
          "login"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Owner"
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
      "name": "ownersOf",
      "path": [
        "conventions",
        "ownersOf"
      ],
      "description": "This function reads a list of logins with commas. An empty value gives the login of each owner of `OWNERS`.",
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
      "name": "packageFolders",
      "path": [
        "conventions",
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
      "name": "packageKey",
      "path": [
        "conventions",
        "packageKey"
      ],
      "description": "This function gives the key of a package in the option `known`: its name, or its folder when it has no name.",
      "params": [
        "info"
      ],
      "input": {
        "type": "object",
        "properties": {
          "info": {
            "$ref": "#/$defs/PackageInfo"
          }
        },
        "required": [
          "info"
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
      "name": "pagesCalls",
      "path": [
        "conventions",
        "pagesCalls"
      ],
      "description": "This function gives each call of a workflow of `workflows` in the text of a workflow file. The ref after `@` can be any ref.",
      "params": [
        "text",
        "workflows"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "workflows": {
            "type": "array",
            "items": {
              "type": "string"
            }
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
          "$ref": "#/$defs/PagesCall"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseAdvisory",
      "path": [
        "conventions",
        "parseAdvisory"
      ],
      "description": "This function reads an entry of the option `advisory`, or gives undefined when the entry has another form.",
      "params": [
        "entry"
      ],
      "input": {
        "type": "object",
        "properties": {
          "entry": {
            "type": "string"
          }
        },
        "required": [
          "entry"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/Advisory"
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
      "name": "parseCatFileBatch",
      "path": [
        "conventions",
        "parseCatFileBatch"
      ],
      "description": "This function reads the output of `git cat-file --batch` for `count` names. It gives the text of each blob, or undefined for a name that git does not have or that is not a blob. It gives fewer than `count` entries when the output ends early.",
      "params": [
        "out",
        "count"
      ],
      "input": {
        "type": "object",
        "properties": {
          "out": {
            "type": "array",
            "items": {
              "type": "integer",
              "minimum": 0,
              "maximum": 255
            },
            "x-procedures-codec": "typed-array",
            "x-procedures-typed-array": "Uint8Array"
          },
          "count": {
            "type": "number"
          }
        },
        "required": [
          "out",
          "count"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "null"
            }
          ]
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseJsonc",
      "path": [
        "conventions",
        "parseJsonc"
      ],
      "description": "This function reads a JSON file with comments and commas at the end of a list (a `tsconfig.json`).",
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
      "output": {},
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseKnown",
      "path": [
        "conventions",
        "parseKnown"
      ],
      "description": "This function reads the entries of the option `known`. It gives a break of `package.json` for each entry with a wrong shape.",
      "params": [
        "ruleId",
        "options",
        "rootText"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ruleId": {
            "type": "string"
          },
          "options": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "$ref": "#/$defs/OptionValue"
            }
          },
          "rootText": {
            "type": "string"
          }
        },
        "required": [
          "ruleId",
          "options",
          "rootText"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "object",
        "properties": {
          "known": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/KnownPackage"
            }
          },
          "breaks": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Break"
            }
          }
        },
        "required": [
          "known",
          "breaks"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parsePrePushArgs",
      "path": [
        "conventions",
        "parsePrePushArgs"
      ],
      "description": "This function reads the arguments of the command `pre-push`. The git hook gives the name of the remote and its URL. A check in CI gives `--base <ref>` and, as an option, `--head <ref>`. The function gives undefined for other arguments.",
      "params": [
        "args"
      ],
      "input": {
        "type": "object",
        "properties": {
          "args": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "args"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/PrePushArgs"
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
      "name": "parsePrivateNames",
      "path": [
        "conventions",
        "parsePrivateNames"
      ],
      "description": "This function parses the text of a private name list, and checks it against the schema. It also checks each regular expression and the ids. It throws a `PrivateNameListError` when the text is not valid. The error shows no value of the text.",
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
        "$ref": "#/$defs/PrivateNameList"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseWorkflow",
      "path": [
        "conventions",
        "parseWorkflow"
      ],
      "description": "This function reads a workflow file with the YAML parser. The file name goes into the result. It does not throw: each problem is a fault of the result. A file with a fault gives no trigger and no job.",
      "params": [
        "file",
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "type": "string"
          },
          "text": {
            "type": "string"
          }
        },
        "required": [
          "file",
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ParsedWorkflow"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "parseWorkspaceGlobs",
      "path": [
        "conventions",
        "parseWorkspaceGlobs"
      ],
      "description": "This function gives the `packages` list of the text of a `pnpm-workspace.yaml` file, or undefined when the file has no key `packages`. It reads a block list (also at the column of the key) and a flow list on one or more lines. It throws on each other form, because a list that it reads in part names too few packages.",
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
      "name": "pathNameHit",
      "path": [
        "conventions",
        "pathNameHit"
      ],
      "description": "This function gives the first name of the list whose pattern matches a path of a file, or undefined. Only the patterns apply, because a path has no sentence. The seeds and the list `allow` do not apply.",
      "params": [
        "list",
        "path"
      ],
      "input": {
        "type": "object",
        "properties": {
          "list": {
            "$ref": "#/$defs/PrivateNameList"
          },
          "path": {
            "type": "string"
          }
        },
        "required": [
          "list",
          "path"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "$ref": "#/$defs/NameHit"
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
      "name": "pathsOf",
      "path": [
        "conventions",
        "pathsOf"
      ],
      "description": "This function gives each path in the value of an entry field (a string, or the strings in an object).",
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
      "name": "pinWorkflow",
      "path": [
        "conventions",
        "pinWorkflow"
      ],
      "description": "This function gives the text of a workflow, with each shared workflow and action of the template of `owner` pinned to the commit `sha`. A local path of a shared workflow or action gets the pin, and an old pin moves to `sha`. A comment line and a local path of another kind stay as they are. The function throws when `sha` is not a full commit id.",
      "params": [
        "text",
        "sha",
        "owner"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "sha": {
            "type": "string"
          },
          "owner": {
            "type": "string"
          }
        },
        "required": [
          "text",
          "sha"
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
      "name": "portHits",
      "path": [
        "conventions",
        "portHits"
      ],
      "description": "This function gives each line of a text with a port shape, and its shape. The function does not read comment lines.",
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
          "$ref": "#/$defs/PortHit"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "prPathFilters",
      "path": [
        "conventions",
        "prPathFilters"
      ],
      "description": "This function gives the path filters of the pull request triggers of a workflow.",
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
          "$ref": "#/$defs/PathFilter"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "privateNamesFile",
      "path": [
        "conventions",
        "privateNamesFile"
      ],
      "description": "This function gives the path of the private name list: the environment variable `CONVENTIONS_PRIVATE_NAMES_FILE`, else the git configuration `conventions.privateNamesFile`. It gives undefined when neither has a value.",
      "params": [
        "env",
        "git"
      ],
      "input": {
        "type": "object",
        "properties": {
          "env": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "string"
            }
          },
          "git": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (args: readonly string[]) => string | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: args.",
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
                "args"
              ],
              "inputs": [
                {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                }
              ],
              "output": {
                "type": "string"
              },
              "undefinedForNull": true
            }
          }
        },
        "required": [
          "env",
          "git"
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
      "name": "privateNamesFiles",
      "path": [
        "conventions",
        "privateNamesFiles"
      ],
      "description": "This function gives the paths of the private name lists, in order. The environment variable `CONVENTIONS_PRIVATE_NAMES_FILE` has priority. It has one path, or more paths with `separator` between them. The default `separator` is the `delimiter` of `node:path`: `;` on Windows, `:` on other systems. Else, each value of the git configuration `conventions.privateNamesFile` is a path. The function gives an empty array when neither has a value.",
      "params": [
        "env",
        "git",
        "separator"
      ],
      "input": {
        "type": "object",
        "properties": {
          "env": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "string"
            }
          },
          "git": {
            "type": "object",
            "description": "One call of a pure procedure, as data, for the function (args: readonly string[]) => string | undefined. It reads each parameter as {\"$ref\": \"<name>\"}: args.",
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
                "args"
              ],
              "inputs": [
                {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                }
              ],
              "output": {
                "type": "string"
              },
              "undefinedForNull": true
            }
          },
          "separator": {
            "type": "string"
          }
        },
        "required": [
          "env",
          "git"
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
      "name": "privatePatterns",
      "path": [
        "conventions",
        "privatePatterns"
      ],
      "description": "This function gives the private patterns of the environment variable, with the line of each (from 1).",
      "params": [
        "env"
      ],
      "input": {
        "type": "object",
        "properties": {
          "env": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "string"
            }
          }
        },
        "required": [
          "env"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/PrivatePattern"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "privateTextBreaks",
      "path": [
        "conventions",
        "privateTextBreaks"
      ],
      "description": "This function gives the breaks of one text: a file, a commit message or the body of a pull request. Each break has the file `name`. A break of a private source does not show the text, the name or the pattern. A line has one break or no break of the private name list. The breaks of home folders use `HOME_PATTERNS` and the permitted names. A private pattern that is not valid gives no break here: refer to `invalidPatternBreaks`.",
      "params": [
        "name",
        "text",
        "privates",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "text": {
            "type": "string"
          },
          "privates": {
            "$ref": "#/$defs/PrivateSources"
          },
          "options": {
            "$ref": "#/$defs/TextBreakOptions"
          }
        },
        "required": [
          "name",
          "text",
          "privates"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Break"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "rawLoopBreaks",
      "path": [
        "conventions",
        "rawLoopBreaks"
      ],
      "description": "This function gives the breaks of one source file of a server package. A break is a raw loop with no valid marker. A marker with no reason, no end, an end that is past, or no loop is a break too.",
      "params": [
        "file",
        "text",
        "today"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "type": "string"
          },
          "text": {
            "type": "string"
          },
          "today": {
            "type": "string"
          }
        },
        "required": [
          "file",
          "text",
          "today"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Break"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "rawLoops",
      "path": [
        "conventions",
        "rawLoops"
      ],
      "description": "This function gives each raw loop of a source text, by its line, in the order of the lines.",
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
          "$ref": "#/$defs/RawLoop"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "reachOf",
      "path": [
        "conventions",
        "reachOf"
      ],
      "description": "This function gives the highest minor that a range can reach. It gives undefined for a form that the rule does not read. These forms are a `workspace:` or `github:` specifier, a tag, a partial version and a compound range. Below `1.0.0`, a caret stays in its minor. From `1.0.0`, a caret reaches each minor of its major.",
      "params": [
        "specifier"
      ],
      "input": {
        "type": "object",
        "properties": {
          "specifier": {
            "type": "string"
          }
        },
        "required": [
          "specifier"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "array",
            "prefixItems": [
              {
                "type": "number"
              },
              {
                "type": "number"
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
      "name": "readAction",
      "path": [
        "conventions",
        "readAction"
      ],
      "description": "This function reads a composite action (`action.yml`) in the form of a workflow. The steps of `runs` are the steps of one job `steps`. An input of a composite action has no type, so an input with the default `true` or `false` gets the type `boolean`. The value of such an input is still a string for the runner. The description of the action is the summary. An action that is not composite gives no job.",
      "params": [
        "file",
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "type": "string"
          },
          "text": {
            "type": "string"
          }
        },
        "required": [
          "file",
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Workflow"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "readConfig",
      "path": [
        "conventions",
        "readConfig"
      ],
      "description": "This function reads the configuration of the root `package.json` at `root`.",
      "params": [
        "root",
        "rules"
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
        "$ref": "#/$defs/ConventionsConfig"
      },
      "omitted": [
        "rules"
      ],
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
      "name": "readJsonc",
      "path": [
        "conventions",
        "readJsonc"
      ],
      "description": "This function reads a JSON file with comments, or gives undefined when the file does not exist or is not JSON.",
      "params": [
        "file"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "type": "string"
          }
        },
        "required": [
          "file"
        ],
        "additionalProperties": false
      },
      "output": {},
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "paths": [
          "file"
        ]
      }
    },
    {
      "name": "readOverlay",
      "path": [
        "conventions",
        "readOverlay"
      ],
      "description": "A file of more homes, for example the private repositories, in the shape `{ \"homes\": Home[] }`.",
      "params": [
        "file"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "type": "string"
          }
        },
        "required": [
          "file"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Home"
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
        "paths": [
          "file"
        ]
      }
    },
    {
      "name": "readWorkflow",
      "path": [
        "conventions",
        "readWorkflow"
      ],
      "description": "This function reads a shared workflow file. The file name goes into the result.",
      "params": [
        "file",
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "type": "string"
          },
          "text": {
            "type": "string"
          }
        },
        "required": [
          "file",
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/Workflow"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "releaseNotes",
      "path": [
        "conventions",
        "releaseNotes"
      ],
      "description": "This function gives the text of the GitHub release of a version: its changelog section, or else one list item with a link to npm. The Releases page of `site-pages` reads each list item as a change.",
      "params": [
        "name",
        "version",
        "changelog"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "version": {
            "type": "string"
          },
          "changelog": {
            "type": "string"
          }
        },
        "required": [
          "name",
          "version",
          "changelog"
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
      "name": "replaceLine",
      "path": [
        "conventions",
        "replaceLine"
      ],
      "description": "This function gives `text` with the line `line` (from 1) replaced by `lines`, with the line ends of `text`. An empty `lines` removes the line.",
      "params": [
        "text",
        "line",
        "lines"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "line": {
            "type": "number"
          },
          "lines": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "text",
          "line",
          "lines"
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
      "name": "repoKeyer",
      "path": [
        "conventions",
        "repoKeyer"
      ],
      "description": "This function gives the record key of each repository of a list. The key is the name when one owner has the name, and `owner/name` when more than one owner has it (see `sharedNames`). The procedure calls the function that it gives with the inputs repo, and gives the result.",
      "params": [
        "repos",
        "separator"
      ],
      "secondCall": [
        "repo"
      ],
      "input": {
        "type": "object",
        "properties": {
          "repos": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/RepoRef"
            }
          },
          "separator": {
            "type": "string"
          },
          "repo": {
            "$ref": "#/$defs/RepoRef"
          }
        },
        "required": [
          "repos",
          "repo"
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
      "name": "repoOf",
      "path": [
        "conventions",
        "repoOf"
      ],
      "description": "This function gives the repository of the root as owner/name, in lower case: the remote origin, or GITHUB_REPOSITORY.",
      "params": [
        "context"
      ],
      "input": {
        "type": "object",
        "properties": {
          "context": {
            "type": "object",
            "properties": {
              "root": {
                "type": "string"
              },
              "config": {
                "$ref": "#/$defs/ConventionsConfig"
              },
              "options": {
                "type": "object",
                "properties": {
                  "base": {
                    "type": "string",
                    "description": "The base commit of the change, for the rules that examine a change."
                  },
                  "env": {
                    "type": "object",
                    "properties": {},
                    "additionalProperties": {
                      "type": "string"
                    }
                  },
                  "today": {
                    "type": "string",
                    "description": "The day of the check (`YYYY-MM-DD`, UTC), for `failsFrom`. The default is the day of the clock."
                  }
                }
              }
            },
            "required": [
              "root",
              "config"
            ],
            "additionalProperties": false,
            "description": "The input of createContext: the procedure makes the RuleContext with createContext(root, config, options) before the call.",
            "x-procedures-construct": {
              "function": "createContext",
              "params": [
                "root",
                "config",
                "options"
              ]
            }
          }
        },
        "required": [
          "context"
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
      "name": "reposOf",
      "path": [
        "conventions",
        "reposOf"
      ],
      "description": "This function gives the repositories, in lower case, that hold code of a home: its repository and each of `alsoIn`. A repository of an owner of `OWNERS` can move to the other owner. Thus the function gives its name under each owner, and a move does not wait on a change of the map. A repository of another owner stays as the map names it.",
      "params": [
        "home"
      ],
      "input": {
        "type": "object",
        "properties": {
          "home": {
            "$ref": "#/$defs/Home"
          }
        },
        "required": [
          "home"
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
      "name": "repositoryIsPublic",
      "path": [
        "conventions",
        "repositoryIsPublic"
      ],
      "description": "This function tells if the repository is public, from the event file of a GitHub Actions run. Outside a run, or with no field `repository.private` in the event, it gives undefined.",
      "params": [
        "context"
      ],
      "input": {
        "type": "object",
        "properties": {
          "context": {
            "type": "object",
            "properties": {
              "root": {
                "type": "string"
              },
              "config": {
                "$ref": "#/$defs/ConventionsConfig"
              },
              "options": {
                "type": "object",
                "properties": {
                  "base": {
                    "type": "string",
                    "description": "The base commit of the change, for the rules that examine a change."
                  },
                  "env": {
                    "type": "object",
                    "properties": {},
                    "additionalProperties": {
                      "type": "string"
                    }
                  },
                  "today": {
                    "type": "string",
                    "description": "The day of the check (`YYYY-MM-DD`, UTC), for `failsFrom`. The default is the day of the clock."
                  }
                }
              }
            },
            "required": [
              "root",
              "config"
            ],
            "additionalProperties": false,
            "description": "The input of createContext: the procedure makes the RuleContext with createContext(root, config, options) before the call.",
            "x-procedures-construct": {
              "function": "createContext",
              "params": [
                "root",
                "config",
                "options"
              ]
            }
          }
        },
        "required": [
          "context"
        ],
        "additionalProperties": false
      },
      "output": {
        "anyOf": [
          {
            "type": "boolean"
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
        "refuse": "the file is a field of its input, so the root cannot examine it"
      }
    },
    {
      "name": "repositoryOfRemote",
      "path": [
        "conventions",
        "repositoryOfRemote"
      ],
      "description": "This function gives `owner/name` from a git remote URL, or undefined for a URL that is not of GitHub.",
      "params": [
        "url"
      ],
      "input": {
        "type": "object",
        "properties": {
          "url": {
            "type": "string"
          }
        },
        "required": [
          "url"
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
      "name": "repositoryPeak",
      "path": [
        "conventions",
        "repositoryPeak"
      ],
      "description": "This function gives the most jobs of the workflows of a repository at one time in a busy minute. The classes `push` and `pull` of each workflow add up. A class `other` with measured runs adds up too. The class `other` with no measured runs counts one time for the repository: one schedule or one dispatch, the largest of each workflow.",
      "params": [
        "peaks"
      ],
      "input": {
        "type": "object",
        "properties": {
          "peaks": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/WorkflowPeak"
            }
          }
        },
        "required": [
          "peaks"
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
      "name": "retiredFile",
      "path": [
        "conventions",
        "retiredFile"
      ],
      "description": "This function gives the retired file of a path, or undefined.",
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
            "$ref": "#/$defs/RetiredFile"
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
      "name": "roadmapOfLine",
      "path": [
        "conventions",
        "roadmapOfLine"
      ],
      "description": "This function gives the value of a `roadmap: <file>` line, or undefined for another line, an empty value or an expression.",
      "params": [
        "line"
      ],
      "input": {
        "type": "object",
        "properties": {
          "line": {
            "type": "string"
          }
        },
        "required": [
          "line"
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
      "name": "runCalls",
      "path": [
        "conventions",
        "runCalls"
      ],
      "description": "This function gives the lines (from 1) of the calls of `run(` in a source text that imports the service package. A text that imports only the tool entries (`/channel`, `/clock`, `/heartbeat`, `/backoff`, `/limiter`, `/rules`) has no calls: those entries give no service.",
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
          "type": "number"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "runChecks",
      "path": [
        "conventions",
        "runChecks"
      ],
      "description": "This function starts each rule on the repository at `options.root`, and gives the result of each rule.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "type": "object",
            "properties": {
              "root": {
                "type": "string",
                "description": "The root of the repository."
              },
              "only": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "description": "Only these rules. The default is each rule."
              },
              "base": {
                "type": "string",
                "description": "The base commit of the change, for the rules that examine a change."
              },
              "env": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "type": "string"
                }
              },
              "today": {
                "type": "string",
                "description": "The day of the check (`YYYY-MM-DD`, UTC), for `failsFrom`. The default is the day of the clock."
              }
            },
            "required": [
              "root"
            ],
            "additionalProperties": false,
            "description": "The procedure does not take options.rules: it is not JSON."
          }
        },
        "required": [
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/CheckResult"
      },
      "omitted": [
        "options.rules"
      ],
      "effects": {
        "reads": [
          "fs",
          "process",
          "network",
          "clock",
          "env"
        ],
        "writes": [],
        "idempotent": true
      },
      "fsRoot": {
        "refuse": "its folders are fields of the input options, so the root cannot examine them"
      }
    },
    {
      "name": "runFix",
      "path": [
        "conventions",
        "runFix"
      ],
      "description": "This function writes the edits of the breaks, and checks again, until no edit applies. In each pass it writes the first edit of each file whose `before` is the current text of the file. The other edits of that file wait for the next check, which gives them again from the new text. Thus a fix does not write over a change that it did not see.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "type": "object",
            "properties": {
              "root": {
                "type": "string",
                "description": "The root of the repository."
              },
              "only": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "description": "Only these rules. The default is each rule."
              },
              "base": {
                "type": "string",
                "description": "The base commit of the change, for the rules that examine a change."
              },
              "env": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "type": "string"
                }
              },
              "today": {
                "type": "string",
                "description": "The day of the check (`YYYY-MM-DD`, UTC), for `failsFrom`. The default is the day of the clock."
              }
            },
            "required": [
              "root"
            ],
            "additionalProperties": false,
            "description": "The procedure does not take options.rules: it is not JSON."
          }
        },
        "required": [
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/FixResult"
      },
      "omitted": [
        "options.rules"
      ],
      "effects": {
        "reads": [
          "fs",
          "process",
          "network",
          "clock",
          "env"
        ],
        "writes": [
          "fs"
        ],
        "idempotent": true
      },
      "fsRoot": {
        "refuse": "its folders are fields of the input options, so the root cannot examine them"
      }
    },
    {
      "name": "runsAtOnce",
      "path": [
        "conventions",
        "runsAtOnce"
      ],
      "description": "This function gives the runs of a concurrency group that run at one time on the event. A group that depends on the commit or the run, or no group, gives a burst on `push` and on pull requests. A group of the branch gives one run on `push` (the default branch) and a burst of pull requests. Each other event gives one run. The burst of `push` is `pushBurst`, and its default is `burst`.",
      "params": [
        "concurrency",
        "event",
        "burst",
        "pushBurst",
        "measured"
      ],
      "input": {
        "type": "object",
        "properties": {
          "concurrency": {
            "anyOf": [
              {
                "type": "null"
              },
              {
                "$ref": "#/$defs/ParsedConcurrency"
              }
            ]
          },
          "event": {
            "type": "string"
          },
          "burst": {
            "type": "number"
          },
          "pushBurst": {
            "type": "number"
          },
          "measured": {
            "type": "number"
          }
        },
        "required": [
          "concurrency",
          "event",
          "burst"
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
      "name": "scheduleMinute",
      "path": [
        "conventions",
        "scheduleMinute"
      ],
      "description": "This function gives the minute (1 to 59) of the schedules of a workflow: the FNV-1a hash of the repository and the file. Two repositories with the same workflow thus start at different minutes, and no schedule starts at minute 0, where GitHub has the most load.",
      "params": [
        "repository",
        "file"
      ],
      "input": {
        "type": "object",
        "properties": {
          "repository": {
            "type": "string"
          },
          "file": {
            "type": "string"
          }
        },
        "required": [
          "repository",
          "file"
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
      "name": "scriptsOf",
      "path": [
        "conventions",
        "scriptsOf"
      ],
      "description": "This function gives the text of the script `name` and of each script of the same package that it starts (`pnpm run typecheck:scripts`), once each.",
      "params": [
        "scripts",
        "name",
        "seen"
      ],
      "input": {
        "type": "object",
        "properties": {
          "scripts": {
            "type": "object",
            "properties": {},
            "additionalProperties": {}
          },
          "name": {
            "type": "string"
          },
          "seen": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "x-procedures-codec": "set"
          }
        },
        "required": [
          "scripts",
          "name"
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
      "name": "securityCallers",
      "path": [
        "conventions",
        "securityCallers"
      ],
      "description": "This function gives the jobs of a workflow that use the shared workflow `reusable-security.yml`.",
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
          "$ref": "#/$defs/SecurityCaller"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "securityWorkflow",
      "path": [
        "conventions",
        "securityWorkflow"
      ],
      "description": "This function gives the security gate of a repository. It is the file of the template, with the pin of the action and the minute of the repository.",
      "params": [
        "repository",
        "commit"
      ],
      "input": {
        "type": "object",
        "properties": {
          "repository": {
            "type": "string"
          },
          "commit": {
            "type": "string"
          }
        },
        "required": [
          "repository"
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
      "name": "setVersions",
      "path": [
        "conventions",
        "setVersions"
      ],
      "description": "This function gives the versions that the change from `from` to `to` sets: each `package.json` whose version changes.",
      "params": [
        "context",
        "from",
        "to"
      ],
      "input": {
        "type": "object",
        "properties": {
          "context": {
            "type": "object",
            "properties": {
              "root": {
                "type": "string"
              },
              "config": {
                "$ref": "#/$defs/ConventionsConfig"
              },
              "options": {
                "type": "object",
                "properties": {
                  "base": {
                    "type": "string",
                    "description": "The base commit of the change, for the rules that examine a change."
                  },
                  "env": {
                    "type": "object",
                    "properties": {},
                    "additionalProperties": {
                      "type": "string"
                    }
                  },
                  "today": {
                    "type": "string",
                    "description": "The day of the check (`YYYY-MM-DD`, UTC), for `failsFrom`. The default is the day of the clock."
                  }
                }
              }
            },
            "required": [
              "root",
              "config"
            ],
            "additionalProperties": false,
            "description": "The input of createContext: the procedure makes the RuleContext with createContext(root, config, options) before the call.",
            "x-procedures-construct": {
              "function": "createContext",
              "params": [
                "root",
                "config",
                "options"
              ]
            }
          },
          "from": {
            "type": "string"
          },
          "to": {
            "type": "string"
          }
        },
        "required": [
          "context",
          "from",
          "to"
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
      "name": "shapeMessage",
      "path": [
        "conventions",
        "shapeMessage"
      ],
      "description": "This function gives the message of a break.",
      "params": [
        "name",
        "file",
        "line",
        "shape"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "file": {
            "type": "string"
          },
          "line": {
            "type": "number"
          },
          "shape": {
            "$ref": "#/$defs/HomeShape"
          }
        },
        "required": [
          "name",
          "file",
          "line",
          "shape"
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
      "name": "shapesOfSource",
      "path": [
        "conventions",
        "shapesOfSource"
      ],
      "description": "This function gives the top-level functions of a source, or an empty list when the read fails (for example an `enum` in TypeScript).",
      "params": [
        "file",
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "type": "string"
          },
          "text": {
            "type": "string"
          }
        },
        "required": [
          "file",
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/FunctionShape"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "sharedNames",
      "path": [
        "conventions",
        "sharedNames"
      ],
      "description": "This function gives each repository name that more than one owner has, in lower case and in order. If a reader keys its records by the name alone, the two repositories of such a name become one record. Thus the reader takes its keys from `repoKeyer`.",
      "params": [
        "repos"
      ],
      "input": {
        "type": "object",
        "properties": {
          "repos": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/RepoRef"
            }
          }
        },
        "required": [
          "repos"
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
      "name": "skippableJobs",
      "path": [
        "conventions",
        "skippableJobs"
      ],
      "description": "A job with its own `if` can be skipped when the gate runs, and so can each job that needs such a job.",
      "params": [
        "needsOf",
        "own"
      ],
      "input": {
        "type": "object",
        "properties": {
          "needsOf": {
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
            "x-procedures-codec": "map"
          },
          "own": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "x-procedures-codec": "set"
          }
        },
        "required": [
          "needsOf",
          "own"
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
      "name": "spansOf",
      "path": [
        "conventions",
        "spansOf"
      ],
      "description": "This function gives the lines of each function. They start at the line of its name. They stop at the line before the next function, or at the last line. The tokens of a function do not give its last line, so a line after its end counts too.",
      "params": [
        "functions",
        "lineCount"
      ],
      "input": {
        "type": "object",
        "properties": {
          "functions": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/FunctionShape"
            }
          },
          "lineCount": {
            "type": "number"
          }
        },
        "required": [
          "functions",
          "lineCount"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "prefixItems": [
            {
              "type": "number"
            },
            {
              "type": "number"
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
      "name": "specifiersOf",
      "path": [
        "conventions",
        "specifiersOf"
      ],
      "description": "This function gives each entry of a field of `package.json` that maps names to specifiers.",
      "params": [
        "manifest",
        "field"
      ],
      "input": {
        "type": "object",
        "properties": {
          "manifest": {
            "type": "object",
            "properties": {},
            "additionalProperties": {}
          },
          "field": {
            "type": "string"
          }
        },
        "required": [
          "manifest",
          "field"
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
      "name": "startsOnPullRequest",
      "path": [
        "conventions",
        "startsOnPullRequest"
      ],
      "description": "This function tells if a workflow starts on a pull request: `on: pull_request`, the flow form, or a key of the block.",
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
        "type": "boolean"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "startsTests",
      "path": [
        "conventions",
        "startsTests"
      ],
      "description": "This function tells if a line of a script starts tests or checks. A word in a quote or a comment starts no test.",
      "params": [
        "line"
      ],
      "input": {
        "type": "object",
        "properties": {
          "line": {
            "type": "string"
          }
        },
        "required": [
          "line"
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
      "name": "summaryJob",
      "path": [
        "conventions",
        "summaryJob"
      ],
      "description": "This function gives the lines of a summary job `<Name> OK` with the action gate-summary, after one empty line.",
      "params": [
        "s"
      ],
      "input": {
        "type": "object",
        "properties": {
          "s": {
            "$ref": "#/$defs/SummaryJob"
          }
        },
        "required": [
          "s"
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
        "conventions",
        "summaryMarkdown"
      ],
      "description": "This function gives the result as Markdown for the summary of a GitHub Actions run.",
      "params": [
        "result"
      ],
      "input": {
        "type": "object",
        "properties": {
          "result": {
            "$ref": "#/$defs/CheckResult"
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
      "name": "summaryName",
      "path": [
        "conventions",
        "summaryName"
      ],
      "description": "This function gives the name of the summary check of a workflow: its name with \"OK\", in the form that ruleset-ci-ok.ts reads.",
      "params": [
        "workflowName"
      ],
      "input": {
        "type": "object",
        "properties": {
          "workflowName": {
            "type": "string"
          }
        },
        "required": [
          "workflowName"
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
      "name": "swallowsTests",
      "path": [
        "conventions",
        "swallowsTests"
      ],
      "description": "This function tells if a line of a script starts tests and then hides their failure with `||`.",
      "params": [
        "line"
      ],
      "input": {
        "type": "object",
        "properties": {
          "line": {
            "type": "string"
          }
        },
        "required": [
          "line"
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
      "name": "tagName",
      "path": [
        "conventions",
        "tagName"
      ],
      "description": "This function gives the tag of a version: `v<version>` when the repository has one published package.",
      "params": [
        "name",
        "version",
        "packageCount"
      ],
      "input": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "version": {
            "type": "string"
          },
          "packageCount": {
            "type": "number"
          }
        },
        "required": [
          "name",
          "version",
          "packageCount"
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
      "name": "testPortBreaks",
      "path": [
        "conventions",
        "testPortBreaks"
      ],
      "description": "This function gives the breaks of one test file. A break is a port shape with no marker, or a marker with no reason. A marker with no port shape on its line or on the next line is also a break.",
      "params": [
        "file",
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "file": {
            "type": "string"
          },
          "text": {
            "type": "string"
          }
        },
        "required": [
          "file",
          "text"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Break"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "withOneJob",
      "path": [
        "conventions",
        "withOneJob"
      ],
      "description": "This function puts one job in place of the job of the shared workflow and its summary job, if the file has a summary job. If it cannot, it gives the reason that a person must change the file. The new job has the name `Security OK`, which the ruleset needs. It keeps the id of the summary job, or with no summary job, it gets the id `security-ok`. It gives the inputs of the caller to the action, and `timeout-minutes` to the job.",
      "params": [
        "text",
        "commit"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "commit": {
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
            "type": "object",
            "properties": {
              "reason": {
                "type": "string"
              }
            },
            "required": [
              "reason"
            ]
          },
          {
            "type": "object",
            "properties": {
              "text": {
                "type": "string"
              }
            },
            "required": [
              "text"
            ]
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "workflowPeaks",
      "path": [
        "conventions",
        "workflowPeaks"
      ],
      "description": "This function gives the peak of each workflow of a repository in a busy minute. In each class of events, it takes the event with the most jobs. Each job has its jobs of one run and the runs of its group (the group at the top of the file, else the group of the job). A job that `needs` a different job does not run at the same time as it in one run. Thus the peak is the sum of the antichains of the layers of runs (`layeredPeak`). The peak is exact for the graph of the needs. The option `runs` replaces the burst of a workflow and a class with its measured runs.",
      "params": [
        "workflows",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "workflows": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ParsedWorkflow"
            }
          },
          "options": {
            "$ref": "#/$defs/PeakOptions"
          }
        },
        "required": [
          "workflows",
          "options"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/WorkflowPeak"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "workspaceGlobs",
      "path": [
        "conventions",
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
    },
    {
      "name": "yamlFaults",
      "path": [
        "conventions",
        "yamlFaults"
      ],
      "description": "This function gives the faults of a YAML text. A text with no fault gives an empty list.",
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
          "$ref": "#/$defs/YamlFault"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "callPermissionsRule",
      "reason": "output-not-json",
      "detail": "an object with the method check"
    },
    {
      "name": "createContext",
      "reason": "output-not-json",
      "detail": "an object with the method gitFiles"
    },
    {
      "name": "defaultOptions",
      "reason": "input-not-json",
      "detail": "rule: an object with the method check. The functions callPermissionsRule, publishedMinorRule, sharedDocsRule, unreleasedChangeRule give Rule: overlay.constructors names one"
    },
    {
      "name": "githubFetch",
      "reason": "overlay",
      "detail": "It downloads each address of its input, and an address can name a private host of the network of the host."
    },
    {
      "name": "globToRegExp",
      "reason": "output-not-json",
      "detail": "RegExp"
    },
    {
      "name": "installHook",
      "reason": "function-parameter",
      "detail": "io.stdout: (text: string) => void"
    },
    {
      "name": "npmLookup",
      "reason": "overlay",
      "detail": "It sends a request to the registry address of its input, and the address can name a private host of the network of the host."
    },
    {
      "name": "parseConfig",
      "reason": "input-not-json",
      "detail": "rules: an object with the method check"
    },
    {
      "name": "parseRuleConfig",
      "reason": "input-not-json",
      "detail": "rule: an object with the method check. The functions callPermissionsRule, publishedMinorRule, sharedDocsRule, unreleasedChangeRule give Rule: overlay.constructors names one"
    },
    {
      "name": "prePush",
      "reason": "function-parameter",
      "detail": "io.stderr: (text: string) => void"
    },
    {
      "name": "publishedMinorRule",
      "reason": "output-not-json",
      "detail": "an object with the method check"
    },
    {
      "name": "runCli",
      "reason": "function-parameter",
      "detail": "io.stdout: (text: string) => void"
    },
    {
      "name": "runGit",
      "reason": "overlay",
      "detail": "It starts git with each argument of its input. An option of git can start another program, so a client of a host must not have it."
    },
    {
      "name": "runGitShow",
      "reason": "overlay",
      "detail": "It gives a name of its input to git as an argument, and an option of git can write a file. A client of a host must not have it."
    },
    {
      "name": "runPrePushArgs",
      "reason": "function-parameter",
      "detail": "io.stderr: (text: string) => void"
    },
    {
      "name": "sharedDocsRule",
      "reason": "output-not-json",
      "detail": "an object with the method check"
    },
    {
      "name": "showFiles",
      "reason": "input-not-json",
      "detail": "context: an object with the method git"
    },
    {
      "name": "signaturesOf",
      "reason": "output-not-json",
      "detail": "pattern: RegExp"
    },
    {
      "name": "unreleasedChangeRule",
      "reason": "output-not-json",
      "detail": "an object with the method check"
    }
  ],
  "others": {
    "classes": [
      "PrivateNameListError"
    ],
    "values": 115,
    "types": 76
  }
};
