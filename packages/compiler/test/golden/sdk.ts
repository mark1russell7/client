/**
 * The typed SDK of 14 procedures. @procedures/compiler wrote this file from the manifest f8fb1df0e4567f96 (procedures.manifest/1). Do not edit it: write it again from the manifest.
 */

/** The input of `__proto__.get`. */
export type ProtoGetInput = Record<string, never>;

/** The output of `__proto__.get`. */
export type ProtoGetOutput = string;

/** The input of `a-b`. */
export type AB_fab9549cInput = Record<string, never>;

/** The output of `a-b`. */
export type AB_fab9549cOutput = number;

/** The input of `a.b`. */
export type AB_941e9716Input = Record<string, never>;

/** The output of `a.b`. */
export type AB_941e9716Output = string;

/** The input of `config.get`. */
export type ConfigGetInput = {
  key: string;
};

/** The output of `config.get`. */
export type ConfigGetOutput = {
  [key: string]: string;
};

/** The input of `files.read`. */
export type FilesReadInput = {
  /** The path of the file */
  path: string;
  /** The encoding of the content */
  encoding?: "utf8" | "base64" | undefined;
};

/** The output of `files.read`. */
export type FilesReadOutput = {
  content: string;
  /** The size in bytes */
  size: number;
};

/** The input of `files.watch`. */
export type FilesWatchInput = {
  path: string;
};

/** One item of the stream of `files.watch`. */
export type FilesWatchOutput = {
  event: string;
};

/** The input of `files.write`. */
export type FilesWriteInput = {
  path: string;
  content: string;
  "mode-bits"?: number | undefined;
  "2fa"?: boolean | undefined;
};

/** The output of `files.write`. */
export type FilesWriteOutput = {
  written: true;
};

/** The input of `jobs.list`. */
export type JobsListInput = {
  state?: "queued" | "done" | undefined;
};

/** The output of `jobs.list`. */
export type JobsListOutput = Array<{
  id: string;
  state: "queued" | "done" | null;
}>;

/** The input of `jobs.list.count`. */
export type JobsListCountInput = {
  [key: string]: unknown;
};

/** The output of `jobs.list.count`. */
export type JobsListCountOutput = {
  count: number;
};

/** The input of `math.add`. */
export type MathAddInput = {
  a: number;
  b: number;
};

/** The output of `math.add`. */
export type MathAddOutput = number;

/** The input of `misc.any`. */
export type MiscAnyInput = unknown;

/** The output of `misc.any`. */
export type MiscAnyOutput = unknown;

/** The input of `misc.old`. */
export type MiscOldInput = unknown;

/** The output of `misc.old`. */
export type MiscOldOutput = unknown;

/** The definition `All` of `TreeRootInput`. */
export type TreeRootInput_All = {
  depth?: number | undefined;
};

/** The input of `tree.root`. */
export type TreeRootInput = TreeRootInput_All;

/** The output of `tree.root`. */
export type TreeRootOutput = [string, (string | number)?];

/** The definition `Node` of `TreeWalkInput`. */
export type TreeWalkInput_Node = {
  name: string;
  children?: Array<TreeWalkInput_Node> | undefined;
};

/** The definition `line range` of `TreeWalkInput`. */
export type TreeWalkInput_LineRange = {
  from: number;
  to?: number | undefined;
};

/** The input of `tree.walk`. */
export type TreeWalkInput = {
  root: TreeWalkInput_Node;
  next?: TreeWalkInput | undefined;
  "line range"?: TreeWalkInput_LineRange | undefined;
};

/** The definition `Loop` of `TreeWalkOutput`. */
export type TreeWalkOutput_Loop = unknown;

/** The output of `tree.walk`. */
export type TreeWalkOutput = TreeWalkOutput_Loop;

/** A client that calls a procedure by its path: `ctx.client` of a procedure handler, or an adapter of a `Client`. */
export interface SdkClient {
  call(path: string[], input: unknown): Promise<unknown>;
  /** The stream of a procedure that can continue without an end. A client without it cannot start these procedures. */
  stream?(path: string[], input: unknown): AsyncIterable<unknown>;
}

/** The methods of the procedures, at `sdk.<namespace>.<name>`. */
export interface Sdk {
  readonly __proto__: {
    /** Get a value */
    readonly get: (input?: ProtoGetInput) => Promise<ProtoGetOutput>;
  };
  readonly "a-b": (input?: AB_fab9549cInput) => Promise<AB_fab9549cOutput>;
  readonly a: {
    readonly b: (input?: AB_941e9716Input) => Promise<AB_941e9716Output>;
  };
  readonly config: {
    readonly get: (input: ConfigGetInput) => Promise<ConfigGetOutput>;
  };
  readonly files: {
    /** Read a file */
    readonly read: (input: FilesReadInput) => Promise<FilesReadOutput>;
    /** Watch a file */
    readonly watch: (input: FilesWatchInput) => AsyncIterable<FilesWatchOutput>;
    /** Write a file. A comment end *\/ in a description stays in the comment. */
    readonly write: (input: FilesWriteInput) => Promise<FilesWriteOutput>;
  };
  readonly jobs: {
    /** List the jobs */
    readonly list: ((input?: JobsListInput) => Promise<JobsListOutput>) & {
      /** Count the jobs */
      readonly count: (input?: JobsListCountInput) => Promise<JobsListCountOutput>;
    };
  };
  readonly math: {
    /** Add two numbers */
    readonly add: (input: MathAddInput) => Promise<MathAddOutput>;
  };
  readonly misc: {
    /** @deprecated */
    readonly any: (input?: MiscAnyInput) => Promise<MiscAnyOutput>;
    /**
     * Use misc.any
     * @deprecated
     */
    readonly old: (input?: MiscOldInput) => Promise<MiscOldOutput>;
  };
  readonly tree: {
    readonly root: (input?: TreeRootInput) => Promise<TreeRootOutput>;
    readonly walk: (input: TreeWalkInput) => Promise<TreeWalkOutput>;
  };
}

/** This function gives a function with the members of a namespace (a path that is a procedure and a namespace). */
function withMembers<F extends object, M extends object>(fn: F, members: M): F & M {
  for (const [key, value] of Object.entries(members)) Object.defineProperty(fn, key, { value, enumerable: true });
  return fn as F & M;
}

/** This function gives the SDK: each method calls `client.call(path, input)`. */
export function createSdk(client: SdkClient): Sdk {
  const call = <T>(path: string[], input: unknown): Promise<T> => client.call(path, input) as Promise<T>;
  const stream = <T>(path: string[], input: unknown): AsyncIterable<T> => {
    if (!client.stream) throw new Error(`The client has no stream(), and ${path.join(".")} is a stream with no end`);
    return client.stream(path, input) as AsyncIterable<T>;
  };
  return {
    ["__proto__"]: {
      get: (input?: ProtoGetInput): Promise<ProtoGetOutput> => call(["__proto__", "get"], input ?? {}),
    },
    "a-b": (input?: AB_fab9549cInput): Promise<AB_fab9549cOutput> => call(["a-b"], input ?? {}),
    a: {
      b: (input?: AB_941e9716Input): Promise<AB_941e9716Output> => call(["a", "b"], input ?? {}),
    },
    config: {
      get: (input: ConfigGetInput): Promise<ConfigGetOutput> => call(["config", "get"], input),
    },
    files: {
      read: (input: FilesReadInput): Promise<FilesReadOutput> => call(["files", "read"], input),
      watch: (input: FilesWatchInput): AsyncIterable<FilesWatchOutput> => stream(["files", "watch"], input),
      write: (input: FilesWriteInput): Promise<FilesWriteOutput> => call(["files", "write"], input),
    },
    jobs: {
      list: withMembers((input?: JobsListInput): Promise<JobsListOutput> => call(["jobs", "list"], input ?? {}), {
        count: (input?: JobsListCountInput): Promise<JobsListCountOutput> => call(["jobs", "list", "count"], input ?? {}),
      }),
    },
    math: {
      add: (input: MathAddInput): Promise<MathAddOutput> => call(["math", "add"], input),
    },
    misc: {
      any: (input?: MiscAnyInput): Promise<MiscAnyOutput> => call(["misc", "any"], input),
      old: (input?: MiscOldInput): Promise<MiscOldOutput> => call(["misc", "old"], input),
    },
    tree: {
      root: (input?: TreeRootInput): Promise<TreeRootOutput> => call(["tree", "root"], input ?? {}),
      walk: (input: TreeWalkInput): Promise<TreeWalkOutput> => call(["tree", "walk"], input),
    },
  };
}
