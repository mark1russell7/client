# The hand-written parsers of the command line

`@procedures/cli-kit` is the home of command-line arguments. A review found the same parse of an argv written nine times. This page lists each one with its file, the count of its options, and what cli-kit did not have for it. The state is that of 2026-12-28, on the default branch of each repository.

A count includes `--help`. The short form of an option is not a second option.

## The nine parsers of the review

The order is the order of use: the package with the most users is first. A script with no package comes last.

| Order | Repository | File | Options | What cli-kit did not have | State |
| --- | --- | --- | --- | --- | --- |
| 1 | `mark1russell7/ste-lint` | `src/run-cli.ts` (`parseArgs`) | 4 | A program with no command word. Exit code 2 for a wrong command line. A footer in the help of a command. A check of the enum `--format` in a parse with no schema. | Hand-written |
| 2 | `mark1russell7/template` | `packages/cli/src/commands/package/add.ts` | 4 | Nothing. It reads only the form `--name=value`, and it takes an unknown flag as the name of the package. | Hand-written |
| 2 | `mark1russell7/template` | `packages/cli/src/commands/repo/rename.ts` | 3 | Nothing. | Hand-written |
| 3 | `mark1russell7/release-train` | `packages/release-train/src/cli.ts` | 40 | A default command (`plan`). A list with commas. A flag name that is not the field name (`--allow-field` for a list of fields, `--package`). Exit code 2. | Hand-written |
| 4 | `mark1russell7/template` | `scripts/release/bump-pins.ts` | 7 | A program with no command word. Exit code 2. | Hand-written |
| 5 | `mark1russell7/release-train` | A copy of `bump-pins.ts` | 0 | Nothing. | Gone |
| 6 to 9 | Scripts that are not public | Four scripts with one shared reader | Not counted | A program with no command word. | On `parseCommandLine` |

The review counted the two files of `packages/cli` as one parser, so the two rows have the same number.

## Other hand-written parsers

The review did not list these parsers. Each one is on the default branch today.

| Repository | File | Options | What cli-kit did not have |
| --- | --- | --- | --- |
| `mark1russell7/template` | `packages/api-report/src/run.ts` | 8 | Exit code 2. The commands also have the forms `--check` and `--update`. |
| `mark1russell7/template` | `packages/api-report/src/semver-run.ts` | 5 | Exit code 2. |
| `mark1russell7/template` | `packages/conventions/src/run.ts` | 6, then 3 for `move` and 3 for `map` | Exit code 2. The command `list` also has the form `--list`. |
| `mark1russell7/template` | `packages/conventions/src/hook-status.ts` | 2 | Exit code 2. |
| `mark1russell7/template` | `packages/conventions/src/pre-push.ts` | 3 | Exit code 2. The arguments of a git hook are two words with no names. |
| `mark1russell7/cue` | `src/cli.ts` | 3 | Nothing. It ignores an unknown flag. |
| `metrograph-labs/codeatlas` | `packages/atlas/src/cli.ts` | Approximately 42 | Exit code 2. It ignores an unknown flag. |
| `mark1russell7/client` | `packages/server/src/config.ts` (`parseConfig`) | 15 | A program with no command word. A list with commas in a flag that also repeats. |

`mark1russell7/headroom` and `packages/site-pages` of the template use `parseArgs` of `node:util`. That is not a hand-written parser, but their help text is not from a schema.

## The gaps of cli-kit, the most used first

| Gap | Parsers with the need | The rule in cli-kit |
| --- | --- | --- |
| A wrong command line gives an exit code of its own | 9 | `usageExitCode` of `createProcedureCli()` |
| A program with no command word, or with a default command | 8 | `defaultCommand` of the parse, of `createProcedureCli()`, of `cli.parse` and of `cli.help`. `path: false` of `commandLineOf()` and `cli.argv` |
| A list with commas in one flag | 2 | `meta.separators` |
| One more name for a flag | 1 | `meta.aliases` |
| A check of an enum in a parse with no schema | 1 | `checkValues` of the parse and of `cli.parse` |
| The footer in the help of the only command | 1 | `programHelp()`, which `createProcedureCli()` and `cli.help` use |

`packages/cli-kit/src/programs.test.ts` has a test for each rule.

## What stays different on purpose

- **A value that starts with `-`.** cli-kit reads the next word as a flag. Write such a value in the word of its flag: `--notes=-x`. `commandLineOf()` always does this.
- **A command word after the flags.** release-train reads `--only a plan`. cli-kit takes a command word only at the start, or after the global flags. Another word is an argument, and the problem is `EXTRA_ARGUMENTS`.
- **A command in the form of a flag** (`--check`, `--list`). A program that moves can keep the old form as a boolean field for one release.
- **A number range, a date and a port.** The input schema of the procedure has these rules, and `createProcedureCli()` starts them before the command. A parse with no schema does not have them.

## The next steps

Each row is one change in its own repository. It needs the first release of cli-kit that has the rules above.

1. ste-lint: `src/run-cli.ts` on `createProcedureCli()` with `defaultCommand` and `usageExitCode: 2`. Its export `parseArgs` has a user in `packages/conventions/src/pre-push-ste.ts` of the template.
2. api-report: `run.ts` and `semver-run.ts`, with `usageExitCode: 2`.
3. cue: `src/cli.ts`. An unknown flag then becomes an error, so the change is a breaking one.
4. template-cli: `add.ts` and `rename.ts`.
5. conventions: `run.ts`, `hook-status.ts` and `pre-push.ts`.
6. release-train: `cli.ts`, with `aliases` and `separators`.
7. bump-pins: `scripts/release/bump-pins.ts` of the template. It is a script of the repository root, so the root then needs the package.
8. codeatlas: `packages/atlas/src/cli.ts`.
9. The server of this repository: `parseConfig` of `packages/server/src/config.ts`.
