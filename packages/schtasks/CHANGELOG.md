# @procedures/schtasks

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0
  - @procedures/shell@0.73.0
  - @procedures/json@0.73.0

## 0.72.0

### Patch Changes

- fef69ff: The new package `@procedures/schtasks` gives the Windows Task Scheduler CLI as typed procedures: `schtasks.create`, `schtasks.run`, `schtasks.end`, `schtasks.delete`, `schtasks.change` and `schtasks.query`. Each procedure starts schtasks with argv through `shell.run`, not through a shell.
  
  Each command gives the span, the metric and the log record of `defineCliTool()`. A query gives the tasks as data from the CSV output. Exit code 1 of a query of one name is the answer `found: false`. The program comes from the host: `schtasks.exe` in the `System32` folder of Windows. A patch, as the rule for 0.x gives for a new feature.
- Updated dependencies [6ec35b3]
- Updated dependencies [52ceba6]
  - @procedures/shell@0.72.0
  - @procedures/client@0.72.0
  - @procedures/json@0.72.0
