/**
 * program.compile procedure
 *
 * This procedure compiles a program to a JavaScript function. It checks the program first. Then
 * it writes the text of an ES module.
 */

import type { ProcedureContext } from "@procedures/client/browser";
import { compileProgram } from "../../program.js";
import { toCapability, type ProgramCompileInput, type ProgramCompileOutput } from "../../types.js";
import { programOf } from "./program-input.js";
import { effectsOutput } from "./effects-output.js";
import { hostOf } from "./host.js";

/**
 * This function compiles a program against the registry and the expose rule of the host. The
 * output has the source text, not the closure code: a closure does not go through JSON.
 */
export async function programCompile(input: ProgramCompileInput, ctx?: ProcedureContext): Promise<ProgramCompileOutput> {
  const result = await compileProgram(programOf(input.program), {
    ...hostOf(ctx),
    ...(input.capability ? { capability: toCapability(input.capability) } : {}),
    mode: input.mode,
    fold: input.fold,
    language: input.language,
  });
  return {
    ok: result.ok,
    effects: effectsOutput(result.effects),
    mustEffects: result.mustEffects,
    diagnostics: result.diagnostics,
    registryHash: result.registryHash,
    code: result.code,
    sourceMap: result.sourceMap,
    folded: [...result.folded],
  };
}
