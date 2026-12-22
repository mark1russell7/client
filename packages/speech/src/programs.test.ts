import { describe, expect, it } from "vitest";
import { programCandidates } from "@procedures/shell/cli";
import { whisperArgs } from "./engine.js";
import { findModel, findSpeechEngine, modelCandidates, modelFileName, requireModel, SpeechModelMissingError, WHISPER_CLI } from "./programs.js";
import { createSpeechRunner } from "./run.js";

describe("WHISPER_CLI", () => {
  it("examines WHISPER_CPP_DIR, the Program Files folders, the local programs, then the PATH on Windows", () => {
    const env = { WHISPER_CPP_DIR: "D:\\tools\\whisper", LOCALAPPDATA: "C:\\Users\\u\\AppData\\Local", Path: "C:\\bin;" };
    expect(programCandidates(WHISPER_CLI, "win32", env)).toEqual([
      "D:\\tools\\whisper\\whisper-cli.exe",
      "C:\\Program Files\\whisper.cpp\\whisper-cli.exe",
      "C:\\Program Files (x86)\\whisper.cpp\\whisper-cli.exe",
      "C:\\Users\\u\\AppData\\Local\\Programs\\whisper.cpp\\whisper-cli.exe",
      "C:\\bin\\whisper-cli.exe",
    ]);
  });

  it("examines the Homebrew folders on macOS, and only the PATH on Linux", () => {
    expect(programCandidates(WHISPER_CLI, "darwin", {})).toEqual(["/opt/homebrew/bin/whisper-cli", "/usr/local/bin/whisper-cli"]);
    expect(programCandidates(WHISPER_CLI, "linux", { PATH: "/usr/bin:/snap/bin" })).toEqual(["/usr/bin/whisper-cli", "/snap/bin/whisper-cli"]);
  });
});

describe("the model search", () => {
  it("gives the file name of a model name, and keeps a name that ends with .bin", () => {
    expect(modelFileName("base.en")).toBe("ggml-base.en.bin");
    expect(modelFileName("my-model.bin")).toBe("my-model.bin");
  });

  it("examines WHISPER_MODEL_DIR, the folders of the host, then the models folders next to the program", () => {
    const candidates = modelCandidates("base", {
      platform: "linux",
      env: { WHISPER_MODEL_DIR: "/data/models" },
      modelFolders: ["/srv/whisper"],
      program: "/opt/whisper.cpp/build/bin/whisper-cli",
    });
    expect(candidates).toEqual([
      "/data/models/ggml-base.bin",
      "/srv/whisper/ggml-base.bin",
      "/opt/whisper.cpp/build/bin/models/ggml-base.bin",
      "/opt/whisper.cpp/build/models/ggml-base.bin",
    ]);
    expect(modelCandidates("base", { platform: "win32", env: {}, program: "C:\\w\\whisper-cli.exe" })).toEqual(["C:\\w\\models\\ggml-base.bin", "C:\\models\\ggml-base.bin"]);
  });

  it("gives the first model file that exists, and else throws an error with the count of paths", () => {
    const options = { platform: "linux" as const, env: {}, modelFolders: ["/a", "/b"] };
    expect(requireModel("tiny", { ...options, exists: (path) => path === "/b/ggml-tiny.bin" })).toBe("/b/ggml-tiny.bin");
    let error: unknown;
    try {
      requireModel("tiny", { ...options, exists: () => false });
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(SpeechModelMissingError);
    expect(error).toMatchObject({ code: "SPEECH_MODEL_MISSING", model: "tiny", searched: ["/a/ggml-tiny.bin", "/b/ggml-tiny.bin"] });
    expect((error as Error).message).toContain("examined 2 paths");
  });
});

describe("findSpeechEngine", () => {
  /** This function gives the options of a Linux host with these files. */
  const host = (files: readonly string[], env: Readonly<Record<string, string>> = { PATH: "/usr/bin" }) => ({
    platform: "linux" as const,
    env,
    exists: (path: string) => files.includes(path),
  });

  it("gives the paths of the engine and the model", () => {
    const files = ["/usr/bin/whisper-cli", "/usr/bin/models/ggml-base.bin", "/srv/ggml-base.bin"];
    expect(findSpeechEngine("base", host(files))).toEqual({ program: "/usr/bin/whisper-cli", model: "/usr/bin/models/ggml-base.bin" });
    expect(findSpeechEngine("ggml-base.bin", { ...host(files), modelFolders: ["/srv"] })).toEqual({ program: "/usr/bin/whisper-cli", model: "/srv/ggml-base.bin" });
  });

  it("gives undefined with no engine or no model", () => {
    expect(findSpeechEngine("base", host([]))).toBeUndefined();
    expect(findSpeechEngine("base", { ...host(["/srv/ggml-base.bin"]), modelFolders: ["/srv"] })).toBeUndefined();
    expect(findSpeechEngine("base", host(["/usr/bin/whisper-cli"]))).toBeUndefined();
    expect(findModel("base", host(["/usr/bin/whisper-cli"]))).toBeUndefined();
  });

  it("gives undefined for a path of an option or a variable that has no file", () => {
    const files = ["/srv/ggml-base.bin", "/opt/whisper-cli"];
    const options = { ...host(files, { WHISPER_CLI_EXE: "/gone/whisper-cli" }), modelFolders: ["/srv"] };
    expect(findSpeechEngine("base", options)).toBeUndefined();
    expect(findSpeechEngine("base", { ...options, executable: "/opt/whisper-cli" })).toEqual({ program: "/opt/whisper-cli", model: "/srv/ggml-base.bin" });
    expect(findSpeechEngine("base", { ...options, executable: "/gone/too" })).toBeUndefined();
  });

  it("gives the same two files that a run of the runner starts", async () => {
    const options = { ...host(["/usr/bin/whisper-cli", "/srv/ggml-tiny.bin", "/usr/bin/models/ggml-tiny.bin"]), modelFolders: ["/srv"] };
    const started: { command: string; args: string[] }[] = [];
    const client = {
      call: async (_path: readonly string[], input: { command: string; args: string[] }) => {
        started.push(input);
        return { exitCode: 3, stdout: "", stderr: "stop", success: false };
      },
    };
    await expect(createSpeechRunner(options).transcribe({ file: "/a.wav", model: { name: "tiny" }, timeout: 1000 }, { client } as never)).rejects.toThrow("exit code 3");
    const found = findSpeechEngine("tiny", options);
    expect(found).toBeDefined();
    expect(started).toHaveLength(1);
    expect(started[0]?.command).toBe(found?.program);
    expect(started[0]?.args.slice(0, 2)).toEqual(["-m", found?.model]);
  });
});

describe("whisperArgs", () => {
  it("gives the full JSON run with each value as its own argument", () => {
    expect(whisperArgs({ model: "/m/ggml-base.bin", file: "/a/call.wav", output: "/t/transcript" })).toEqual([
      "-m", "/m/ggml-base.bin", "-f", "/a/call.wav", "-l", "auto", "-oj", "-ojf", "-of", "/t/transcript", "-np",
    ]);
    expect(whisperArgs({ model: "m", file: "f", output: "o", language: "en", threads: 4, prompt: "-names: Ana; Bo" }).slice(4)).toEqual([
      "-l", "en", "-oj", "-ojf", "-of", "o", "-np", "-t", "4", "--prompt", "-names: Ana; Bo",
    ]);
  });
});
