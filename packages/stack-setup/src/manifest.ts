// The manifest of @mark1russell7/stack-setup 0.4.4, made from its types by `node scripts/wraps.ts generate`. Do not edit it.
import type { ExportsManifest } from "@procedures/compiler";

export const manifest: ExportsManifest = {
  "format": "procedures-exports/1",
  "package": "@mark1russell7/stack-setup",
  "version": "0.4.4",
  "entry": ".",
  "namespace": [
    "stack",
    "setup"
  ],
  "$defs": {
    "AllOf": {
      "type": "object",
      "properties": {
        "all": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Need"
          }
        }
      },
      "required": [
        "all"
      ]
    },
    "AnyOf": {
      "type": "object",
      "properties": {
        "any": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Need"
          }
        },
        "count": {
          "type": "number",
          "description": "The smallest count of the needs of the list that hold. The default is 1."
        }
      },
      "required": [
        "any"
      ]
    },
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
    "FirewallTarget": {
      "enum": [
        "ACCEPT",
        "DROP",
        "REJECT"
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
    "InstallAnswer": {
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
            "file": {
              "enum": [
                "answer.toml",
                "preseed.cfg"
              ]
            },
            "text": {
              "type": "string"
            }
          },
          "required": [
            "ok",
            "file",
            "text"
          ]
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
    "LayerParse_SetupLayer": {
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
    "LayerPiece_SetupLayer": {
      "type": "object",
      "properties": {
        "from": {
          "type": "string",
          "description": "The name of the fragment of the layer."
        },
        "layer": {
          "$ref": "#/$defs/SetupLayer",
          "description": "The layer that `parse` gave."
        }
      },
      "required": [
        "from",
        "layer"
      ]
    },
    "Need": {
      "anyOf": [
        {
          "type": "string"
        },
        {
          "$ref": "#/$defs/AnyOf"
        },
        {
          "$ref": "#/$defs/AllOf"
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
    "Part": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "kind": {
          "type": "string",
          "description": "The kind of the part, as one word. The core keeps no list of kinds: an add-on or a query selects parts by kind."
        },
        "name": {
          "type": "string",
          "description": "The name of the part for a person."
        },
        "needs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Need"
          },
          "description": "The needs of the part. The part works when each one holds. A part with no needs works."
        },
        "owner": {
          "type": "string",
          "description": "The `id` of the part that owns this part, for example a person or a team."
        }
      },
      "required": [
        "id",
        "kind"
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
    "ProfileOrder": {
      "type": "object",
      "properties": {
        "profiles": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Profile"
          },
          "description": "The profiles of the host in the order of the setup. It is empty when the needs have a cycle."
        },
        "cycles": {
          "type": "array",
          "items": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "description": "The names of the profiles in each cycle of the needs. Each cycle has two or more profiles."
        }
      },
      "required": [
        "profiles",
        "cycles"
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
    "RouterBridge": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name of the device of the bridge."
        },
        "ports": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The ports of the bridge, in order."
        }
      },
      "required": [
        "name",
        "ports"
      ]
    },
    "RouterDhcp": {
      "type": "object",
      "properties": {
        "network": {
          "type": "string",
          "description": "The name of the interface."
        },
        "start": {
          "type": "number",
          "description": "The first address of the pool, as the offset from the address of the network."
        },
        "limit": {
          "type": "number",
          "description": "The count of the addresses of the pool."
        },
        "leasetime": {
          "type": "string",
          "description": "The time of a lease, in the form of UCI. The default is `12h`."
        }
      },
      "required": [
        "network",
        "start",
        "limit"
      ]
    },
    "RouterFault": {
      "type": "object",
      "properties": {
        "level": {
          "enum": [
            "error",
            "warning"
          ]
        },
        "code": {
          "enum": [
            "router-address",
            "router-key",
            "router-name",
            "router-reference",
            "router-twice",
            "router-zone"
          ]
        },
        "at": {
          "type": "string"
        },
        "message": {
          "type": "string"
        }
      },
      "required": [
        "level",
        "code",
        "at",
        "message"
      ]
    },
    "RouterForwarding": {
      "type": "object",
      "properties": {
        "from": {
          "type": "string"
        },
        "to": {
          "type": "string"
        }
      },
      "required": [
        "from",
        "to"
      ]
    },
    "RouterInterface": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name: letters, digits and `_`. It is also the name of its UCI section."
        },
        "device": {
          "type": "string",
          "description": "The device of the interface: a bridge of the record or a port, for example `wan`."
        },
        "proto": {
          "enum": [
            "dhcp",
            "dhcpv6",
            "none",
            "static"
          ],
          "description": "`static` has a fixed address. `dhcp` and `dhcpv6` get an address from the link. `none` has no address."
        },
        "ipaddr": {
          "type": "string",
          "description": "The IPv4 address of a static interface, in the form of UCI, for example `192.168.1.1`."
        },
        "netmask": {
          "type": "string",
          "description": "The netmask of a static interface, for example `255.255.255.0`."
        },
        "ip6assign": {
          "type": "number",
          "description": "The length of the IPv6 prefix that the interface gets from the ULA prefix, for example `60`."
        }
      },
      "required": [
        "name",
        "device",
        "proto"
      ]
    },
    "RouterNetwork": {
      "type": "object",
      "properties": {
        "bridges": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RouterBridge"
          }
        },
        "interfaces": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RouterInterface"
          }
        },
        "dhcp": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RouterDhcp"
          }
        },
        "domain": {
          "type": "string",
          "description": "The local domain of DNS. The default is `lan`."
        },
        "upstream": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The DNS servers that the router asks. With no server, it asks the servers of the link."
        },
        "ulaPrefix": {
          "type": "string",
          "description": "The IPv6 ULA prefix of the router, for example `fd12:3456:789a::/48`."
        },
        "zones": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RouterZone"
          }
        },
        "forwardings": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RouterForwarding"
          }
        },
        "radios": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RouterRadio"
          }
        },
        "wifi": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RouterWifi"
          }
        }
      },
      "required": [
        "interfaces",
        "zones"
      ]
    },
    "RouterRadio": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name of the radio, for example `radio0`."
        },
        "band": {
          "enum": [
            "2g",
            "5g",
            "6g"
          ]
        },
        "channel": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "const": "auto"
            }
          ],
          "description": "The channel, or `auto`."
        },
        "country": {
          "type": "string",
          "description": "The code of the country, for example `US`."
        },
        "path": {
          "type": "string",
          "description": "The path of the radio on the board, from the image of the router."
        },
        "htmode": {
          "type": "string",
          "description": "The width of the channel, for example `HE80`."
        }
      },
      "required": [
        "name",
        "band",
        "channel",
        "country"
      ]
    },
    "RouterStepOptions": {
      "type": "object",
      "properties": {
        "prefix": {
          "type": "string",
          "description": "The start of the id of each step. The default is `uci`, so the ids are `uci-network`, `uci-dhcp`, `uci-firewall` and `uci-wireless`."
        }
      }
    },
    "RouterWifi": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name: letters, digits and `_`. It is also the name of its UCI section."
        },
        "radio": {
          "type": "string"
        },
        "network": {
          "type": "string",
          "description": "The interface of the Wi-Fi network."
        },
        "ssid": {
          "$ref": "#/$defs/SetupText"
        },
        "encryption": {
          "enum": [
            "none",
            "owe",
            "psk2",
            "sae",
            "sae-mixed"
          ],
          "description": "`sae` is WPA3, `psk2` is WPA2, and `sae-mixed` is both. `owe` encrypts with no key. `none` is open."
        },
        "key": {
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
          "description": "The key. It reads a variable, because a record holds no secret. `owe` and `none` have no key."
        },
        "hidden": {
          "type": "boolean",
          "description": "`true`: the router does not send the SSID."
        }
      },
      "required": [
        "name",
        "radio",
        "network",
        "ssid",
        "encryption"
      ]
    },
    "RouterZone": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string",
          "description": "The name: letters, digits and `_`, at most 11 characters."
        },
        "networks": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "The interfaces of the zone."
        },
        "input": {
          "$ref": "#/$defs/FirewallTarget"
        },
        "output": {
          "$ref": "#/$defs/FirewallTarget"
        },
        "forward": {
          "$ref": "#/$defs/FirewallTarget"
        },
        "masquerade": {
          "type": "boolean",
          "description": "`true` for a zone to the internet: the router changes the source address of the packets that go out (masquerade). The steps also add the rules of OpenWrt for such a zone: DHCP renew, DHCPv6, ping, IGMP, MLD and ICMPv6."
        }
      },
      "required": [
        "name",
        "networks",
        "input",
        "output",
        "forward"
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
    "SetupFault": {
      "type": "object",
      "properties": {
        "code": {
          "enum": [
            "setup-archive",
            "setup-cycle",
            "setup-empty",
            "setup-host",
            "setup-install",
            "setup-install-twice",
            "setup-mode",
            "setup-name",
            "setup-part",
            "setup-path",
            "setup-path-twice",
            "setup-profile-twice",
            "setup-program",
            "setup-secret-exposed",
            "setup-sha256",
            "setup-step-twice",
            "setup-swap-size",
            "setup-system",
            "setup-system-twice",
            "setup-text",
            "setup-uci",
            "setup-uci-twice",
            "setup-url",
            "setup-user-twice",
            "setup-variable",
            "setup-variable-twice",
            "setup-variable-unused"
          ],
          "description": "The code of the fault. The core and each add-on have their own codes."
        },
        "host": {
          "type": "string",
          "description": "The `id` of the host, for a fault of the steps of one host."
        },
        "level": {
          "enum": [
            "error",
            "warning"
          ]
        },
        "at": {
          "type": "string",
          "description": "The `id` of the record with the fault."
        },
        "message": {
          "type": "string",
          "description": "The fault in plain words, with the values."
        },
        "other": {
          "type": "string",
          "description": "The `id` of the second record of the fault. A fault of one record has none."
        }
      },
      "required": [
        "code",
        "level",
        "at",
        "message"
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
    "SetupScript": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": false
            },
            "faults": {
              "type": "array",
              "items": {
                "$ref": "#/$defs/SetupFault"
              }
            }
          },
          "required": [
            "ok",
            "faults"
          ]
        },
        {
          "type": "object",
          "properties": {
            "ok": {
              "const": true
            },
            "script": {
              "type": "string"
            }
          },
          "required": [
            "ok",
            "script"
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
    "Stack": {
      "type": "object",
      "properties": {
        "schema": {
          "const": "stack/1"
        },
        "parts": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Part"
          }
        },
        "layers": {
          "type": "object",
          "properties": {},
          "additionalProperties": {},
          "description": "The layers of the add-ons. The key of a layer is the name of its format, for example `spend/1`."
        }
      },
      "required": [
        "schema",
        "parts"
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
      "name": "changesAptSources",
      "path": [
        "stack",
        "setup",
        "changesAptSources"
      ],
      "description": "This function tells if a step changes a source or a key of `apt`: a file or a download in a folder of `APT_SOURCE_FOLDERS`.",
      "params": [
        "step"
      ],
      "input": {
        "type": "object",
        "properties": {
          "step": {
            "$ref": "#/$defs/Step"
          }
        },
        "required": [
          "step"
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
      "name": "changesOpenWrtSources",
      "path": [
        "stack",
        "setup",
        "changesOpenWrtSources"
      ],
      "description": "This function tells if a step changes a feed or a key of OpenWrt: a file step in a folder of `OPENWRT_SOURCE_FOLDERS`.",
      "params": [
        "step"
      ],
      "input": {
        "type": "object",
        "properties": {
          "step": {
            "$ref": "#/$defs/Step"
          }
        },
        "required": [
          "step"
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
      "name": "checkSetup",
      "path": [
        "stack",
        "setup",
        "checkSetup"
      ],
      "description": "This function gives each fault of a setup layer for a stack. A list with no error tells that the gate passes.",
      "params": [
        "layer",
        "stack"
      ],
      "input": {
        "type": "object",
        "properties": {
          "layer": {
            "$ref": "#/$defs/SetupLayer",
            "description": "The setup layer."
          },
          "stack": {
            "$ref": "#/$defs/Stack",
            "description": "The stack. Its parts and their needs give the hosts and the order."
          }
        },
        "required": [
          "layer",
          "stack"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/SetupFault"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "hasSetupError",
      "path": [
        "stack",
        "setup",
        "hasSetupError"
      ],
      "description": "This function tells if a list of faults has an error.",
      "params": [
        "faults"
      ],
      "input": {
        "type": "object",
        "properties": {
          "faults": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/SetupFault"
            }
          }
        },
        "required": [
          "faults"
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
      "name": "hostProfiles",
      "path": [
        "stack",
        "setup",
        "hostProfiles"
      ],
      "description": "This function gives the profiles of a layer that name a host, in the layer order.",
      "params": [
        "layer",
        "host"
      ],
      "input": {
        "type": "object",
        "properties": {
          "layer": {
            "$ref": "#/$defs/SetupLayer"
          },
          "host": {
            "type": "string"
          }
        },
        "required": [
          "layer",
          "host"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/Profile"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "hostSystem",
      "path": [
        "stack",
        "setup",
        "hostSystem"
      ],
      "description": "This function gives the system of a host: the system of its first system record, or `debian`.",
      "params": [
        "layer",
        "host"
      ],
      "input": {
        "type": "object",
        "properties": {
          "layer": {
            "$ref": "#/$defs/SetupLayer"
          },
          "host": {
            "type": "string"
          }
        },
        "required": [
          "layer",
          "host"
        ],
        "additionalProperties": false
      },
      "output": {
        "enum": [
          "debian",
          "openwrt"
        ]
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "initPath",
      "path": [
        "stack",
        "setup",
        "initPath"
      ],
      "description": "This function gives the path of the init script of a service of OpenWrt.",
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
        "type": "string"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "installAddress",
      "path": [
        "stack",
        "setup",
        "installAddress"
      ],
      "description": "The address of an install record in a fault: `install.` and the `id` of its host.",
      "params": [
        "install"
      ],
      "input": {
        "type": "object",
        "properties": {
          "install": {
            "$ref": "#/$defs/Install"
          }
        },
        "required": [
          "install"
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
      "name": "installAnswer",
      "path": [
        "stack",
        "setup",
        "installAnswer"
      ],
      "description": "This function gives the answer file of the install of a host: `answer.toml` for Proxmox VE, or `preseed.cfg` for Debian.",
      "params": [
        "layer",
        "host",
        "values"
      ],
      "input": {
        "type": "object",
        "properties": {
          "layer": {
            "$ref": "#/$defs/SetupLayer"
          },
          "host": {
            "type": "string"
          },
          "values": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "string"
            }
          }
        },
        "required": [
          "layer",
          "host",
          "values"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/InstallAnswer"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "installFormFaults",
      "path": [
        "stack",
        "setup",
        "installFormFaults"
      ],
      "description": "This function gives the faults of the form of an install record, each one as a message. The gate `checkSetup` gives them as faults.",
      "params": [
        "install"
      ],
      "input": {
        "type": "object",
        "properties": {
          "install": {
            "$ref": "#/$defs/Install"
          }
        },
        "required": [
          "install"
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
      "name": "installFqdn",
      "path": [
        "stack",
        "setup",
        "installFqdn"
      ],
      "description": "This function gives the full name of the host of an install record.",
      "params": [
        "install"
      ],
      "input": {
        "type": "object",
        "properties": {
          "install": {
            "$ref": "#/$defs/Install"
          }
        },
        "required": [
          "install"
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
      "name": "isArchiveFolder",
      "path": [
        "stack",
        "setup",
        "isArchiveFolder"
      ],
      "description": "This function tells if an archive step can replace a folder. The folder is the folder of an app, or a folder in it: `/opt/<name>`, `/srv/<name>` or `/usr/local/<name>`, where the FHS does not keep the name. The function refuses each other folder. A new folder in the place of a folder of the system breaks the host. A gate that cannot read a case does not pass it.",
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
      "name": "isVariableRead",
      "path": [
        "stack",
        "setup",
        "isVariableRead"
      ],
      "description": "This function tells if a value is a variable read: an object with a text field `$var` that is not a list.",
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
      "name": "joinSetup",
      "path": [
        "stack",
        "setup",
        "joinSetup"
      ],
      "description": "This function joins the setup layers of the fragments of a stack into one layer.",
      "params": [
        "pieces"
      ],
      "input": {
        "type": "object",
        "properties": {
          "pieces": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/LayerPiece_SetupLayer"
            },
            "description": "The layers, with the name of the fragment of each one, in the order of the fragments."
          }
        },
        "required": [
          "pieces"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/LayerParse_SetupLayer"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "profileOrder",
      "path": [
        "stack",
        "setup",
        "profileOrder"
      ],
      "description": "This function gives the profiles of a host in the order of the setup.",
      "params": [
        "layer",
        "stack",
        "host"
      ],
      "input": {
        "type": "object",
        "properties": {
          "layer": {
            "$ref": "#/$defs/SetupLayer",
            "description": "The setup layer."
          },
          "stack": {
            "$ref": "#/$defs/Stack",
            "description": "The stack."
          },
          "host": {
            "type": "string",
            "description": "The `id` of the host."
          }
        },
        "required": [
          "layer",
          "stack",
          "host"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/ProfileOrder"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "profilesBefore",
      "path": [
        "stack",
        "setup",
        "profilesBefore"
      ],
      "description": "This function gives, for each profile of a list, the positions of the profiles of the list that come before it. A profile comes after each other profile whose part is a needed part of its part. Two profiles of one part have no order.",
      "params": [
        "profiles",
        "stack"
      ],
      "input": {
        "type": "object",
        "properties": {
          "profiles": {
            "type": "array",
            "items": {
              "$ref": "#/$defs/Profile"
            },
            "description": "The profiles of one host."
          },
          "stack": {
            "$ref": "#/$defs/Stack",
            "description": "The stack. `neededParts` of the core gives the needs."
          }
        },
        "required": [
          "profiles",
          "stack"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "type": "array",
          "items": {
            "type": "number"
          }
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "routerFaults",
      "path": [
        "stack",
        "setup",
        "routerFaults"
      ],
      "description": "This function gives the faults of a router network. A network with no fault gives steps that UCI accepts. The function is pure.",
      "params": [
        "router"
      ],
      "input": {
        "type": "object",
        "properties": {
          "router": {
            "$ref": "#/$defs/RouterNetwork"
          }
        },
        "required": [
          "router"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/RouterFault"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "routerSteps",
      "path": [
        "stack",
        "setup",
        "routerSteps"
      ],
      "description": "This function gives the UCI steps of a router network. Each step holds one whole config: `network`, `dhcp` and `firewall`. A network with a radio also gets a step for `wireless`. Each step reloads its service. Give only a network with no fault of `routerFaults`. The function is pure.",
      "params": [
        "router",
        "options"
      ],
      "input": {
        "type": "object",
        "properties": {
          "router": {
            "$ref": "#/$defs/RouterNetwork"
          },
          "options": {
            "$ref": "#/$defs/RouterStepOptions"
          }
        },
        "required": [
          "router"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/UciStep"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "setupHosts",
      "path": [
        "stack",
        "setup",
        "setupHosts"
      ],
      "description": "This function gives each host of a layer once, in the order of its first profile.",
      "params": [
        "layer"
      ],
      "input": {
        "type": "object",
        "properties": {
          "layer": {
            "$ref": "#/$defs/SetupLayer"
          }
        },
        "required": [
          "layer"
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
      "name": "setupScript",
      "path": [
        "stack",
        "setup",
        "setupScript"
      ],
      "description": "This function gives the setup script of one host. The gate `checkSetup` comes first: a layer with an error gives no script.",
      "params": [
        "layer",
        "stack",
        "host"
      ],
      "input": {
        "type": "object",
        "properties": {
          "layer": {
            "$ref": "#/$defs/SetupLayer",
            "description": "The setup layer."
          },
          "stack": {
            "$ref": "#/$defs/Stack",
            "description": "The stack."
          },
          "host": {
            "type": "string",
            "description": "The `id` of the host."
          }
        },
        "required": [
          "layer",
          "stack",
          "host"
        ],
        "additionalProperties": false
      },
      "output": {
        "$ref": "#/$defs/SetupScript"
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "shellWord",
      "path": [
        "stack",
        "setup",
        "shellWord"
      ],
      "description": "This function gives one word of the shell for a text. A literal part is quoted with `escapeShell` of `@mark1russell7/text/shell`. A variable part is `\"$NAME\"`. Thus the shell expands only the variables of the text.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "$ref": "#/$defs/SetupText"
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
      "name": "stepAddress",
      "path": [
        "stack",
        "setup",
        "stepAddress"
      ],
      "description": "This function gives the address of a step: the name of its profile, a point and its `id`.",
      "params": [
        "profile",
        "step"
      ],
      "input": {
        "type": "object",
        "properties": {
          "profile": {
            "$ref": "#/$defs/Profile"
          },
          "step": {
            "$ref": "#/$defs/Step"
          }
        },
        "required": [
          "profile",
          "step"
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
      "name": "stepPaths",
      "path": [
        "stack",
        "setup",
        "stepPaths"
      ],
      "description": "This function gives the paths that a step writes. Two steps of one host cannot write one path. A UCI step writes only some sections of its config, so it has no path. The path of the unit of a service comes from the system of the host. The default system is `debian`.",
      "params": [
        "step",
        "system"
      ],
      "input": {
        "type": "object",
        "properties": {
          "step": {
            "$ref": "#/$defs/Step"
          },
          "system": {
            "enum": [
              "debian",
              "openwrt"
            ]
          }
        },
        "required": [
          "step"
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
      "name": "stepTexts",
      "path": [
        "stack",
        "setup",
        "stepTexts"
      ],
      "description": "This function gives each text of a step, for a walk over its variables. The input of a command is the last text.",
      "params": [
        "step"
      ],
      "input": {
        "type": "object",
        "properties": {
          "step": {
            "$ref": "#/$defs/Step"
          }
        },
        "required": [
          "step"
        ],
        "additionalProperties": false
      },
      "output": {
        "type": "array",
        "items": {
          "$ref": "#/$defs/SetupText"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "textParts",
      "path": [
        "stack",
        "setup",
        "textParts"
      ],
      "description": "This function gives the parts of a text: each string and each variable read, in order.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "$ref": "#/$defs/SetupText"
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
          "anyOf": [
            {
              "type": "string"
            },
            {
              "$ref": "#/$defs/VariableRead"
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
      "name": "textVariables",
      "path": [
        "stack",
        "setup",
        "textVariables"
      ],
      "description": "This function gives the names of the variables that a text reads, in order, with no repeat.",
      "params": [
        "text"
      ],
      "input": {
        "type": "object",
        "properties": {
          "text": {
            "$ref": "#/$defs/SetupText"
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
          "type": "string"
        }
      },
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "uciPath",
      "path": [
        "stack",
        "setup",
        "uciPath"
      ],
      "description": "This function gives the path of the file of a UCI config.",
      "params": [
        "config"
      ],
      "input": {
        "type": "object",
        "properties": {
          "config": {
            "type": "string"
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
      "effects": {
        "reads": [],
        "writes": []
      }
    },
    {
      "name": "unitPath",
      "path": [
        "stack",
        "setup",
        "unitPath"
      ],
      "description": "This function gives the path of the unit file of a service.",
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
        "type": "string"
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
    "values": 15,
    "types": 44
  }
};
