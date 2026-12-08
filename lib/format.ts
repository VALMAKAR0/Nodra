const time = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit" });
const day = new Intl.DateTimeFormat("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" });

const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export function formatWhen(ts: number) {
  const diff = Math.round((startOf(new Date()) - startOf(new Date(ts))) / 86_400_000);
  if (diff <= 0) return `Heute, ${time.format(ts)}`;
  if (diff === 1) return "Gestern";
  return day.format(ts);
}
