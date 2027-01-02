/**
 * The program store (roadmap 3.2): programs of procedure.define that outlive the process.
 */

export type { BadProgramRecord, ProgramStore, ProgramWriteOptions, StoredProgram } from "./types.js";
export { BadProgramRecordError, checkStoredProgram, storedProgramVersion } from "./types.js";
export { MemoryProgramStore } from "./memory.js";
export { FileProgramStore, type FileProgramStoreOptions } from "./file.js";
export { CollectionProgramStore } from "./collection.js";
export { attachProgramStore, detachProgramStore, getProgramStore } from "./attach.js";
export {
  procedureStoreProcedure,
  procedureLoadProcedure,
  procedureSyncProcedure,
  procedureRemoteProcedure,
  programStoreProcedures,
} from "./procedures.js";
export { createProgramModule, createProgramProcedures } from "./programs.js";
export type {
  ProgramGetInput,
  ProgramListInput,
  ProgramProceduresOptions,
  ProgramRemoveInput,
  ProgramRemoveOutput,
  ProgramSaveDefinition,
  ProgramSaveInput,
} from "./programs.js";
