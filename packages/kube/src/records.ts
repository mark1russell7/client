/**
 * The records of a cluster, and the pure parsers of the output of `kubectl` and `kind`, with no process.
 *
 * A record has the facts that a page or a check uses. It has no environment value, no annotation and no data of a
 * secret. A parser leaves out a field that the object does not have.
 */

import { arrayOf, booleanOf, fieldOf, isRecord, numberOf, readRecord, readText, recordOf, textOf, type Fields } from "@mark1russell7/optional/read";

/** The output of `kubectl` or `kind` is not the output of the command. */
export class KubeOutputError extends Error {
  /** The code of the error, for a check without `instanceof` */
  readonly code = "KUBE_OUTPUT" as const;
  override readonly name: string = "KubeOutputError";
}

/** One object of the Kubernetes API, as JSON */
export type KubeObject = Record<string, unknown>;

/** A node of the cluster */
export interface NodeRecord {
  name: string;
  ready: boolean;
  /** False after `kubectl cordon` */
  schedulable: boolean;
  /** The roles of the labels `node-role.kubernetes.io/<role>` */
  roles: string[];
  version?: string;
  internalIp?: string;
  /** The conditions with a problem, for example `MemoryPressure` */
  problems: string[];
  created?: string;
}

/** A pod */
export interface PodRecord {
  namespace: string;
  name: string;
  phase: string;
  node?: string;
  ip?: string;
  containers: number;
  ready: number;
  /** The restarts of all containers together */
  restarts: number;
  /** The reason of a container that waits, for example `CrashLoopBackOff` */
  waiting?: string;
  owner?: { kind: string; name: string };
  created?: string;
}

/** A deployment, a stateful set or a daemon set */
export interface WorkloadRecord {
  kind: string;
  namespace: string;
  name: string;
  desired: number;
  ready: number;
  updated: number;
  available: number;
  images: string[];
  created?: string;
}

/** A service */
export interface ServiceRecord {
  namespace: string;
  name: string;
  type: string;
  clusterIp?: string;
  /** The addresses and the names that the load balancer gave */
  external: string[];
  ports: { name?: string; port: number; protocol: string; nodePort?: number }[];
  selector: Record<string, string>;
  created?: string;
}

/** An event of the cluster */
export interface EventRecord {
  namespace: string;
  type: string;
  reason: string;
  message: string;
  count: number;
  object: { kind: string; name: string };
  last?: string;
}

/** This function gives the record with no field that is `undefined`. */
function filled<T extends object>(record: { [Key in keyof T]: T[Key] | undefined }): T {
  return Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined)) as T;
}

/** This function gives the value of a path of keys. */
const at = (value: unknown, ...keys: string[]): unknown => keys.reduce<unknown>((inner, key) => fieldOf(inner, key), value);

/** This function gives the records of a list field. An object with no such list gives an empty list. */
const listAt = (value: unknown, ...keys: string[]): readonly Fields[] => arrayOf({ list: at(value, ...keys) }, "list", readRecord) ?? [];

const nameOf = (object: KubeObject): string => {
  const name = textOf(object["metadata"], "name");
  if (name === undefined) throw new KubeOutputError("An object of kubectl has no name");
  return name;
};
const namespaceOf = (object: KubeObject): string => textOf(object["metadata"], "namespace") ?? "";
const createdOf = (object: KubeObject): string | undefined => textOf(object["metadata"], "creationTimestamp");

/** This function reads the JSON of `kubectl get`: a list, one object, or no output for no object. */
export function parseObjects(stdout: string): KubeObject[] {
  if (stdout.trim() === "") return [];
  let value: unknown;
  try {
    value = JSON.parse(stdout);
  } catch {
    throw new KubeOutputError("kubectl gave no JSON");
  }
  if (!isRecord(value)) throw new KubeOutputError("The JSON of kubectl is not an object");
  const items = value["items"];
  if (items === undefined) return [value];
  if (!Array.isArray(items) || !items.every(isRecord)) throw new KubeOutputError("The list of kubectl has an item that is not an object");
  return items;
}

const ROLE = "node-role.kubernetes.io/";

/** This function gives the record of a `Node`. */
export function nodeRecord(object: KubeObject): NodeRecord {
  const conditions = listAt(object, "status", "conditions");
  const labels = Object.keys(recordOf(object["metadata"], "labels") ?? {});
  return filled<NodeRecord>({
    name: nameOf(object),
    ready: conditions.some((one) => one["type"] === "Ready" && one["status"] === "True"),
    schedulable: booleanOf(object["spec"], "unschedulable") !== true,
    roles: labels.filter((label) => label.startsWith(ROLE)).map((label) => label.slice(ROLE.length)).sort(),
    version: textOf(at(object, "status", "nodeInfo"), "kubeletVersion"),
    internalIp: textOf(listAt(object, "status", "addresses").find((address) => address["type"] === "InternalIP"), "address"),
    problems: conditions.filter((one) => one["type"] !== "Ready" && one["status"] === "True").map((one) => String(one["type"])),
    created: createdOf(object),
  });
}

/** This function gives the record of a `Pod`. */
export function podRecord(object: KubeObject): PodRecord {
  const statuses = listAt(object, "status", "containerStatuses");
  const owner = listAt(object, "metadata", "ownerReferences").find((one) => one["controller"] === true);
  const waiting = [...listAt(object, "status", "initContainerStatuses"), ...statuses].map((one) => textOf(at(one, "state", "waiting"), "reason")).find((reason) => reason !== undefined);
  return filled<PodRecord>({
    namespace: namespaceOf(object),
    name: nameOf(object),
    phase: textOf(object["status"], "phase") ?? "Unknown",
    node: textOf(object["spec"], "nodeName"),
    ip: textOf(object["status"], "podIP"),
    containers: listAt(object, "spec", "containers").length,
    ready: statuses.filter((one) => one["ready"] === true).length,
    restarts: statuses.reduce((sum, one) => sum + (numberOf(one, "restartCount") ?? 0), 0),
    waiting,
    owner: owner === undefined ? undefined : { kind: textOf(owner, "kind") ?? "", name: textOf(owner, "name") ?? "" },
    created: createdOf(object),
  });
}

/** This function gives the record of a `Deployment`, a `StatefulSet` or a `DaemonSet`. */
export function workloadRecord(object: KubeObject): WorkloadRecord {
  const { status } = object;
  const kind = textOf(object, "kind") ?? "";
  const daemon = kind === "DaemonSet";
  const count = (name: string): number => numberOf(status, name) ?? 0;
  return filled<WorkloadRecord>({
    kind,
    namespace: namespaceOf(object),
    name: nameOf(object),
    // The API server gives a deployment with no `replicas` the value 1
    desired: daemon ? count("desiredNumberScheduled") : (numberOf(object["spec"], "replicas") ?? 1),
    ready: count(daemon ? "numberReady" : "readyReplicas"),
    updated: count(daemon ? "updatedNumberScheduled" : "updatedReplicas"),
    available: count(daemon ? "numberAvailable" : "availableReplicas"),
    images: listAt(object, "spec", "template", "spec", "containers").flatMap((container) => textOf(container, "image") ?? []),
    created: createdOf(object),
  });
}

/** This function gives the record of a `Service`. */
export function serviceRecord(object: KubeObject): ServiceRecord {
  const { spec } = object;
  const clusterIp = textOf(spec, "clusterIP");
  return filled<ServiceRecord>({
    namespace: namespaceOf(object),
    name: nameOf(object),
    type: textOf(spec, "type") ?? "ClusterIP",
    // A headless service has the word None in place of an address
    clusterIp: clusterIp === "None" || clusterIp === "" ? undefined : clusterIp,
    external: listAt(object, "status", "loadBalancer", "ingress").flatMap((one) => textOf(one, "ip") ?? textOf(one, "hostname") ?? []),
    ports: listAt(spec, "ports").flatMap((one) => {
      const port = numberOf(one, "port");
      return port === undefined ? [] : [filled<ServiceRecord["ports"][number]>({ name: textOf(one, "name"), port, protocol: textOf(one, "protocol") ?? "TCP", nodePort: numberOf(one, "nodePort") })];
    }),
    selector: Object.fromEntries(Object.entries(recordOf(spec, "selector") ?? {}).filter((entry): entry is [string, string] => readText(entry[1]) !== undefined)),
    created: createdOf(object),
  });
}

/** This function gives the record of an `Event`, in the form of `v1` or of `events.k8s.io/v1`. */
export function eventRecord(object: KubeObject): EventRecord {
  const about = object["involvedObject"] ?? object["regarding"];
  return filled<EventRecord>({
    namespace: namespaceOf(object),
    type: textOf(object, "type") ?? "Normal",
    reason: textOf(object, "reason") ?? "",
    message: textOf(object, "message") ?? textOf(object, "note") ?? "",
    count: numberOf(object["series"], "count") ?? numberOf(object, "count") ?? 1,
    object: { kind: textOf(about, "kind") ?? "", name: textOf(about, "name") ?? "" },
    last: textOf(object["series"], "lastObservedTime") ?? textOf(object, "lastTimestamp") ?? textOf(object, "eventTime") ?? createdOf(object),
  });
}

/** One line of `kubectl apply`: the object and what happened to it */
export interface AppliedRecord {
  /** The kind and the name, for example `deployment.apps/web` */
  object: string;
  action: "created" | "configured" | "unchanged" | "serverside-applied";
}

/** This function reads the lines of `kubectl apply`. A line of a warning is no object. */
export function parseApplied(stdout: string): AppliedRecord[] {
  return stdout.split("\n").flatMap((line) => {
    const match = /^([^\s/]+\/\S+) (created|configured|unchanged|serverside-applied)(?: \(server dry run\))?\r?$/.exec(line);
    return match === null ? [] : [{ object: match[1]!, action: match[2] as AppliedRecord["action"] }];
  });
}

/** This function reads an output of `--output=name`: one object on each line. */
export function parseNames(stdout: string): string[] {
  return stdout.split("\n").map((line) => line.trim()).filter((line) => /^[^\s/]+\/\S+$/.test(line));
}

/** This function reads `kubectl version --output=json`. The server is absent when the command asked only for the client. */
export function parseKubectlVersion(stdout: string): { client: string; server?: string } {
  const [versions] = parseObjects(stdout);
  const client = textOf(at(versions, "clientVersion"), "gitVersion");
  if (client === undefined) throw new KubeOutputError("The output of kubectl has no client version");
  return filled<{ client: string; server?: string }>({ client, server: textOf(at(versions, "serverVersion"), "gitVersion") });
}

/** This function reads `kind get clusters`. With no cluster, `kind` writes a sentence to the standard error. */
export function parseClusters(stdout: string): string[] {
  return stdout.split("\n").map((line) => line.trim()).filter((line) => /^[a-z0-9][a-z0-9.-]*$/.test(line));
}

/** This function reads `kind version`, for example `kind v0.30.0 go1.24.6 linux/amd64`. */
export function parseKindVersion(stdout: string): string | undefined {
  return /^kind (v\S+)/m.exec(stdout)?.[1];
}
