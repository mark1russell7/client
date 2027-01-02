---
"@procedures/git": patch
---

Git under a root starts no program of the repository and reaches no file outside the root.

- The examination follows each link of the git folder and the alternates of each alternate. A link or an alternate that leaves the root is refused.
- These keys are refused now: `gc.recentObjectsHook`, `gc.repackFilterTo`, `interactive.diffFilter`, `tar.*.command`, `merge.verifySignatures`, `gpg.ssh.revocationFile`, `format.signatureFile` and `http.*.pinnedPubkey`.
- The automatic gc and maintenance are off. `rebase.instructionFormat` and `log.showSignature` of the repository do not apply.
- A procedure does not continue a rebase whose todo file or merge strategy starts a program.
- The refs of `git.diff` and `git.nameStatus` are refs only, with and without a root.
- The identity of a commit under a root can come from a file that the global configuration includes, also with `includeIf`.

PATCH: repairs of faults, with no change of an export.
