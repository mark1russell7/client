# @procedures/powershell

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0
  - @procedures/shell@0.73.0

## 0.72.0

### Patch Changes

- 01f7c25: The new package `@procedures/powershell` gives PowerShell as typed procedures: `powershell.invoke`, `powershell.processes` and `powershell.version`. Each procedure starts PowerShell with a fixed argument list through `shell.run`, not through a shell. The script and its parameters go to a fixed wrapper in environment variables, so a value of a caller does not become code.
  
  `powershell.invoke` gives the objects of the pipeline as JSON values and the messages of each stream. A failed script gives an error record with its phase, line and column. Each run gives the span, the metric and the log record of `defineCliTool()`. The program comes from the host: Windows PowerShell 5.1 or PowerShell 7. A patch, as the rule for 0.x gives for a new feature.
- Updated dependencies [6ec35b3]
- Updated dependencies [52ceba6]
  - @procedures/shell@0.72.0
  - @procedures/client@0.72.0
