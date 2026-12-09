// Baut latest.json für das Release-Repo aus release/notes.json
import { readFileSync } from "node:fs";

const [version, repo, build] = process.argv.slice(2);
const notes = JSON.parse(readFileSync(new URL("../release/notes.json", import.meta.url), "utf8"));
const current = notes.find((n) => n.version === version) ?? { version, date: new Date().toISOString().slice(0, 10), notes: ["Fehlerbehebungen und Verbesserungen"] };
const history = [current, ...notes.filter((n) => n.version !== version)].slice(0, 15);

process.stdout.write(
  JSON.stringify(
    {
      version,
      build: Number(build) || 0,
      date: current.date,
      apk: `https://github.com/${repo}/releases/download/v${version}/nodra-${version}.apk`,
      history,
    },
    null,
    2,
  ),
);
