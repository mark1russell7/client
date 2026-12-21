/**
 * The search for the programs `ffmpeg` and `ffprobe` of the host, with no process. The search
 * examines the install paths before the folders of the `PATH`.
 */

import { posix } from "node:path";
import { HOMEBREW_FOLDERS, type ProgramSpec } from "@procedures/shell/cli";

/** The program of a name, with its variable of the environment */
function program(name: "ffmpeg" | "ffprobe", variable: string): ProgramSpec {
  return {
    name,
    env: [variable],
    installed: (platform) => {
      if (platform === "win32") return [];
      const folders = platform === "darwin" ? HOMEBREW_FOLDERS : ["/usr/bin", "/usr/local/bin"];
      return folders.map((folder) => posix.join(folder, name));
    },
    install: "FFmpeg: the package ffmpeg on Linux, brew install ffmpeg on macOS, or winget install Gyan.FFmpeg on Windows",
  };
}

/** The converter of FFmpeg */
export const FFMPEG: ProgramSpec = program("ffmpeg", "FFMPEG_EXE");

/** The probe of FFmpeg */
export const FFPROBE: ProgramSpec = program("ffprobe", "FFPROBE_EXE");
