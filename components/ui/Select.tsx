"use client";

import { Children, isValidElement, useEffect, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { useBack } from "@/lib/back";

// Eigenes Auswahlfeld statt <Select>: gleiches Aussehen überall, zweites Antippen schließt,
// Tippen daneben und Zurück-Geste schließen. Kinder sind normale <option>-Elemente.

type Opt = { value: string; label: string; disabled?: boolean };
type Props = {
  value: string | number | undefined;
  onChange: (e: { target: { value: string } }) => void;
  children: ReactNode;
  className?: string;
  disabled?: boolean;
  title?: string;
  "aria-label"?: string;
  "data-testid"?: string;
  "data-style"?: string;
  menuWidth?: number;
};

function text(n: ReactNode): string {
  if (n == null || typeof n === "boolean") return "";
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(text).join("");
  if (isValidElement(n)) return text((n.props as { children?: ReactNode }).children);
  return "";
}

function collect(children: ReactNode, out: Opt[]) {
  Children.forEach(children, (c) => {
    if (!isValidElement(c)) return;
    const el = c as ReactElement<{ value?: string | number; children?: ReactNode; disabled?: boolean }>;
    if (el.type === "option") {
      const label = text(el.props.children);
      out.push({ value: String(el.props.value ?? label), label, disabled: el.props.disabled });
    } else if (el.props.children) collect(el.props.children, out);
  });
}

export function Select({ value, onChange, children, className, disabled, title, menuWidth, ...rest }: Props) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(-1);
  const [pos, setPos] = useState<{ top: number; left: number; width: number; maxH: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const opts: Opt[] = [];
  collect(children, opts);
  const cur = opts.find((o) => o.value === String(value ?? ""));
  const label = rest["aria-label"];

  useBack(open, () => {
    setOpen(false);
    return true;
  });

  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const r = btn.current.getBoundingClientRect();
    const width = Math.max(menuWidth ?? 0, r.width, 140);
    const h = list.current?.scrollHeight ?? 240;
    const below = window.innerHeight - r.bottom - 12;
    const above = r.top - 12;
    const down = below >= Math.min(h, 240) || below >= above;
    const maxH = Math.max(120, Math.min(360, down ? below : above));
    const top = down ? r.bottom + 4 : Math.max(8, r.top - 4 - Math.min(h, maxH));
    const left = Math.min(Math.max(8, r.left), window.innerWidth - width - 8);
    setPos({ top, left, width, maxH });
  }, [open, menuWidth]);

  useEffect(() => {
    if (!open) return;
    setHi(Math.max(0, opts.findIndex((o) => o.value === String(value ?? ""))));
    const t = setTimeout(() => list.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" }), 0);
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (list.current?.contains(t) || btn.current?.contains(t)) return;
      setOpen(false);
    };
    const opened = Date.now();
    const away = (e: Event) => {
      if (Date.now() - opened < 250) return;
      const t = e.target;
      if (list.current && t instanceof Node && list.current.contains(t)) return;
      if (e.type === "scroll" && t instanceof Node && t !== document && !t.contains(btn.current)) return;
      setOpen(false);
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("resize", away);
    window.addEventListener("scroll", away, true);
    return () => {
      clearTimeout(t);
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("resize", away);
      window.removeEventListener("scroll", away, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const pick = (o: Opt) => {
    if (o.disabled) return;
    setOpen(false);
    if (o.value !== String(value ?? "")) onChange({ target: { value: o.value } });
    btn.current?.focus({ preventScroll: true });
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      setOpen(true);
      return;
    }
    if (!open) return;
    if (e.key === "Escape" || e.key === "Tab") {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
      }
      setOpen(false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setHi((h) => Math.min(opts.length - 1, h + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHi((h) => Math.max(0, h - 1));
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const o = opts[hi];
      if (o) pick(o);
    }
  };

  return (
    <>
      <button
        ref={btn}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        title={title ?? label}
        data-testid={rest["data-testid"]}
        data-style={rest["data-style"]}
        data-value={cur?.value ?? ""}
        disabled={disabled}
        className={"nodra-select inline-flex min-w-0 items-center justify-between gap-1.5 text-left disabled:opacity-50 " + (className ?? "")}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={onKey}
      >
        <span className="min-w-0 truncate">{cur?.label ?? ""}</span>
        <ChevronDown size={14} className={"shrink-0 text-muted transition-transform duration-150 " + (open ? "rotate-180" : "")} />
      </button>
      {open &&
        createPortal(
          <div
            ref={list}
            role="listbox"
            aria-label={label}
            onKeyDown={onKey}
            style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, width: pos?.width, maxHeight: pos?.maxH }}
            className="pop scroll-thin fixed z-[120] overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-[var(--shadow)]"
          >
            {opts.map((o, i) => {
              const sel = o.value === String(value ?? "");
              return (
                <div
                  key={o.value + i}
                  role="option"
                  aria-selected={sel}
                  aria-disabled={o.disabled || undefined}
                  data-value={o.value}
                  onPointerEnter={() => setHi(i)}
                  onClick={() => pick(o)}
                  className={
                    "flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm [@media(pointer:coarse)]:py-2.5 " +
                    (o.disabled ? "opacity-40 " : "") +
                    (i === hi ? "bg-surface2 " : "") +
                    (sel ? "font-medium text-accent" : "text-text")
                  }
                >
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  {sel && <Check size={14} className="shrink-0" />}
                </div>
              );
            })}
          </div>,
          document.body,
        )}
    </>
  );
}
