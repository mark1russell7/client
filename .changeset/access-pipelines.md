---
"@procedures/access": patch
---

Add pipelines of workspaces to the entry `./workspaces`. A pipeline has the stages of the work and the moves between them through a join. The new functions are `pipelineFindings`, `pipelineTable`, `pipelineMove`, `pipelinePlan` and `withPipelinePlan`. Add the procedures `access.pipeline.check`, `access.pipeline.plan` and `access.pipeline.move`, with the entries `./module` and `./register`.
