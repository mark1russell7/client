// The manifest of @mark1russell7/rigor-bench 0.3.38, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/rigor-bench",
  "version": "0.3.38",
  "entry": "./fresh",
  "namespace": [
    "bench",
    "fresh"
  ],
  "$defs": {
    "Arm": {
      "enum": [
        "a",
        "b"
      ]
    },
    "ArmProcess": {
      "type": "object",
      "properties": {
        "arm": {
          "type": "string"
        },
        "case": {
          "type": "string"
        },
        "round": {
          "type": "number",
          "description": "The global round of the child."
        },
        "position": {
          "type": "number",
          "description": "The position of the child in its round, from 0."
        },
        "ms": {
          "type": "number",
          "description": "The time of the child in milliseconds."
        },
        "fields": {
          "$ref": "#/$defs/ChildFields",
          "description": "The fields of the child line in addition to its time. Only a record of a child that gives a field has it."
        }
      },
      "required": [
        "arm",
        "case",
        "round",
        "position",
        "ms"
      ]
    },
    "ArmTimes": {
      "type": "object",
      "properties": {
        "arm": {
          "type": "string"
        },
        "case": {
          "type": "string"
        },
        "processes": {
          "type": "number",
          "description": "The count of the children of the arm."
        },
        "median": {
          "type": "number",
          "description": "The median of the times of the children, in milliseconds."
        },
        "p10": {
          "type": "number",
          "description": "The 10th percentile of the times of the children."
        },
        "p90": {
          "type": "number",
          "description": "The 90th percentile of the times of the children."
        },
        "spread": {
          "type": "number",
          "description": "The value `p90 / p10`. A claim on the spread of an arm uses it, because one bad child does not decide it."
        },
        "min": {
          "type": "number",
          "description": "The least time of the children, in milliseconds. One fast child sets it."
        },
        "max": {
          "type": "number",
          "description": "The greatest time of the children, in milliseconds. One slow child sets it, so a report uses it, and a gate uses `spread`."
        }
      },
      "required": [
        "arm",
        "case",
        "processes",
        "median",
        "p10",
        "p90",
        "spread",
        "min",
        "max"
      ]
    },
    "BenchEnv": {
      "type": "object",
      "properties": {
        "cpu": {
          "type": "string"
        },
        "cores": {
          "type": "number"
        },
        "os": {
          "type": "string"
        },
        "arch": {
          "type": "string"
        },
        "node": {
          "type": "string"
        },
        "runner": {
          "type": "string",
          "description": "The name of the runner, from `BENCH_RUNNER` or else `RUNNER_NAME`. An empty value is absent."
        },
        "machine": {
          "$ref": "#/$defs/BenchMachine",
          "description": "The kind of the machine inside its CPU model, from `/proc/cpuinfo`. It is absent on a system with no such file."
        }
      },
      "required": [
        "cpu",
        "cores",
        "os",
        "arch",
        "node"
      ]
    },
    "BenchMachine": {
      "type": "object",
      "properties": {
        "family": {
          "type": "string",
          "description": "The CPU family, for example `\"25\"`."
        },
        "model": {
          "type": "string",
          "description": "The model number of the CPU, for example `\"17\"`. It is not the name of the model."
        },
        "stepping": {
          "type": "string",
          "description": "The stepping of the CPU, for example `\"1\"`."
        },
        "microcode": {
          "type": "string",
          "description": "The microcode version, for example `\"0xa101144\"`."
        },
        "cacheKb": {
          "type": "number",
          "description": "The cache size of the line `cache size`, in KB."
        },
        "implementer": {
          "type": "string",
          "description": "The implementer of an ARM CPU, for example `\"0x41\"`. An x86 file has no such line."
        },
        "part": {
          "type": "string",
          "description": "The part number of an ARM CPU, for example `\"0xd0c\"`."
        },
        "variant": {
          "type": "string",
          "description": "The variant of an ARM CPU, for example `\"0x3\"`."
        },
        "revision": {
          "type": "string",
          "description": "The revision of an ARM CPU, for example `\"1\"`."
        }
      }
    },
    "CgroupSample": {
      "type": "object",
      "properties": {
        "memory": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The memory of the cgroup in bytes: `memory.current`. It includes the page cache of the cgroup."
        },
        "swap": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The swap of the cgroup in bytes: `memory.swap.current`."
        },
        "readBytes": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The bytes that the cgroup read from its disks: the sum of `rbytes` over the lines of `io.stat`."
        },
        "writeBytes": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The bytes that the cgroup wrote to its disks: the sum of `wbytes` over the lines of `io.stat`."
        },
        "reads": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The read operations of the cgroup on its disks: the sum of `rios` over the lines of `io.stat`."
        },
        "writes": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The write operations of the cgroup on its disks: the sum of `wios` over the lines of `io.stat`."
        }
      },
      "required": [
        "memory",
        "swap",
        "readBytes",
        "writeBytes",
        "reads",
        "writes"
      ]
    },
    "ChildEvents": {
      "type": "object",
      "properties": {
        "gc": {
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
          "maxItems": 2,
          "description": "The GC events of each half."
        },
        "gcMs": {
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
          "maxItems": 2,
          "description": "The GC time of each half: the sum of the durations of its GC events. A line of an older probe has no `gcMs`."
        },
        "gcMaxMs": {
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
          "maxItems": 2,
          "description": "The longest GC event of each half: the duration of one event, in milliseconds. A half with no GC event has 0. A line of an older probe has no `gcMaxMs`."
        },
        "deopt": {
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
          "maxItems": 2,
          "description": "The deopts of each half. Only a probe with `deopt: true` counts them."
        }
      },
      "required": [
        "gc"
      ]
    },
    "ChildExit": {
      "type": "object",
      "properties": {
        "stdout": {
          "type": "string"
        },
        "stderr": {
          "type": "string"
        },
        "code": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The exit code, or `null` when a signal stopped the child."
        },
        "timedOut": {
          "type": "boolean",
          "description": "The value is `true` when the child took more time than the limit."
        },
        "error": {
          "type": "string",
          "description": "The reason of a fault outside the child, for example a program that does not exist or too much output."
        },
        "oomKilled": {
          "type": "boolean",
          "description": "The value is `true` when the memory limit of the container of the child stopped the child. `containerStart` gives it. Without the option `peak`, it comes only from the field `OOMKilled` of Docker, which can miss a stop."
        },
        "cgroupPeak": {
          "type": "number",
          "description": "The memory peak of the cgroup of the container of the child, in bytes: its file `memory.peak`. `containerStart` gives it with the option `peak`. The peak counts the page cache of the container too."
        },
        "cgroupWorkingSet": {
          "type": "number",
          "description": "The largest sample of the working set of the cgroup of the container of the child, in bytes: `memory.current` minus the inactive page cache. `containerStart` gives it with the options `peak` and `sampleMs`. It is not more than `cgroupPeak`."
        },
        "sidecars": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SidecarEnd"
          },
          "description": "The output of each sidecar of the child, in the order of the sidecars. `containerStart` gives it for a child with sidecars."
        }
      },
      "required": [
        "stdout",
        "stderr",
        "code"
      ]
    },
    "ChildFields": {
      "type": "object",
      "properties": {
        "peakRss": {
          "type": "number",
          "description": "The memory peak of the child process in bytes. `peakRss()` gives it."
        },
        "warm": {
          "type": "number",
          "description": "The warm check of `timeArm`: the median of the last half of the samples over the median of the first half."
        },
        "events": {
          "$ref": "#/$defs/ChildEvents",
          "description": "The events of the counted samples."
        },
        "extra": {
          "type": "object",
          "properties": {},
          "additionalProperties": {},
          "description": "The other fields of the child line, with their JSON values, for example the samples of a child. The runner keeps them in the record, and it does not examine them. Only a line with another field has `extra`."
        }
      }
    },
    "ChildLine": {
      "anyOf": [
        {
          "$ref": "#/$defs/ChildSkip"
        },
        {
          "$ref": "#/$defs/ChildTime"
        }
      ]
    },
    "ChildSkip": {
      "type": "object",
      "properties": {
        "skipped": {
          "type": "string",
          "description": "The reason of the skip. The runner removes the case from each pair."
        },
        "ms": {
          "type": "number"
        },
        "hash": {
          "type": "string"
        }
      },
      "required": [
        "skipped"
      ]
    },
    "ChildTime": {
      "type": "object",
      "properties": {
        "ms": {
          "type": "number"
        },
        "hash": {
          "type": "string",
          "description": "The hash of the output of the arm. Two different hashes of one arm on one case are an error."
        },
        "peakRss": {
          "type": "number",
          "description": "The memory peak of the child process in bytes. `peakRss()` gives it."
        },
        "warm": {
          "type": "number",
          "description": "The warm check of `timeArm`: the median of the last half of the samples over the median of the first half."
        },
        "events": {
          "$ref": "#/$defs/ChildEvents",
          "description": "The events of the counted samples."
        },
        "extra": {
          "type": "object",
          "properties": {},
          "additionalProperties": {},
          "description": "The other fields of the child line, with their JSON values, for example the samples of a child. The runner keeps them in the record, and it does not examine them. Only a line with another field has `extra`."
        }
      },
      "required": [
        "ms"
      ]
    },
    "DiskLimit": {
      "type": "object",
      "properties": {
        "device": {
          "type": "string",
          "description": "The whole disk of the host as an absolute path, for example `/dev/sda`. `diskOf` gives the disk of a folder."
        },
        "readBytes": {
          "type": "number",
          "description": "The most bytes that the container reads from the disk in each second: `--device-read-bps`."
        },
        "readOps": {
          "type": "number",
          "description": "The most read operations of the container on the disk in each second: `--device-read-iops`."
        },
        "writeBytes": {
          "type": "number",
          "description": "The most bytes that the container writes to the disk in each second: `--device-write-bps`."
        },
        "writeOps": {
          "type": "number",
          "description": "The most write operations of the container on the disk in each second: `--device-write-iops`."
        }
      },
      "required": [
        "device"
      ]
    },
    "DiskReads": {
      "type": "object",
      "properties": {
        "stat": {
          "type": "object",
          "description": "This function gives the device number of the file system of a path: the field `dev` of `stat`. One call of a pure procedure, as data, for the function (path: string) => { readonly dev: number | bigint; }. It reads each parameter as {\"$ref\": \"<name>\"}: path.",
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
              "path"
            ],
            "inputs": [
              {
                "type": "string"
              }
            ],
            "output": {
              "type": "object",
              "properties": {
                "dev": {
                  "anyOf": [
                    {
                      "type": "number"
                    },
                    {
                      "type": "string",
                      "pattern": "^-?(0|[1-9][0-9]*)$",
                      "x-procedures-codec": "bigint"
                    }
                  ]
                }
              },
              "required": [
                "dev"
              ]
            }
          }
        },
        "realpath": {
          "type": "object",
          "description": "This function gives the real path of a path, with no symbolic link in it. One call of a pure procedure, as data, for the function (path: string) => string. It reads each parameter as {\"$ref\": \"<name>\"}: path.",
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
              "path"
            ],
            "inputs": [
              {
                "type": "string"
              }
            ],
            "output": {
              "type": "string"
            }
          }
        },
        "readFile": {
          "type": "object",
          "description": "This function gives the text of a file. One call of a pure procedure, as data, for the function (path: string) => string. It reads each parameter as {\"$ref\": \"<name>\"}: path.",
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
              "path"
            ],
            "inputs": [
              {
                "type": "string"
              }
            ],
            "output": {
              "type": "string"
            }
          }
        },
        "exists": {
          "type": "object",
          "description": "This function gives `true` when a file or a folder exists at the path. One call of a pure procedure, as data, for the function (path: string) => boolean. It reads each parameter as {\"$ref\": \"<name>\"}: path.",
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
              "path"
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
        "stat",
        "realpath",
        "readFile",
        "exists"
      ]
    },
    "FixtureFile": {
      "type": "object",
      "properties": {
        "file": {
          "type": "string",
          "description": "The path of the file in the folder of the fixtures, with `/` between its parts. It is not absolute, and it has no part `..`."
        },
        "sha256": {
          "type": "string",
          "description": "The pinned SHA-256 of the bytes of the file, as 64 lowercase hex characters."
        }
      },
      "required": [
        "file",
        "sha256"
      ]
    },
    "FixtureHash": {
      "type": "object",
      "properties": {
        "bytes": {
          "type": "number",
          "description": "The size of the file in bytes."
        },
        "file": {
          "type": "string",
          "description": "The path of the file in the folder of the fixtures, with `/` between its parts. It is not absolute, and it has no part `..`."
        },
        "sha256": {
          "type": "string",
          "description": "The pinned SHA-256 of the bytes of the file, as 64 lowercase hex characters."
        }
      },
      "required": [
        "bytes",
        "file",
        "sha256"
      ]
    },
    "FixtureOptions": {
      "type": "object",
      "properties": {
        "read": {
          "type": "object",
          "description": "The read of a file. The default is `readFileSync`. A test gives its own. One call of a pure procedure, as data, for the function (path: string) => Uint8Array<ArrayBufferLike>. It reads each parameter as {\"$ref\": \"<name>\"}: path.",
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
              "path"
            ],
            "inputs": [
              {
                "type": "string"
              }
            ],
            "output": {
              "type": "array",
              "items": {
                "type": "integer",
                "minimum": 0,
                "maximum": 255
              },
              "x-procedures-codec": "typed-array",
              "x-procedures-typed-array": "Uint8Array"
            }
          }
        }
      }
    },
    "IoOptions": {
      "type": "object",
      "properties": {
        "proc": {
          "type": "string",
          "description": "The folder of the files of the process. The default is `/proc/self`."
        },
        "cgroup": {
          "type": "string",
          "description": "The folder of the files of the cgroup. The default is `/sys/fs/cgroup`."
        }
      }
    },
    "IoSample": {
      "type": "object",
      "properties": {
        "at": {
          "type": "number",
          "description": "The time of the sample in milliseconds: `performance.timeOrigin + performance.now()` of the thread that read it."
        },
        "readBytes": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The bytes that the process read from the disks: `read_bytes` of `/proc/self/io`. A read that the page cache serves is not in it."
        },
        "writeBytes": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The bytes that the process sent to the disks: `write_bytes` of `/proc/self/io`."
        },
        "majorFaults": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The major page faults of the process: field 12 of `/proc/self/stat`. Each one waited for a read from a disk."
        },
        "rss": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The resident set of the process in bytes: field 2 of `/proc/self/statm`, times a page of 4096 bytes."
        },
        "cgroup": {
          "$ref": "#/$defs/CgroupSample",
          "description": "The counters of the cgroup of the process."
        }
      },
      "required": [
        "at",
        "readBytes",
        "writeBytes",
        "majorFaults",
        "rss",
        "cgroup"
      ]
    },
    "MemoryOptions": {
      "type": "object",
      "properties": {
        "status": {
          "type": "object",
          "description": "This function gives the text of `/proc/self/status`. The default reads the file. A system with no such file throws. One call of a pure procedure, as data, for the function () => string.",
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
            "output": {
              "type": "string"
            }
          }
        }
      }
    },
    "PairSlot": {
      "type": "object",
      "properties": {
        "pair": {
          "type": "number"
        },
        "first": {
          "$ref": "#/$defs/Arm"
        }
      },
      "required": [
        "pair",
        "first"
      ]
    },
    "ProcessMemory": {
      "type": "object",
      "properties": {
        "rss": {
          "type": "number",
          "description": "The resident set: `VmRSS` on Linux, and `process.memoryUsage().rss` on a different system."
        },
        "peakRss": {
          "type": "number",
          "description": "The peak of the resident set from the start of the process: `VmHWM` on Linux, and `peakRss()` on a different system."
        },
        "anon": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The anonymous part of the resident set: `RssAnon`. It holds the heaps and the other private memory, and no file."
        },
        "file": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The part of the resident set that maps files: `RssFile`. The system can drop these pages when it needs memory."
        },
        "heapUsed": {
          "type": "number",
          "description": "The used heap of V8."
        },
        "external": {
          "type": "number",
          "description": "The memory outside the heap that V8 knows: the objects of C++ and the buffers."
        }
      },
      "required": [
        "rss",
        "peakRss",
        "anon",
        "file",
        "heapUsed",
        "external"
      ]
    },
    "Sidecar": {
      "type": "object",
      "properties": {
        "argv": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The program of the sidecar and its arguments. The first item is the program in the image."
        },
        "image": {
          "type": "string",
          "description": "The image of the sidecar. The default is the image of the child."
        },
        "memory": {
          "type": "number",
          "description": "The memory limit of the container of the sidecar, in bytes. The sidecar has no swap."
        },
        "cpuset": {
          "type": "string",
          "description": "The CPUs of the host for the sidecar, in the form of `--cpuset-cpus`. The default is each CPU."
        },
        "mounts": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The folders that the sidecar reads or writes. Each folder is an absolute POSIX path, and it mounts at the same path."
        },
        "env": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "string"
          },
          "description": "The environment variables of the sidecar, in addition to the variables of the image."
        },
        "cwd": {
          "type": "string",
          "description": "The folder where the sidecar starts, in its container."
        },
        "ready": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "This argv starts in the sidecar with `docker exec` after the start of the sidecar. The sidecar is ready when it exits with the code 0. The default is no ready command: the child starts after `docker run`."
        },
        "readyMs": {
          "type": "number",
          "description": "The longest time of the command `ready` in milliseconds. The default is 60000."
        }
      },
      "required": [
        "argv",
        "memory"
      ]
    },
    "SidecarEnd": {
      "type": "object",
      "properties": {
        "stdout": {
          "type": "string"
        },
        "stderr": {
          "type": "string"
        }
      },
      "required": [
        "stdout",
        "stderr"
      ]
    },
    "StatusMemory": {
      "type": "object",
      "properties": {
        "rss": {
          "type": "number",
          "description": "The resident set: `VmRSS` on Linux, and `process.memoryUsage().rss` on a different system."
        },
        "peakRss": {
          "type": "number",
          "description": "The peak of the resident set from the start of the process: `VmHWM` on Linux, and `peakRss()` on a different system."
        },
        "anon": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The anonymous part of the resident set: `RssAnon`. It holds the heaps and the other private memory, and no file."
        },
        "file": {
          "anyOf": [
            {
              "type": "null"
            },
            {
              "type": "number"
            }
          ],
          "description": "The part of the resident set that maps files: `RssFile`. The system can drop these pages when it needs memory."
        }
      },
      "required": [
        "rss",
        "peakRss",
        "anon",
        "file"
      ]
    }
  },
  "procedures": [
    {
      "name": "armTimes",
      "path": [
        "bench",
        "fresh",
        "armTimes"
      ],
      "description": "This function gives the time of each arm over its children, in the order of the first record of each arm. A time that is not a finite number above 0 is an error, and so is an arm with records of two cases.",
      "params": [
        "processes"
      ],
      "input": {
        "type": "object",
        "properties": {
          "processes": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/ArmProcess"
            }
          }
        },
        "required": [
          "processes"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/ArmTimes"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "benchEnv",
      "path": [
        "bench",
        "fresh",
        "benchEnv"
      ],
      "description": "This function gives the computer of this process. The runner comes from `BENCH_RUNNER`, or else from `RUNNER_NAME`. On Linux, the field `machine` comes from `/proc/cpuinfo`.",
      "params": [],
      "input": {
        "type": "object",
        "properties": {},
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/BenchEnv"
      },
      "effects": {
        "reads": [
          "env",
          "fs",
          "process"
        ],
        "writes": []
      },
      "fsRoot": {
        "refuse": "it reads files of the system, for example in /proc"
      }
    },
    {
      "name": "checkFixtures",
      "path": [
        "bench",
        "fresh",
        "checkFixtures"
      ],
      "description": "This function reads each fixture file in `folder` and compares the SHA-256 of its bytes with the pinned hash. It gives the hash and the size of each file for the record. A file that it cannot read, or that has a different hash, is an error. This error names each such file, so one run shows all the bad files.",
      "params": [
        "folder",
        "files",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "folder": {
            "type": "string"
          },
          "files": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/FixtureFile"
            }
          },
          "options": {
            "$ref": "#/$defs/FixtureOptions"
          }
        },
        "required": [
          "folder",
          "files"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/FixtureHash"
        }
      },
      "effects": {
        "reads": [
          "fs"
        ],
        "writes": []
      },
      "fsRoot": {
        "refuse": "each fixture names a file, and a name can go outside the folder"
      }
    },
    {
      "name": "childLine",
      "path": [
        "bench",
        "fresh",
        "childLine"
      ],
      "description": "This function reads the last line of `stdout` that starts with `{`. The time `ms` is a finite number above 0. A skip line has the reason `skipped` and does not need a time. No such line, bad JSON or a bad field is an error. The fields `peakRss`, `warm` and `events` are optional. When a line has one of them, the field must be valid.",
      "params": [
        "stdout"
      ],
      "input": {
        "type": "object",
        "properties": {
          "stdout": {
            "type": "string"
          }
        },
        "required": [
          "stdout"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ChildLine"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "containerArgv",
      "path": [
        "bench",
        "fresh",
        "containerArgv"
      ],
      "description": "This function gives the argv of `docker run` for one child. The container has a name, an init process, the limits of the options, and no network by default. `--pull never` makes an image that is not on the host an error. A pull in the time of a child is not a part of the child. The folder of the child is `cwd`. The limits of the disks follow `--cpuset-cpus`, in the order of `options.disks`.",
      "params": [
        "options",
        "name",
        "argv",
        "cwd",
        "interactive"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "type": "object",
            "properties": {
              "image": {
                "type": "string",
                "description": "The image of each child, for example `node:24.21.0-bookworm-slim`. The image must be on the host before the start."
              },
              "memory": {
                "type": "number",
                "description": "The memory limit of the container: the field `memory.max` of its cgroup. Node sizes the heap of V8 from it."
              },
              "swap": {
                "type": "number",
                "description": "The swap of the container, in addition to the memory. The default is 0: no swap."
              },
              "cpuset": {
                "type": "string",
                "description": "The CPUs of the host for the container, in the form of `--cpuset-cpus`, for example `0-1`. The default is each CPU."
              },
              "disks": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/DiskLimit"
                },
                "description": "The read and write limits of the container on the disks of the host. The default is no limit."
              },
              "mounts": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "description": "The folders that the child reads or writes. Each folder is an absolute POSIX path, and it mounts at the same path."
              },
              "env": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "type": "string"
                },
                "description": "The environment variables of the child, in addition to the variables of the image."
              },
              "network": {
                "type": "string",
                "description": "The network of the container. The default is `none`. Thus a child has no network. With sidecars, it is the network of the first sidecar."
              },
              "sidecars": {
                "type": "array",
                "items": {
                  "$ref": "#/$defs/Sidecar"
                },
                "description": "The sidecars of each child, in the order of their start. The default is no sidecar."
              },
              "user": {
                "type": "string",
                "description": "The user of the child as `uid:gid`. The default is the user of this process on POSIX, and the user of the image on Windows."
              },
              "peak": {
                "type": "boolean",
                "description": "With the value `true`, the end of each child has the memory peak of its container in `cgroupPeak`. The default is `false`. The option also makes `oomKilled` sure: the count `oom_kill` of the cgroup gives it, not only the field of Docker. The image needs `/bin/sh`. `PEAK_SCRIPT` tells how the shell starts the child and reads the cgroup."
              },
              "sampleMs": {
                "type": "number",
                "description": "This option is an interval in milliseconds. The shell then also samples the working set of the container at this interval, during the child. The end of each child then has the largest sample in `cgroupWorkingSet`. The option needs `peak: true`. The working set does not count the inactive page cache, so a limit from it can go up. `SAMPLE_SCRIPT` tells the samples."
              },
              "docker": {
                "type": "string",
                "description": "The program of Docker. The default is `docker`."
              }
            },
            "required": [
              "image",
              "memory"
            ],
            "additionalProperties": false,
            "description": "The procedure does not take options.start: it is not JSON."
          },
          "name": {
            "type": "string"
          },
          "argv": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "cwd": {
            "type": "string"
          },
          "interactive": {
            "type": "boolean"
          }
        },
        "required": [
          "options",
          "name",
          "argv"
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
        "options.start"
      ],
      "effects": {
        "reads": [
          "process"
        ],
        "writes": []
      }
    },
    {
      "name": "diskOf",
      "path": [
        "bench",
        "fresh",
        "diskOf"
      ],
      "description": "This function gives the whole disk of the host that holds `path`, as `/dev/<name>`, on Linux. Give it as the `device` of a `DiskLimit`. Docker sets the limits of a whole disk, not of a partition.",
      "params": [
        "path",
        "read"
      ],
      "input": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string"
          },
          "read": {
            "$ref": "#/$defs/DiskReads"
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
        "reads": [
          "fs"
        ],
        "writes": []
      },
      "fsRoot": {
        "paths": [
          "path"
        ]
      }
    },
    {
      "name": "fixtureDifferences",
      "path": [
        "bench",
        "fresh",
        "fixtureDifferences"
      ],
      "description": "This function compares the fixture hashes of two records. It gives each file that only one record has, or that has two different hashes, in sorted order. Two records with differences did not read the same fixtures, so a comparison of their times is not valid.",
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
              "$ref": "#/$defs/FixtureFile"
            }
          },
          "b": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/FixtureFile"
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
      "name": "limitStopOf",
      "path": [
        "bench",
        "fresh",
        "limitStopOf"
      ],
      "description": "This function gives the limit that stopped a child, or `undefined` when no limit stopped it. A time-out comes first, then a stop by the memory limit of the container. A heap stop is an exit code other than 0 with the fatal error of V8 in `stderr` or in `stdout`. A tool, for example `pnpm`, can copy the `stderr` of its children to its `stdout`.",
      "params": [
        "exit"
      ],
      "input": {
        "type": "object",
        "properties": {
          "exit": {
            "$ref": "#/$defs/ChildExit"
          }
        },
        "required": [
          "exit"
        ],
        "additionalProperties": false
      },
      "output": {
        "enum": [
          "heap",
          "memory",
          "time",
          null
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "memoryPeak",
      "path": [
        "bench",
        "fresh",
        "memoryPeak"
      ],
      "description": "This function gives the larger value of each field of two readings. A field that is `null` in one reading stays `null`.",
      "params": [
        "a",
        "b"
      ],
      "input": {
        "type": "object",
        "properties": {
          "a": {
            "$ref": "#/$defs/ProcessMemory"
          },
          "b": {
            "$ref": "#/$defs/ProcessMemory"
          }
        },
        "required": [
          "a",
          "b"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ProcessMemory"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "pairOrder",
      "path": [
        "bench",
        "fresh",
        "pairOrder"
      ],
      "description": "This function gives the order of the pairs of one case in one round. `round` is the global round. - Pair `p` starts with `firstArm(round, caseIndex + p)`. - The pairs rotate by `(Math.floor(round / 2) + caseIndex) % pairs`. Thus the pair that starts first turns each second round. - For 2 pairs, the order is the order of `timeArmOrder` of the joint bench.",
      "params": [
        "pairs",
        "round",
        "caseIndex"
      ],
      "input": {
        "type": "object",
        "properties": {
          "pairs": {
            "type": "number"
          },
          "round": {
            "type": "number"
          },
          "caseIndex": {
            "type": "number"
          }
        },
        "required": [
          "pairs",
          "round",
          "caseIndex"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/PairSlot"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "peakRss",
      "path": [
        "bench",
        "fresh",
        "peakRss"
      ],
      "description": "This function gives the memory peak of this process in bytes. Print it in the child line as `peakRss`.",
      "params": [],
      "input": {
        "type": "object",
        "properties": {},
        "additionalProperties": false
      },
      "output": {
        "type": "number"
      },
      "effects": {
        "reads": [
          "process"
        ],
        "writes": []
      }
    },
    {
      "name": "processIo",
      "path": [
        "bench",
        "fresh",
        "processIo"
      ],
      "description": "This function reads one sample of the disk and the memory of this process at the time of the call. It is synchronous. A start program reads it when its app is ready, for the totals of the start. A file that the read cannot get gives `null`.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/IoOptions"
          }
        },
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/IoSample"
      },
      "effects": {
        "reads": [
          "clock",
          "fs"
        ],
        "writes": []
      },
      "fsRoot": {
        "refuse": "it reads files of the system, for example in /proc"
      }
    },
    {
      "name": "processMemory",
      "path": [
        "bench",
        "fresh",
        "processMemory"
      ],
      "description": "This function gives the memory of this process at the time of the call. On a system with no `/proc/self/status`, the resident set comes from Node, and the fields `anon` and `file` are `null`. Print it in the child line as `memory`. The runner keeps it in `extra`.",
      "params": [
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "options": {
            "$ref": "#/$defs/MemoryOptions"
          }
        },
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ProcessMemory"
      },
      "effects": {
        "reads": [
          "fs",
          "process"
        ],
        "writes": []
      },
      "fsRoot": {
        "refuse": "it reads files of the system, for example in /proc"
      }
    },
    {
      "name": "repoCommit",
      "path": [
        "bench",
        "fresh",
        "repoCommit"
      ],
      "description": "This function gives the full hash of the commit of `ref` in a repository. The arm of the job uses `repoCommit(\"HEAD\")`.",
      "params": [
        "ref",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "ref": {
            "type": "string"
          },
          "options": {
            "type": "object",
            "properties": {
              "repo": {
                "type": "string",
                "description": "The folder of the repository. The default is the folder of this process."
              },
              "timeoutMs": {
                "type": "number",
                "description": "The longest time of the git command in milliseconds. The default is 600000 (10 minutes)."
              }
            },
            "additionalProperties": false,
            "description": "The procedure does not take options.start: it is not JSON."
          }
        },
        "required": [
          "ref"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "string"
      },
      "async": true,
      "omitted": [
        "options.start"
      ],
      "effects": {
        "reads": [
          "fs",
          "process"
        ],
        "writes": []
      },
      "fsRoot": {
        "refuse": "the folder of the repository is a field of its input"
      }
    },
    {
      "name": "statusMemory",
      "path": [
        "bench",
        "fresh",
        "statusMemory"
      ],
      "description": "This function reads the fields of the resident set from the text of `/proc/<pid>/status`, in bytes. The file gives each field in kibibytes. The function gives `null` when the text has no `VmRSS` or no `VmHWM`. A text with no `RssAnon` or no `RssFile`, from a kernel before 4.5, gives `null` for that field.",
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
            "type": "null"
          },
          {
            "$ref": "#/$defs/StatusMemory"
          }
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    }
  ],
  "exempt": [
    {
      "name": "checkoutArm",
      "reason": "output-not-json",
      "detail": "remove: () => Promise<void>"
    },
    {
      "name": "containerStart",
      "reason": "output-not-json",
      "detail": "the function that it gives: the parameter options, which has the name of a parameter of the function"
    },
    {
      "name": "cpuInfoMachine",
      "reason": "overlay",
      "detail": "The procedure bench.cpuInfoMachine has this function."
    },
    {
      "name": "dropPageCache",
      "reason": "overlay",
      "detail": "It is a step of a harness: it drops the page cache of the host before a child starts."
    },
    {
      "name": "eventProbe",
      "reason": "output-not-json",
      "detail": "mark: (sample: number) => void"
    },
    {
      "name": "freshArms",
      "reason": "overlay",
      "detail": "It starts the program that its input names. The procedures of @procedures/shell start programs, with their rules."
    },
    {
      "name": "freshRun",
      "reason": "overlay",
      "detail": "It starts the program that its input names. The procedures of @procedures/shell start programs, with their rules."
    },
    {
      "name": "heapAfterGc",
      "reason": "overlay",
      "detail": "It is a step of a child process: it needs the Node flag --expose-gc of that process."
    },
    {
      "name": "startBallast",
      "reason": "output-not-json",
      "detail": "stop: () => Promise<void>"
    },
    {
      "name": "startProcess",
      "reason": "overlay",
      "detail": "It starts the program that its input names. The procedures of @procedures/shell start programs, with their rules."
    },
    {
      "name": "watchHeap",
      "reason": "output-not-json",
      "detail": "stop: a function"
    },
    {
      "name": "watchIo",
      "reason": "output-not-json",
      "detail": "stop: () => Promise<readonly IoSample[]>"
    },
    {
      "name": "watchMemory",
      "reason": "output-not-json",
      "detail": "stop: () => void"
    }
  ],
  "others": {
    "classes": [],
    "values": 7,
    "types": 60
  }
};
