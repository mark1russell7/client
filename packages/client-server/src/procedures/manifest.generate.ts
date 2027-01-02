/**
 * Procedure: manifest.generate
 * Generates procedure manifests in various formats
 */

import { createProcedure, describeRegistry, type AnyProcedure, type Effects, type FsRootRules, type Procedure, type ProcedureContext, PROCEDURE_REGISTRY } from "@procedures/client";
import { infoOf } from "../discovery/index.js";
import { wrapSchema } from "../schema.js";
import { ManifestGenerateOutputSchema } from "../output-schemas.js";
import { manifestGenerateInputSchema } from "../input-schemas.js";
import type { ManifestGenerateInput, ManifestGenerateOutput, ProcedureInfo } from "../types.js";
import { generateTypeScript } from "../manifest/typescript.js";
import { generateJson } from "../manifest/json.js";
import { writeWholeFile } from "../whole-file.js";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

// Use pass-through schemas
const manifestGenerateOutputSchema = wrapSchema<ManifestGenerateOutput>(ManifestGenerateOutputSchema);

/**
 * The rule under a root of the files (roadmap R33, tracker item O36): the folder `outputDir` is in
 * the root. Without `outputDir`, the procedure writes no file.
 */
const GENERATE_IN_A_ROOT: FsRootRules = { paths: ["outputDir"] };

export const manifestGenerateProcedure: Procedure<
  ManifestGenerateInput,
  ManifestGenerateOutput,
  { description: string; effects: Effects; fsRoot: FsRootRules }
> = createProcedure()
  .path(["manifest", "generate"])
  .input(manifestGenerateInputSchema)
  .output(manifestGenerateOutputSchema)
  .meta({
    description: "Generate procedure manifests in various formats",
    // With `outputDir`, it overwrites procedures.json and procedures.d.ts there
    effects: { reads: ["registry"], writes: ["fs"], idempotent: true },
    fsRoot: GENERATE_IN_A_ROOT,
  })
  .handler(async (input: ManifestGenerateInput, ctx?: ProcedureContext) => {
    // The one manifest of the core (roadmap R17): the procedures that the host exposes, with
    // their JSON Schemas, under the namespace when the input gives one
    const namespace = input.namespace ?? [];
    const manifest = describeRegistry(ctx?.registry ?? PROCEDURE_REGISTRY, {
      ...(ctx?.expose ? { expose: ctx.expose } : {}),
      withoutHandler: true,
      include: (proc: AnyProcedure) => namespace.every((segment, index) => proc.path[index] === segment),
    });
    const procedureInfos: ProcedureInfo[] = manifest.procedures.map(infoOf);

    // Determine formats to generate
    const formats = input.formats ?? ["json"];
    const result: ManifestGenerateOutput = {};
    const filesWritten: string[] = [];
    const time = input.generatedAt === undefined ? {} : { generatedAt: input.generatedAt };
    const write = async (name: string, text: string): Promise<void> => {
      if (!input.outputDir) return;
      await mkdir(input.outputDir, { recursive: true });
      const filePath = join(input.outputDir, name);
      writeWholeFile(filePath, text);
      filesWritten.push(filePath);
    };

    // Generate JSON manifest
    if (formats.includes("json")) {
      const jsonManifest = generateJson(procedureInfos, time);
      result.json = jsonManifest;
      await write("procedures.json", JSON.stringify(jsonManifest, null, 2));
    }

    // Generate TypeScript declarations
    if (formats.includes("typescript")) {
      const typescript = generateTypeScript(procedureInfos, time);
      result.typescript = typescript;
      await write("procedures.d.ts", typescript);
    }

    if (filesWritten.length > 0) {
      result.filesWritten = filesWritten;
    }

    return result;
  })
  .build();

export type { ManifestGenerateInput, ManifestGenerateOutput };
