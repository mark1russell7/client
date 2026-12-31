// The manifest of @mark1russell7/rigor-testkit 0.3.10, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/rigor-testkit",
  "version": "0.3.10",
  "entry": "./test-cpu",
  "namespace": [
    "testkit",
    "testCpu"
  ],
  "$defs": {
    "CpuReportOptions": {
      "type": "object",
      "properties": {
        "top": {
          "type": "number",
          "description": "The count of tests in the list of the largest shares. The default is 5."
        }
      }
    },
    "TestCpuRecord": {
      "type": "object",
      "properties": {
        "file": {
          "type": "string",
          "description": "The path of the test file, from the root of the project."
        },
        "test": {
          "type": "string",
          "description": "The full name of the test, with the names of its suites."
        },
        "cpuMs": {
          "type": "number",
          "description": "The CPU time of the test, in milliseconds."
        },
        "wallMs": {
          "type": "number",
          "description": "The wall time of the test, in milliseconds."
        },
        "timeoutMs": {
          "type": "number",
          "description": "The timeout of the test, in milliseconds. A value of 0 or less, or an infinite value, is no timeout."
        }
      },
      "required": [
        "file",
        "test",
        "cpuMs",
        "wallMs",
        "timeoutMs"
      ]
    },
    "TestCpuVerdict": {
      "type": "object",
      "properties": {
        "factor": {
          "type": "number",
          "description": "The slow-computer factor of the verdict."
        },
        "needMs": {
          "type": "number",
          "description": "The CPU time that the test needs on the slow computer: `cpuMs` times `factor`, in milliseconds."
        },
        "share": {
          "type": "number",
          "description": "The part of the timeout that `needMs` uses: `needMs / timeoutMs`. The share of a test with no timeout is 0."
        },
        "over": {
          "type": "boolean",
          "description": "True when `needMs` is more than the timeout."
        },
        "file": {
          "type": "string",
          "description": "The path of the test file, from the root of the project."
        },
        "test": {
          "type": "string",
          "description": "The full name of the test, with the names of its suites."
        },
        "cpuMs": {
          "type": "number",
          "description": "The CPU time of the test, in milliseconds."
        },
        "wallMs": {
          "type": "number",
          "description": "The wall time of the test, in milliseconds."
        },
        "timeoutMs": {
          "type": "number",
          "description": "The timeout of the test, in milliseconds. A value of 0 or less, or an infinite value, is no timeout."
        }
      },
      "required": [
        "factor",
        "needMs",
        "share",
        "over",
        "file",
        "test",
        "cpuMs",
        "wallMs",
        "timeoutMs"
      ]
    },
    "TestWallRecord": {
      "type": "object",
      "properties": {
        "file": {
          "type": "string",
          "description": "The path of the test file, from the root of the project."
        },
        "test": {
          "type": "string",
          "description": "The full name of the test, with the names of its suites."
        },
        "wallMs": {
          "type": "number",
          "description": "The wall time of the test, in milliseconds. Vitest also counts the `beforeEach` and `afterEach` hooks of the test, and each retry and each repeat."
        },
        "timeoutMs": {
          "type": "number",
          "description": "The timeout of the test, in milliseconds. A value of 0 or less, or an infinite value, is no timeout."
        }
      },
      "required": [
        "file",
        "test",
        "wallMs",
        "timeoutMs"
      ]
    },
    "TestWallVerdict": {
      "type": "object",
      "properties": {
        "limitShare": {
          "type": "number",
          "description": "The largest part of the timeout that the wall time of the test can use."
        },
        "share": {
          "type": "number",
          "description": "The part of the timeout that the wall time uses: `wallMs / timeoutMs`. The share of a test with no timeout is 0."
        },
        "over": {
          "type": "boolean",
          "description": "True when `share` is more than `limitShare`."
        },
        "file": {
          "type": "string",
          "description": "The path of the test file, from the root of the project."
        },
        "test": {
          "type": "string",
          "description": "The full name of the test, with the names of its suites."
        },
        "wallMs": {
          "type": "number",
          "description": "The wall time of the test, in milliseconds. Vitest also counts the `beforeEach` and `afterEach` hooks of the test, and each retry and each repeat."
        },
        "timeoutMs": {
          "type": "number",
          "description": "The timeout of the test, in milliseconds. A value of 0 or less, or an infinite value, is no timeout."
        }
      },
      "required": [
        "limitShare",
        "share",
        "over",
        "file",
        "test",
        "wallMs",
        "timeoutMs"
      ]
    }
  },
  "procedures": [
    {
      "name": "cpuReport",
      "path": [
        "testkit",
        "testCpu",
        "cpuReport"
      ],
      "description": "This function gives the lines of a report. The report has a line of counts and the tests with the largest share of their timeout. Then it has each test over its timeout. Each line starts with `test-cpu`.",
      "params": [
        "verdicts",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "verdicts": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/TestCpuVerdict"
            }
          },
          "options": {
            "$ref": "#/$defs/CpuReportOptions"
          }
        },
        "required": [
          "verdicts"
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
      "name": "cpuVerdicts",
      "path": [
        "testkit",
        "testCpu",
        "cpuVerdicts"
      ],
      "description": "This function gives the verdict on each test, in the order of the records. The need of a test is its CPU time times `factor`. The test is over when its need is more than its timeout.",
      "params": [
        "records",
        "factor"
      ],
      "input": {
        "type": "object",
        "properties": {
          "records": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/TestCpuRecord"
            }
          },
          "factor": {
            "type": "number"
          }
        },
        "required": [
          "records",
          "factor"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/TestCpuVerdict"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "wallReport",
      "path": [
        "testkit",
        "testCpu",
        "wallReport"
      ],
      "description": "This function gives the lines of a report on the wall times. The report has a line of counts and the tests with the largest share of their timeout. Then it has each test over its limit share. Each line starts with `test-wall`.",
      "params": [
        "verdicts",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "verdicts": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/TestWallVerdict"
            }
          },
          "options": {
            "$ref": "#/$defs/CpuReportOptions"
          }
        },
        "required": [
          "verdicts"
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
      "name": "wallVerdicts",
      "path": [
        "testkit",
        "testCpu",
        "wallVerdicts"
      ],
      "description": "This function gives the verdict on the wall time of each test, in the order of the records. A test is over when its wall time uses more than `limitShare` of its timeout. With a `limitShare` of 0.5, a test is over before a computer two times slower makes it fail.",
      "params": [
        "records",
        "limitShare"
      ],
      "input": {
        "type": "object",
        "properties": {
          "records": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/TestWallRecord"
            }
          },
          "limitShare": {
            "type": "number"
          }
        },
        "required": [
          "records",
          "limitShare"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/TestWallVerdict"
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
      "name": "recordTestCpu",
      "reason": "function-parameter",
      "detail": "hooks.beforeEach: <ExtraContext = object>(fn: BeforeEachListener<ExtraContext>, timeout?: number | undefined) => void"
    }
  ],
  "others": {
    "classes": [
      "TestCpuReporter"
    ],
    "values": 2,
    "types": 8
  }
};
