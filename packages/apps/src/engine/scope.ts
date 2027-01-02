/**
 * The scope of the code of an app: a handler of a folder app gets only the calls that its needs give. The module has no I/O.
 *
 * - The export of a handler module is a factory (`AppProcedureFactory`). It gets the SDK and gives a procedure of `@procedures/client`.
 *   The SDK sets the path of the procedure, so an app cannot take the path of another procedure. The path is the same for
 *   each app, because the metrics of `@procedures/client` have it. Thus no metric has the name of an app or of a workspace.
 * - `ctx.client` of the handler is a narrowed client. It sends a call only when the needs of the app have the right of the procedure.
 *   The manifest must also name the procedure in `calls`, and the call must stay in the workspace of the app.
 * - The call then goes through the client of the caller. Thus a call has only the rights that the app and the caller both have.
 * - One refused call refuses the whole call of the app. A handler that catches the refusal does not hide it.
 *
 * The handler runs in the process of the host, so the scope is not a sandbox. A person reviews the files of a folder app.
 */

import * as z from "zod";
import { isRecord } from "@mark1russell7/optional/read";
import { createEventBus, createProcedure, invokeProcedure, outputValue, pathToKey, ProcedureRegistry, zodAdapter, type AnyProcedure, type NestedCallOptions, type ProcedureContext, type ProcedurePath } from "@procedures/client";
import { DEFAULT_APP_RIGHTS, type AppRights } from "../families.js";
import type { AppOwnProcedure } from "../types.js";
import { AppCodeError } from "./errors.js";

/** The SDK that the factory of a handler gets. */
export interface AppSdk {
  /** This function starts the builder of the procedure. The path is set. */
  readonly procedure: () => ReturnType<ReturnType<typeof createProcedure>["path"]>;
  /** The schema library of the host. */
  readonly z: typeof z;
  /** This function makes a zod schema a schema of a procedure. */
  readonly zodAdapter: typeof zodAdapter;
}

/** The export of a handler module: it makes the procedure of one operation. */
export type AppProcedureFactory = (sdk: AppSdk) => AnyProcedure;

/** The path of each own procedure of an app. No procedure of the platform has it, and no app can call it. */
export const APP_CODE_PATH: ProcedurePath = ["apps", "code"];

/** The place of one operation of an app. */
export interface AppCodePlace {
  /** The id of the workspace. */
  readonly workspace: string;
  /** The name of the app. */
  readonly name: string;
}

/** The host of the code of the folder apps. */
export interface AppCodeHost {
  /** The names of the procedures of the platform that the host opens to the code of an app. The input of each one names its workspace. */
  readonly open: ReadonlySet<string>;
  /** The rules of the rights of the host, as `appRightsOf` gives them for its registry. The default is the list `APP_FAMILIES`. */
  readonly appRights?: AppRights | undefined;
  /**
   * This function gives the factory of an own procedure of an app. An `AppCodeError` tells the caller what is wrong with the code.
   * Each other error is a failure of the host, and the caller does not get its words.
   */
  readonly load: (place: AppCodePlace, part: AppOwnProcedure) => AppProcedureFactory | Promise<AppProcedureFactory>;
}

/** The scope of one call of an app. */
export interface AppScope {
  /** The workspace that each nested call stays in. */
  readonly workspace: string;
  /** The rights of the call. */
  readonly rights: readonly string[];
  /** The procedures of the platform that the manifest names for the handler. */
  readonly calls: readonly string[];
  /** The procedures of the platform that the host opens to an app. */
  readonly open: ReadonlySet<string>;
  /** The rules of the rights of the host. The default is the list `APP_FAMILIES`. */
  readonly appRights?: AppRights | undefined;
}

/** The parts of the context of a call that the code of an app needs. */
export type AppCallContext = Pick<ProcedureContext, "client"> & Partial<Pick<ProcedureContext, "signal" | "capability">>;

/** The refusal of a call of a handler outside its scope. */
export class AppScopeRefusal extends Error {
  override readonly name = "AppScopeRefusal";
  /** The code of the error. */
  readonly code = "FORBIDDEN";
  /** The same call gets the same refusal. */
  readonly retryable = false;
  /** The procedure that the handler called. */
  readonly procedure: string;
  constructor(procedure: string, reason: string) {
    super(`The app called "${procedure}" outside its needs. ${reason}`);
    this.procedure = procedure;
  }
}

/** This function gives the input of a nested call in the workspace of the scope, or the refusal. */
function admit({ workspace, rights, calls, open, appRights = DEFAULT_APP_RIGHTS }: AppScope, path: ProcedurePath, input: unknown): Readonly<Record<string, unknown>> | AppScopeRefusal {
  const name = pathToKey(path);
  const reason = appRights.refusalOfCall(rights, name, open);
  if (reason !== undefined) return new AppScopeRefusal(name, reason);
  if (!calls.includes(name)) return new AppScopeRefusal(name, "The manifest does not name it in the calls of the procedure.");
  const given = isRecord(input) ? input : {};
  if (given["workspace"] !== undefined && given["workspace"] !== workspace) return new AppScopeRefusal(name, "An app stays in its workspace.");
  return { ...given, workspace };
}

/**
 * This function gives the client of a handler: each call passes the scope first. The client has no `stream`.
 *
 * @param client - The client of the caller.
 * @param scope - The scope of the call.
 * @param refused - A function that gets each refusal, also a refusal that the handler catches.
 * @param signal - The signal of the call. After its abort the client sends no call, so a handler that goes on writes nothing more.
 */
export function narrowedClient(client: ProcedureContext["client"], scope: AppScope, refused: (refusal: AppScopeRefusal) => void = () => undefined, signal?: ProcedureContext["signal"]): ProcedureContext["client"] {
  return {
    call: async <TInput, TOutput>(path: ProcedurePath, input: TInput, options?: NestedCallOptions): Promise<TOutput> => {
      const admitted = admit(scope, path, input);
      if (admitted instanceof AppScopeRefusal) {
        refused(admitted);
        throw admitted;
      }
      signal?.throwIfAborted();
      return client.call<unknown, TOutput>(path, admitted, options);
    },
  };
}

/** This function gives the procedure of a factory at `APP_CODE_PATH`. A factory that gives no procedure is an `AppCodeError`. */
export function procedureOfFactory(factory: AppProcedureFactory): AnyProcedure {
  const procedure = factory({ procedure: () => createProcedure().path([...APP_CODE_PATH]), z, zodAdapter }) as AnyProcedure | undefined;
  if (typeof procedure?.handler !== "function") throw new AppCodeError("The factory of the app gives no procedure with a handler.");
  return procedure;
}

/** This function runs a procedure of an app with the narrowed client, and gives its output. A refused call of the handler throws its `AppScopeRefusal`, also in a stream. */
export async function runAppProcedure(procedure: AnyProcedure, input: unknown, scope: AppScope, { client, principal, signal, capability }: AppCallContext & Partial<Pick<ProcedureContext, "principal">>): Promise<unknown> {
  let refusal: AppScopeRefusal | undefined;
  try {
    const output = await invokeProcedure(procedure, input, {
      client: narrowedClient(client, scope, (one) => (refusal ??= one), signal),
      // The handler gets an empty registry and a bus of its own, not those of the host
      registry: new ProcedureRegistry(),
      bus: createEventBus(),
      ...(principal === undefined ? {} : { principal }),
      ...(signal === undefined ? {} : { signal }),
      ...(capability === undefined ? {} : { capability }),
    });
    // The handler of a stream runs while this line reads its items, so the test of the refusal comes after the last item
    const value = await outputValue(output, procedure.path);
    if (refusal !== undefined) throw refusal;
    return value;
  } catch (error) {
    throw refusal ?? error;
  }
}
