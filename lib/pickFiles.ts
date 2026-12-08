import type { Editor } from "@tiptap/react";
import { insertFiles } from "@/lib/insertFiles";

export function pickFiles(editor: Editor, kind: "image" | "file") {
  const input = document.createElement("input");
  input.type = "file";
  input.multiple = true;
  if (kind === "image") input.accept = "image/*";
  input.hidden = true;
  input.setAttribute("data-pick", kind);
  const done = () => input.remove();
  input.onchange = () => {
    const files = [...(input.files ?? [])];
    done();
    if (files.length) void insertFiles(editor, files, kind);
  };
  input.addEventListener("cancel", done);
  document.body.appendChild(input);
  input.click();
}
