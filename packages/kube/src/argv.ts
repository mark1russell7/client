/**
 * The argument lists of `kubectl` and `kind`, as pure functions with no process. Each value goes in the form
 * `--flag=value`, or its schema refuses a first `-`. So no program can read a value as an option.
 */

import * as z from "zod";

/** The name of an object, for example `web-7d9c` or `system:node` */
export const NameSchema: z.ZodString = z.string().max(253).regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/, "a name starts with a letter or a digit, and has only letters, digits and . _ : -");

/** One kind of object, for example `pods`, `deployment` or `leases.coordination.k8s.io` */
export const KindSchema: z.ZodString = z.string().max(253).regex(/^[A-Za-z][A-Za-z0-9.-]*$/, "a kind is one word, for example pods or deployments.apps");

/** A selector of labels or of fields, for example `app=web,tier!=test` */
export const SelectorSchema: z.ZodString = z
  .string()
  .min(1)
  .max(2_000)
  .refine((text) => !text.includes("\0"), "a selector has no NUL character");

/** The name of a kind cluster: the rule of `kind` */
export const ClusterNameSchema: z.ZodString = z.string().max(50).regex(/^[a-z0-9][a-z0-9.-]*$/, "a cluster name has small letters, digits and . -");

/** The reference of a container image */
export const ImageSchema: z.ZodString = z.string().max(512).regex(/^[A-Za-z0-9][A-Za-z0-9._:/@-]*$/, "an image is a reference, for example registry.example.com/web:1.2");

/** The key of a label or an annotation */
const KeySchema = z.string().max(317).regex(/^[A-Za-z0-9][A-Za-z0-9._/-]*$/, "a key starts with a letter or a digit");

/** The new values of labels or annotations. The value `null` removes the key. */
export const MarksSchema: z.ZodRecord<z.ZodString, z.ZodNullable<z.ZodString>> = z.record(KeySchema, z.string().max(256_000).nullable());

/** The connection of a `kubectl` command */
export interface ConnectionOptions {
  /** The path of the kubeconfig file. Without it, `kubectl` uses its default. */
  readonly kubeconfig?: string | undefined;
  /** The context of the kubeconfig file. Without it, `kubectl` uses the current context. */
  readonly context?: string | undefined;
  readonly namespace?: string | undefined;
}

/** The objects that a command reads or changes: one name, a selector, or each object of the kind */
export interface TargetOptions {
  readonly kind: string;
  readonly name?: string | undefined;
  readonly selector?: string | undefined;
}

const flag = (name: string, value: string | number | boolean | undefined): string[] => (value === undefined ? [] : [`--${name}=${value}`]);

/** This function gives the options of the cluster, for the start of each command. */
export function connectionArgs({ kubeconfig, context, namespace }: ConnectionOptions): string[] {
  return [...flag("kubeconfig", kubeconfig), ...flag("context", context), ...flag("namespace", namespace)];
}

/** This function gives the words of a target: `pod/web`, or a kind with its selector or with `--all`. */
export function targetArgs({ kind, name, selector }: TargetOptions): string[] {
  if (name !== undefined) return [`${kind}/${name}`];
  return selector === undefined ? [kind, "--all"] : [kind, `--selector=${selector}`];
}

/** The options of a read of objects */
export interface GetOptions extends TargetOptions {
  readonly allNamespaces?: boolean | undefined;
  readonly fieldSelector?: string | undefined;
}

export function getArgs({ kind, name, selector, allNamespaces, fieldSelector }: GetOptions): string[] {
  return ["get", name === undefined ? kind : `${kind}/${name}`, ...flag("selector", selector), ...flag("field-selector", fieldSelector), ...(allNamespaces === true ? ["--all-namespaces"] : []), "--ignore-not-found", "--output=json"];
}

export function applyArgs(dryRun: boolean): string[] {
  return ["apply", ...(dryRun ? ["--dry-run=server"] : []), "--filename=-"];
}

export function deleteArgs(target: TargetOptions, options: { wait: boolean; timeoutSeconds: number }): string[] {
  return ["delete", ...targetArgs(target), "--ignore-not-found", `--wait=${options.wait}`, `--timeout=${options.timeoutSeconds}s`, "--output=name"];
}

export function waitArgs(target: TargetOptions, condition: string, timeoutSeconds: number): string[] {
  return ["wait", ...targetArgs(target), `--for=${condition}`, `--timeout=${timeoutSeconds}s`, "--output=name"];
}

/** The options of a read of logs */
export interface LogsOptions {
  readonly kind: string;
  readonly name?: string | undefined;
  readonly selector?: string | undefined;
  readonly container?: string | undefined;
  readonly tail: number;
  readonly sinceSeconds?: number | undefined;
  readonly previous?: boolean | undefined;
  readonly timestamps?: boolean | undefined;
}

export function logsArgs({ kind, name, selector, container, tail, sinceSeconds, previous, timestamps }: LogsOptions): string[] {
  return [
    "logs",
    ...(name === undefined ? [] : [`${kind}/${name}`]),
    ...flag("selector", selector),
    ...(container === undefined ? ["--all-containers"] : [`--container=${container}`]),
    `--tail=${tail}`,
    ...(sinceSeconds === undefined ? [] : [`--since=${sinceSeconds}s`]),
    ...(previous === true ? ["--previous"] : []),
    ...(timestamps === true ? ["--timestamps"] : []),
    ...(selector === undefined ? [] : ["--prefix"]),
  ];
}

/** This function gives the words of new labels or annotations. A value of `null` gives `key-`, which removes the key. */
export function markArgs(verb: "label" | "annotate", target: TargetOptions, values: Readonly<Record<string, string | null>>): string[] {
  return [verb, ...targetArgs(target), ...Object.entries(values).map(([key, value]) => (value === null ? `${key}-` : `${key}=${value}`)), "--overwrite", "--output=name"];
}

export function drainArgs(node: string, options: { deleteEmptyDirData: boolean; podSelector?: string | undefined; timeoutSeconds: number }): string[] {
  return ["drain", node, "--ignore-daemonsets", ...(options.deleteEmptyDirData ? ["--delete-emptydir-data"] : []), ...flag("pod-selector", options.podSelector), `--timeout=${options.timeoutSeconds}s`];
}

/** The options of a new kind cluster */
export interface CreateClusterOptions {
  readonly name: string;
  readonly image?: string | undefined;
  /** True when the standard input has a cluster configuration */
  readonly config: boolean;
  readonly waitSeconds: number;
  readonly kubeconfig?: string | undefined;
}

export function createClusterArgs({ name, image, config, waitSeconds, kubeconfig }: CreateClusterOptions): string[] {
  return ["create", "cluster", `--name=${name}`, ...flag("image", image), ...(config ? ["--config=-"] : []), `--wait=${waitSeconds}s`, ...flag("kubeconfig", kubeconfig)];
}
