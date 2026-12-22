// The manifest of @mark1russell7/stack-setup 0.4.4, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/stack-setup",
  "version": "0.4.4",
  "entry": "./schema",
  "namespace": [
    "stack",
    "setup",
    "schema"
  ],
  "$defs": {
    "ArchiveMark": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string",
          "description": "The absolute path of the file, in the folder of the archive."
        },
        "sha256": {
          "type": "string",
          "description": "The SHA-256 of the file in the archive, as 64 lowercase hexadecimal digits."
        }
      },
      "required": [
        "path",
        "sha256"
      ]
    },
    "ArchiveStep": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "archive"
        },
        "url": {
          "type": "string",
          "description": "The HTTPS address of the archive, for example a `.tar.xz` file. `tar` reads the compression from the file."
        },
        "sha256": {
          "type": "string",
          "description": "The SHA-256 of the archive, as 64 lowercase hexadecimal digits."
        },
        "into": {
          "type": "string",
          "description": "The absolute path of the folder, two or more segments deep, for example `/opt/node`. It is not a folder of the system."
        },
        "strip": {
          "type": "number",
          "description": "The count of the first folders of each path in the archive that the step removes, from 0 to 16. The default is 0."
        },
        "mark": {
          "$ref": "#/$defs/ArchiveMark",
          "description": "The file whose SHA-256 tells that the folder has the archive. The step does not keep the archive itself."
        },
        "id": {
          "type": "string",
          "description": "The name of the step in its profile. The address of a step is the name of the profile, a point and this name."
        },
        "description": {
          "type": "string"
        }
      },
      "required": [
        "kind",
        "url",
        "sha256",
        "into",
        "mark",
        "id"
      ]
    },
    "CommandStep": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "command"
        },
        "run": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SetupText"
          },
          "description": "The command that makes the change."
        },
        "check": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SetupText"
          },
          "description": "The command that tells if the change is there: exit code 0 tells that it is."
        },
        "as": {
          "type": "string",
          "description": "The user of the two commands. The default is `root`."
        },
        "input": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "$ref": "#/$defs/VariableRead"
            },
            {
              "type": "array",
              "items": {
                "anyOf": [
                  {
                    "type": "string"
                  },
                  {
                    "$ref": "#/$defs/VariableRead"
                  }
                ]
              }
            }
          ],
          "description": "The text that the command `run` reads on its standard input. The check gets no input. A sensitive variable can be in this text, because other users cannot read the input of a process."
        },
        "id": {
          "type": "string",
          "description": "The name of the step in its profile. The address of a step is the name of the profile, a point and this name."
        },
        "description": {
          "type": "string"
        }
      },
      "required": [
        "kind",
        "run",
        "check",
        "id"
      ]
    },
    "DebianInstall": {
      "type": "object",
      "properties": {
        "system": {
          "const": "debian"
        },
        "disk": {
          "type": "string",
          "description": "The device that the installer erases, for example `/dev/nvme0n1` or a path in `/dev/disk/by-path/`. Each other disk keeps its data."
        },
        "partitioning": {
          "enum": [
            "lvm",
            "regular"
          ],
          "description": "The partitions: one root partition (`regular`), or a volume group of LVM (`lvm`)."
        },
        "locale": {
          "type": "string",
          "description": "The locale, for example `en_US.UTF-8`."
        },
        "host": {
          "type": "string",
          "description": "The `id` of the host part of the stack. A host has one install record or none."
        },
        "hostname": {
          "type": "string",
          "description": "The host name: one label of RFC 1123, in lowercase."
        },
        "domain": {
          "type": "string",
          "description": "The DNS domain of the host, for example `home.arpa`. The full name is the host name, a point and the domain."
        },
        "timezone": {
          "type": "string",
          "description": "The time zone, a name of the IANA database, for example `America/New_York` or `UTC`."
        },
        "keyboard": {
          "type": "string",
          "description": "The keyboard layout, an XKB layout with no variant, for example `us` or `de`."
        },
        "country": {
          "type": "string",
          "description": "The country, two lowercase letters of ISO 3166-1, for example `us`."
        },
        "rootPasswordHash": {
          "$ref": "#/$defs/VariableRead",
          "description": "The crypt(3) hash of the root password, from a sensitive variable of the layer. Make it with `mkpasswd` or `openssl passwd -6`."
        },
        "keys": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The public SSH keys of root, each one a line of `authorized_keys`. The setup script logs in with one of them."
        },
        "network": {
          "$ref": "#/$defs/InstallNetwork"
        }
      },
      "required": [
        "system",
        "disk",
        "partitioning",
        "locale",
        "host",
        "hostname",
        "domain",
        "timezone",
        "keyboard",
        "country",
        "rootPasswordHash",
        "network"
      ]
    },
    "DownloadStep": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "download"
        },
        "url": {
          "type": "string",
          "description": "The HTTPS address of the file."
        },
        "sha256": {
          "type": "string",
          "description": "The SHA-256 of the file, as 64 lowercase hexadecimal digits."
        },
        "path": {
          "type": "string",
          "description": "The absolute path."
        },
        "mode": {
          "type": "string",
          "description": "The mode in octal. The default is `644`."
        },
        "id": {
          "type": "string",
          "description": "The name of the step in its profile. The address of a step is the name of the profile, a point and this name."
        },
        "description": {
          "type": "string"
        }
      },
      "required": [
        "kind",
        "url",
        "sha256",
        "path",
        "id"
      ]
    },
    "FileStep": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "file"
        },
        "path": {
          "type": "string",
          "description": "The absolute path."
        },
        "text": {
          "$ref": "#/$defs/SetupText",
          "description": "The text of the file."
        },
        "mode": {
          "type": "string",
          "description": "The mode in octal, for example `644`. The default is `644`."
        },
        "owner": {
          "type": "string",
          "description": "The user that owns the file. The default is `root`."
        },
        "group": {
          "type": "string",
          "description": "The group that owns the file. The default is `root`."
        },
        "id": {
          "type": "string",
          "description": "The name of the step in its profile. The address of a step is the name of the profile, a point and this name."
        },
        "description": {
          "type": "string"
        }
      },
      "required": [
        "kind",
        "path",
        "text",
        "id"
      ]
    },
    "Install": {
      "anyOf": [
        {
          "$ref": "#/$defs/DebianInstall"
        },
        {
          "$ref": "#/$defs/ProxmoxInstall"
        }
      ]
    },
    "InstallDisks": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "filter": {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "type": "string"
              }
            },
            "match": {
              "enum": [
                "all",
                "any"
              ]
            }
          },
          "required": [
            "filter"
          ]
        },
        {
          "type": "object",
          "properties": {
            "names": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "names"
          ]
        }
      ]
    },
    "InstallNetwork": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "source": {
              "const": "dhcp"
            }
          },
          "required": [
            "source"
          ]
        },
        {
          "type": "object",
          "properties": {
            "source": {
              "const": "static"
            },
            "cidr": {
              "type": "string",
              "description": "The address and the length of its prefix, for example `192.0.2.10/24`."
            },
            "gateway": {
              "type": "string",
              "description": "The address of the gateway."
            },
            "dns": {
              "type": "string",
              "description": "The address of the DNS server."
            },
            "nic": {
              "type": "object",
              "properties": {},
              "additionalProperties": {
                "type": "string"
              },
              "description": "The udev properties of the network interface, for example `{ \"ID_NET_NAME_PATH\": \"enp5s0\" }`. Only Proxmox VE reads it."
            }
          },
          "required": [
            "source",
            "cidr",
            "gateway",
            "dns"
          ]
        }
      ]
    },
    "PackageStep": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "package"
        },
        "manager": {
          "enum": [
            "apt",
            "openwrt"
          ],
          "description": "The package manager."
        },
        "names": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The names of the packages."
        },
        "id": {
          "type": "string",
          "description": "The name of the step in its profile. The address of a step is the name of the profile, a point and this name."
        },
        "description": {
          "type": "string"
        }
      },
      "required": [
        "kind",
        "manager",
        "names",
        "id"
      ]
    },
    "Profile": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name of the profile."
        },
        "part": {
          "type": "string",
          "description": "The `id` of the part of the stack that the steps set up, for example a runtime."
        },
        "hosts": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The `id` of each host part that runs the steps. A host can be the part itself."
        },
        "steps": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Step"
          },
          "description": "The steps, in order."
        }
      },
      "required": [
        "name",
        "part",
        "hosts",
        "steps"
      ]
    },
    "ProxmoxInstall": {
      "type": "object",
      "properties": {
        "system": {
          "const": "proxmox-ve"
        },
        "disks": {
          "$ref": "#/$defs/InstallDisks",
          "description": "The disks that the installer erases. Each other disk keeps its data."
        },
        "filesystem": {
          "enum": [
            "btrfs",
            "ext4",
            "xfs",
            "zfs"
          ],
          "description": "The file system of the root disk."
        },
        "raid": {
          "enum": [
            "raid0",
            "raid1",
            "raid10",
            "raidz-1",
            "raidz-2",
            "raidz-3"
          ],
          "description": "The level of RAID, only for `zfs` and `btrfs`."
        },
        "hdsize": {
          "type": "number",
          "description": "The size in GiB of the part of each disk that the installer uses. With no field, it uses each disk to its end."
        },
        "mailto": {
          "type": "string",
          "description": "The address that gets the mail of the system, for example `root@localhost`."
        },
        "host": {
          "type": "string",
          "description": "The `id` of the host part of the stack. A host has one install record or none."
        },
        "hostname": {
          "type": "string",
          "description": "The host name: one label of RFC 1123, in lowercase."
        },
        "domain": {
          "type": "string",
          "description": "The DNS domain of the host, for example `home.arpa`. The full name is the host name, a point and the domain."
        },
        "timezone": {
          "type": "string",
          "description": "The time zone, a name of the IANA database, for example `America/New_York` or `UTC`."
        },
        "keyboard": {
          "type": "string",
          "description": "The keyboard layout, an XKB layout with no variant, for example `us` or `de`."
        },
        "country": {
          "type": "string",
          "description": "The country, two lowercase letters of ISO 3166-1, for example `us`."
        },
        "rootPasswordHash": {
          "$ref": "#/$defs/VariableRead",
          "description": "The crypt(3) hash of the root password, from a sensitive variable of the layer. Make it with `mkpasswd` or `openssl passwd -6`."
        },
        "keys": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The public SSH keys of root, each one a line of `authorized_keys`. The setup script logs in with one of them."
        },
        "network": {
          "$ref": "#/$defs/InstallNetwork"
        }
      },
      "required": [
        "system",
        "disks",
        "filesystem",
        "mailto",
        "host",
        "hostname",
        "domain",
        "timezone",
        "keyboard",
        "country",
        "rootPasswordHash",
        "network"
      ]
    },
    "ServiceStep": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "service"
        },
        "name": {
          "type": "string",
          "description": "The name of the unit with no `.service`, for example `example-runtime`. On `openwrt`, it is the name of the init script."
        },
        "unit": {
          "$ref": "#/$defs/SetupText",
          "description": "The text of the unit file. On `openwrt`, it is the text of the init script, which has the mode 755. Each user can read a unit, so it reads no secret."
        },
        "enable": {
          "type": "boolean",
          "description": "`false`: the step writes the unit only. The default is `true`: the service starts with the script and at each boot."
        },
        "id": {
          "type": "string",
          "description": "The name of the step in its profile. The address of a step is the name of the profile, a point and this name."
        },
        "description": {
          "type": "string"
        }
      },
      "required": [
        "kind",
        "name",
        "unit",
        "id"
      ]
    },
    "SetupLayer": {
      "type": "object",
      "properties": {
        "schema": {
          "const": "setup/1"
        },
        "variables": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Variable"
          }
        },
        "profiles": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Profile"
          }
        },
        "installs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Install"
          },
          "description": "The install of the system of each host, before its setup. A host has one install record or none."
        },
        "systems": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/SystemRecord"
          },
          "description": "The system of each host that does not have the system `debian`. A host has one system record or none."
        }
      },
      "required": [
        "schema",
        "profiles"
      ]
    },
    "SetupParse": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "errors": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "ok",
            "errors"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "layer": {
              "$ref": "#/$defs/SetupLayer"
            }
          },
          "required": [
            "ok",
            "layer"
          ]
        }
      ]
    },
    "SetupText": {
      "anyOf": [
        {
          "type": "string"
        },
        {
          "$ref": "#/$defs/VariableRead"
        },
        {
          "type": "array",
          "items": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "$ref": "#/$defs/VariableRead"
              }
            ]
          }
        }
      ]
    },
    "Step": {
      "anyOf": [
        {
          "$ref": "#/$defs/SwapStep"
        },
        {
          "$ref": "#/$defs/UciStep"
        },
        {
          "$ref": "#/$defs/UserStep"
        },
        {
          "$ref": "#/$defs/ServiceStep"
        },
        {
          "$ref": "#/$defs/CommandStep"
        },
        {
          "$ref": "#/$defs/DownloadStep"
        },
        {
          "$ref": "#/$defs/ArchiveStep"
        },
        {
          "$ref": "#/$defs/FileStep"
        },
        {
          "$ref": "#/$defs/PackageStep"
        }
      ]
    },
    "SwapStep": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "swap"
        },
        "path": {
          "type": "string",
          "description": "The absolute path."
        },
        "mib": {
          "type": "number",
          "description": "The size in MiB, from 1 to 65536."
        },
        "id": {
          "type": "string",
          "description": "The name of the step in its profile. The address of a step is the name of the profile, a point and this name."
        },
        "description": {
          "type": "string"
        }
      },
      "required": [
        "kind",
        "path",
        "mib",
        "id"
      ]
    },
    "SystemRecord": {
      "type": "object",
      "properties": {
        "host": {
          "type": "string",
          "description": "The `id` of the host part of the stack. A host has one system record or none."
        },
        "system": {
          "enum": [
            "debian",
            "openwrt"
          ]
        }
      },
      "required": [
        "host",
        "system"
      ]
    },
    "UciSection": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name of the section: letters, digits and `_`. The step finds the section by its name, so a section with no name is not a record."
        },
        "type": {
          "type": "string",
          "description": "The type of the section, for example `interface` or `wifi-iface`."
        },
        "options": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "$ref": "#/$defs/SetupText"
          },
          "description": "The options with one text each, by name. A name has letters, digits and `_`."
        },
        "lists": {
          "type": "object",
          "properties": {},
          "additionalProperties": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/SetupText"
            }
          },
          "description": "The options with a list of texts, by name. Each list has one item or more, in order."
        }
      },
      "required": [
        "name",
        "type"
      ]
    },
    "UciStep": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "uci"
        },
        "config": {
          "type": "string",
          "description": "The name of the config, for example `network`: letters, digits, `_` and `-`."
        },
        "sections": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/UciSection"
          },
          "description": "The sections, each with its own name."
        },
        "reload": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The services in `/etc/init.d` that the step reloads after a change, for example `network`."
        },
        "whole": {
          "type": "boolean",
          "description": "When it is `true`, the config has only the sections of the step. The step removes each other section, also a section with no name. Thus the step replaces the sections of the image, for example the zones of the firewall. The default is `false`."
        },
        "id": {
          "type": "string",
          "description": "The name of the step in its profile. The address of a step is the name of the profile, a point and this name."
        },
        "description": {
          "type": "string"
        }
      },
      "required": [
        "kind",
        "config",
        "sections",
        "id"
      ]
    },
    "UserStep": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "user"
        },
        "name": {
          "type": "string",
          "description": "The login name."
        },
        "groups": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The extra groups of the user. Each group exists before the step. The step adds the user to each group, and removes none."
        },
        "shell": {
          "type": "string",
          "description": "The login shell. The default is `/bin/bash`."
        },
        "keys": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The public SSH keys, each one a line of `authorized_keys`. The step writes the file with these keys only. With no field, the step does not change the file."
        },
        "id": {
          "type": "string",
          "description": "The name of the step in its profile. The address of a step is the name of the profile, a point and this name."
        },
        "description": {
          "type": "string"
        }
      },
      "required": [
        "kind",
        "name",
        "id"
      ]
    },
    "Variable": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name: capital letters, digits and `_`, with a letter first. The script itself uses only lowercase names."
        },
        "sensitive": {
          "type": "boolean",
          "description": "`true`: the value is a secret. The gate refuses it in a file that each user can read, in a unit of a service and in the arguments of a command. The input of a command can hold it."
        },
        "description": {
          "type": "string"
        }
      },
      "required": [
        "name"
      ]
    },
    "VariableRead": {
      "type": "object",
      "properties": {
        "$var": {
          "type": "string",
          "description": "The name of a variable of the layer."
        }
      },
      "required": [
        "$var"
      ]
    }
  },
  "procedures": [
    {
      "name": "parseSetup",
      "path": [
        "stack",
        "setup",
        "schema",
        "parseSetup"
      ],
      "description": "This function reads the JSON of a setup layer. It gives the layer, or the faults of its form. Each fault names its place in the record, for example `profiles.0.steps.1.kind`.",
      "params": [
        "input"
      ],
      "input": {
        "type": "object",
        "properties": {
          "input": {}
        },
        "required": [
          "input"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SetupParse"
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
    "values": 1,
    "types": 1
  }
};
