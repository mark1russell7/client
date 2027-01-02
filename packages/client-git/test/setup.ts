/**
 * The setup of each test file (`setupFiles` of `vitest.config.ts`). It makes the environment of git independent of the
 * machine, also for a test file that starts git without `useRepos()`.
 */

import { isolateGit } from "./environment.js";

isolateGit(process.env);
