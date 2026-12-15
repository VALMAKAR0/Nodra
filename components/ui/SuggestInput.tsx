"use client";

import { useMemo, useState, type InputHTMLAttributes } from "react";
import { Hash } from "lucide-react";

export type Suggestion = { value: string; color?: string; hint?: string };

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "list"> & {
  value: string;
  onChange: (v: string) => void;
  suggestions: Suggestion[];
  /** Wird aufgerufen, wenn ein Vorschlag gewählt wurde (Antippen oder Enter) */
  onPick: (v: string) => void;
  /** Vorsatz vor jedem Vorschlag, z. B. # */
  symbol?: boolean;
  wrapClass?: string;
};

/** Eingabefeld mit eigenem Vorschlags-Menü statt des Browser-Dropdowns: gerundet, weich eingeblendet, per Tastatur und Touch bedienbar */
export function SuggestInput({ value, onChange, suggestions, onPick, symbol, wrapClass, onKeyDown, onFocus, onBlur, ...rest }: Props) {
  const [focus, setFocus] = useState(false);
  const [hi, setHi] = useState(-1);
  const list = useMemo(() => {
    const q = value.trim().replace(/^#/, "").toLowerCase();
    const hit = suggestions.filter((s) => !q || s.value.toLowerCase().includes(q));
    hit.sort((a, b) => Number(b.value.toLowerCase().startsWith(q)) - Number(a.value.toLowerCase().startsWith(q)));
    return hit.slice(0, 8);
  }, [value, suggestions]);
  const open = focus && list.length > 0;
  return (
    <div className={"relative " + (wrapClass ?? "")}>
      <input
        {...rest}
        value={value}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        onChange={(e) => {
          onChange(e.target.value);
          setHi(-1);
        }}
        onFocus={(e) => {
          setFocus(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocus(false);
          onBlur?.(e);
        }}
        onKeyDown={(e) => {
          if (open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            setHi((h) => (e.key === "ArrowDown" ? (h + 1) % list.length : (h <= 0 ? list.length : h) - 1));
            return;
          }
          if (open && e.key === "Enter" && hi >= 0) {
            e.preventDefault();
            onPick(list[hi]!.value);
            return;
          }
          onKeyDown?.(e);
        }}
      />
      <div
        role="listbox"
        data-testid="suggest-list"
        className={
          "absolute left-0 top-full z-40 mt-1.5 max-h-60 min-w-44 origin-top-left overflow-y-auto rounded-2xl border border-line bg-surface/95 p-1 shadow-[var(--shadow)] backdrop-blur-md transition-all duration-150 ease-out motion-reduce:transition-none " +
          (open ? "translate-y-0 scale-100 opacity-100" : "pointer-events-none -translate-y-1 scale-95 opacity-0")
        }
      >
        {list.map((s, i) => (
          <button
            key={s.value}
            type="button"
            role="option"
            aria-selected={i === hi}
            tabIndex={-1}
            // mousedown würde das Eingabefeld verlassen lassen und die Eingabe abschließen
            onPointerDown={(e) => e.preventDefault()}
            onMouseEnter={() => setHi(i)}
            onClick={() => onPick(s.value)}
            className={"flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-sm transition-colors [@media(pointer:coarse)]:py-2.5 " + (i === hi ? "bg-accent-soft text-accent" : "text-text hover:bg-surface2")}
          >
            {symbol && <Hash size={13} className="shrink-0 opacity-60" style={s.color ? { color: s.color } : undefined} />}
            <span className="min-w-0 flex-1 truncate">{s.value}</span>
            {s.hint && <span className="shrink-0 text-[11px] text-muted">{s.hint}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
