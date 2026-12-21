/**
 * The procedures of @procedures/ffmpeg as data. An import of this file registers nothing. The
 * module of `@procedures/shell` is necessary, because each procedure uses `shell.run`.
 */

import { defineModule, definePackage, type ProcedureModule, type PackageDefinition } from "@procedures/client";
import shellModule from "@procedures/shell/module";
import { createFfmpegProcedures, ffmpegProcedures, type FfmpegProceduresOptions } from "./procedures.js";

const ffmpegPackage: PackageDefinition = definePackage("@procedures/ffmpeg", ffmpegProcedures, [shellModule]);

export const ffmpegModule: ProcedureModule = ffmpegPackage.module;

export default ffmpegModule;

/** This function gives the module with the settings of the host. Without options, it gives `ffmpegModule`. */
export function createFfmpegModule(options: FfmpegProceduresOptions = {}): ProcedureModule {
  if (Object.values(options).every((value) => value === undefined)) return ffmpegModule;
  return defineModule("@procedures/ffmpeg", createFfmpegProcedures(options), [shellModule]);
}

/** This function registers the procedures of @procedures/ffmpeg in a registry. The default is the global registry. */
export const registerFfmpegProcedures: PackageDefinition["register"] = ffmpegPackage.register;
