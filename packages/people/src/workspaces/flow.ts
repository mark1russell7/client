/**
 * The flow gate: how data moves from one workspace to another one.
 *
 * - Data moves from a workspace `source` to a workspace `target` only through an automation that runs as one workspace.
 *   That workspace must read the source and write the target (`canAccess`). Grants do not chain.
 * - Nothing else moves data between workspaces. A person reads only through a membership, and a grant gives a person no right.
 * - Data from several workspaces has the label of each input (`mixedLabels`). A person reads it only when the person reads each label.
 * - A link to a record that a person does not read shows only the words of `PRIVATE_ITEM` (`linkView`).
 * - A document label can narrow its folder. It cannot widen it (`canReadDoc`).
 * - The access engine gives each decision. No data moves into a workspace in the archive. Data moves out of it as before.
 */

export { canFlow, canReadDoc, flowPaths, flowTable, linkView, mixedLabels, PRIVATE_ITEM } from "@procedures/access/workspaces";
export type { FlowCheck, FlowRow, LinkTarget, LinkView } from "@procedures/access/workspaces";
