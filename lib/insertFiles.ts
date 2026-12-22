import { NodeSelection } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import { addAttachment } from "@/lib/attachments";
import { busy } from "@/store/busy";
import { useEditorStore } from "@/store/editor";

export async function insertFiles(editor: Editor, files: File[], kind: "image" | "file", pos?: number) {
  if (!files.length) return;
  const images = files.every((f) => kind === "image" && f.type.startsWith("image/"));
  const what = files.length > 1 ? `${files.length} ${images ? "Bilder" : "Dateien"} werden eingefügt` : images ? "Bild wird eingefügt" : "Datei wird eingefügt";
  await busy(what, async (update) => {
    const { showNotice } = useEditorStore.getState();
    let at = pos;
    for (const [i, file] of files.entries()) {
      update({ done: i, total: files.length });
      try {
        const asImage = kind === "image" && file.type.startsWith("image/");
        const att = await addAttachment(file, asImage ? "image" : "file");
        const content = asImage
          ? { type: "image", attrs: { att: att.id, alt: file.name } }
          : { type: "fileAttachment", attrs: { att: att.id, name: att.name, size: att.size, mime: att.mime } };
        const sel = editor.state.selection;
        const target = at ?? (sel instanceof NodeSelection ? sel.to : sel.empty ? undefined : sel.to);
        const chain = editor.chain().focus();
        if (target !== undefined) chain.insertContentAt(target, content).run();
        else chain.insertContent(content).run();
        at = undefined;
      } catch (e) {
        showNotice(e instanceof Error ? e.message : "Datei konnte nicht gespeichert werden.");
      }
    }
  });
}
