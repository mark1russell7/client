/**
 * The procedures of @procedures/access as data. This file registers nothing when you import it.
 */

import { definePackage, type PackageDefinition, type ProcedureModule } from "@procedures/client/browser";
import { accessProcedures } from "./procedures.js";

const accessPackage: PackageDefinition = definePackage("@procedures/access", accessProcedures);

export const accessModule: ProcedureModule = accessPackage.module;

export default accessModule;

/** This function registers the procedures of @procedures/access in a registry. The default is the global registry. */
export const registerAccessProcedures: PackageDefinition["register"] = accessPackage.register;
