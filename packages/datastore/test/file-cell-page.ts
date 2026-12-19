/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/**
 * The small page of the browser test: one file cell as a drop zone. It shows how an editor joins the entry
 * `@procedures/datastore/file-cell` to the elements of a page. The address has the person and the row.
 */

import { readCellFile, uploadCellFiles, viewOfType, withCellFiles, type FileCell } from "../src/file-cell/index.js";
import type { FileListOutput } from "../src/types.js";

const address = new URLSearchParams(location.search);
const post = async (path: string, input: unknown): Promise<unknown> => {
  const answer = await fetch(`${path}?as=${address.get("as")}`, { method: "POST", body: JSON.stringify(input) });
  if (!answer.ok) throw new Error(`the server answered ${answer.status}`);
  return answer.json();
};
const call = (path: readonly string[], input: unknown) => post(`/api/${path.join("/")}`, input);
const { cell, value } = (await post("/cell", { row: address.get("row") })) as { cell: FileCell; value: unknown };
const zone = document.querySelector<HTMLElement>("#cell")!;
const status = document.querySelector<HTMLElement>("#status")!;

/** This function shows each file of the cell: a picture or the name, as a link that opens the file in a tab. */
async function show(): Promise<void> {
  const list = (await call(["datastore", "file", "list"], cell)) as FileListOutput;
  const links: HTMLElement[] = [];
  for (const file of list.ok ? list.files : []) {
    const { type, bytes } = await readCellFile(call, cell, file.document);
    const { picture, openAs } = viewOfType(type);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: openAs }));
    link.target = "_blank";
    link.title = file.name;
    if (openAs === "application/octet-stream") link.download = file.name;
    if (picture) {
      const image = document.createElement("img");
      image.alt = file.name;
      image.src = link.href;
      await image.decode();
      link.append(image);
    } else link.textContent = file.name;
    links.push(link);
  }
  zone.replaceChildren(...links);
  status.textContent = list.ok ? `${links.length} files` : list.code;
}

zone.addEventListener("dragover", (event) => event.preventDefault());
zone.addEventListener("drop", (event) => {
  event.preventDefault();
  status.textContent = "sends";
  const files = [...event.dataTransfer!.files];
  void uploadCellFiles(call, { cell, files })
    .then((names) => post("/save", { row: cell.row, value: withCellFiles(value, names) }))
    .then(show)
    .catch((error: unknown) => (status.textContent = String(error)));
});
await show();
