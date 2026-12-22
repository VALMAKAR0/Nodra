import { useLongPress } from "@/lib/longpress";
import type { Page } from "@/lib/db";
import { useUi } from "@/store/ui";

/**
 * Seite öffnen oder auswählen: langes Halten startet die Auswahl, danach schaltet jeder Tipp um.
 * `touch: false` für Karten, die auf dem Tablet schon über den Ziehen-Sensor auf das Halten reagieren.
 */
export function usePagePick(page: Page, opts: { touch?: boolean } = {}) {
  const open = useUi((s) => s.openPage);
  const picking = useUi((s) => s.picking);
  const picked = useUi((s) => s.pickPages.includes(page.id));
  const togglePick = useUi((s) => s.togglePick);
  const press = useLongPress(() => togglePick("page", page.id), opts);
  return { picking, picked, press, onOpen: () => (picking ? togglePick("page", page.id) : open(page.id, page.kind)) };
}
