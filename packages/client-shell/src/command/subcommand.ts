/**
 * The subcommand of a program from its arguments, for the name of its span: `status` of `git -C <folder> status`.
 *
 * An argument can hold a secret, so the word comes from a closed list of each program. A word that is not in the list
 * gives no subcommand, for example the name of a script or of an alias. A program with no list has no subcommand.
 */

/** The subcommands of one program, and its options before the subcommand that take their value from the next argument. */
interface ProgramWords {
  readonly commands: ReadonlySet<string>;
  readonly valueOptions: ReadonlySet<string>;
}

const words = (text: string): ReadonlySet<string> => new Set(text.trim().split(/\s+/));

const programWords = (commands: string, valueOptions = ""): ProgramWords => ({ commands: words(commands), valueOptions: words(valueOptions) });

/** The programs with a list. The key is the base name with no `.exe` or `.cmd`. */
const PROGRAMS: ReadonlyMap<string, ProgramWords> = new Map([
  [
    "git",
    programWords(
      `add am annotate apply archive bisect blame branch bundle cat-file check-attr check-ignore check-mailmap check-ref-format
      checkout checkout-index cherry cherry-pick clean clone commit commit-graph commit-tree config count-objects credential
      describe diff diff-files diff-index diff-tree difftool fast-export fast-import fetch fetch-pack filter-branch
      for-each-ref for-each-repo format-patch fsck gc grep hash-object help hook index-pack init interpret-trailers lfs log
      ls-files ls-remote ls-tree maintenance merge merge-base merge-file merge-index merge-tree mergetool mktag mktree
      multi-pack-index mv name-rev notes pack-objects pack-refs patch-id prune prune-packed pull push range-diff read-tree
      rebase receive-pack reflog refs remote repack replace replay request-pull rerere reset restore rev-list rev-parse
      revert rm send-pack shortlog show show-branch show-index show-ref sparse-checkout stage stash status stripspace
      submodule subtree switch symbolic-ref tag unpack-file unpack-objects update-index update-ref update-server-info
      upload-archive upload-pack var verify-commit verify-pack verify-tag version whatchanged worktree write-tree`,
      "-C -c --attr-source --config-env --exec-path --git-dir --namespace --super-prefix --work-tree",
    ),
  ],
  [
    "gh",
    programWords(
      `agent-task alias api attestation auth browse cache co codespace completion config copilot extension gist gpg-key help
      issue label licenses org pr preview project release repo ruleset run search secret skill ssh-key status variable
      version workflow`,
      "-R --repo",
    ),
  ],
  [
    "npm",
    programWords(
      `access adduser audit bugs cache ci completion config dedupe deprecate diff dist-tag docs doctor edit exec explain
      explore find-dupes fund get help help-search i init install install-ci-test install-test link ll login logout ls org
      outdated owner pack ping pkg prefix profile prune publish query rebuild repo restart root run run-script sbom search
      set shrinkwrap star stars start stop team test token trust undeprecate uninstall unpublish unstar update version view
      whoami`,
      "-C -w --cache --loglevel --prefix --registry --userconfig --workspace",
    ),
  ],
  [
    "pnpm",
    programWords(
      `access add approve-builds audit bin cache cat-file cat-index catalog ci clean completion config create dedupe deploy
      deprecate dist-tag dlx doctor env exec fetch find-hash fund get help i ignored-builds import init install install-test
      licenses link list ll login logout ls outdated owner pack patch patch-commit patch-remove peers prune publish purge
      rebuild recursive remove restart rm root run sbom search self-update set setup start stop store test undeprecate
      unlink unpublish up update version view whoami why`,
      "-C -F --dir --filter --filter-prod --loglevel --prefix --registry --reporter --store-dir --workspace-concurrency",
    ),
  ],
  [
    "docker",
    programWords(
      `attach build builder buildx commit compose config container context cp create diff events exec export help history
      image images import info inspect kill load login logout logs manifest network node pause plugin port ps pull push
      rename restart rm rmi run save scout search secret service stack start stats stop swarm system tag top trust unpause
      update version volume wait`,
      "-c -H -l --config --context --host --log-level --tlscacert --tlscert --tlskey",
    ),
  ],
  [
    "kubectl",
    programWords(
      `annotate api-resources api-versions apply attach auth autoscale certificate cluster-info completion config cordon cp
      create debug delete describe diff drain edit events exec explain expose get help kustomize label logs options patch
      plugin port-forward proxy replace rollout run scale set taint top uncordon version wait`,
      `-n -s --as --as-group --cache-dir --certificate-authority --client-certificate --client-key --cluster --context
      --kubeconfig --namespace --password --request-timeout --server --token --user --username`,
    ),
  ],
  [
    "helm",
    programWords(
      `completion create dependency env get help history install lint list ls package plugin pull push registry repo rollback
      search show status template test uninstall upgrade verify version`,
      "-n --kube-apiserver --kube-as-user --kube-ca-file --kube-context --kube-token --kubeconfig --namespace",
    ),
  ],
  ["kind", programWords("build completion create delete export get help load version", "-n -v --name --verbosity")],
  [
    "systemctl",
    programWords(
      `cancel cat clean daemon-reexec daemon-reload disable edit enable freeze get-default halt help import-environment
      is-active is-enabled is-failed is-system-running isolate kill link list-dependencies list-jobs list-machines
      list-sockets list-timers list-unit-files list-units mask poweroff preset reboot reenable reload reload-or-restart
      reset-failed restart revert set-default set-environment set-property show show-environment start status stop suspend
      thaw try-reload-or-restart try-restart unmask unset-environment whoami`,
      "-H -M -n -o -p -t --host --lines --machine --output --property --root --state --type",
    ),
  ],
  [
    "tailscale",
    programWords(
      `bugreport cert completion configure dns down drive exit-node file funnel help ip licenses lock login logout metrics
      nc netcheck ping serve set ssh status switch syspolicy up update version web whois`,
      "--socket",
    ),
  ],
  [
    "restic",
    programWords(
      `backup cache cat check copy diff dump features find forget generate help init key list ls migrate mount options prune
      recover repair restore rewrite self-update snapshots stats tag unlock version`,
      "-o -p -r --cache-dir --key-hint --option --password-command --password-file --repo --repository-file",
    ),
  ],
  [
    "etcdctl",
    programWords(
      `alarm auth check compaction completion defrag del downgrade elect endpoint get help lease lock make-mirror member move-leader
      put role snapshot txn user version watch`,
      "-w --cacert --cert --command-timeout --dial-timeout --endpoints --key --password --user --write-out",
    ),
  ],
  ["cue", programWords("cmd completion def eval export exp fix fmt get help import login mod refactor trim version vet", "-C")],
]);

/**
 * This function gives the subcommand of the program with the base name `name`, for example `status` for
 * `git -C <folder> status`. It gives undefined for a program with no list and for a word that the list does not have.
 */
export function subcommandOf(name: string, args: readonly string[]): string | undefined {
  const program = PROGRAMS.get(name.toLowerCase().replace(/\.(?:exe|cmd)$/, ""));
  if (program === undefined) return undefined;
  for (let at = 0; at < args.length; at++) {
    const arg = args[at]!;
    if (program.valueOptions.has(arg)) at++;
    else if (!arg.startsWith("-")) return program.commands.has(arg) ? arg : undefined;
  }
  return undefined;
}
