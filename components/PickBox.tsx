"use client";

import { Check } from "lucide-react";

export function PickBox({ on }: { on: boolean }) {
  return (
    <span className="nd-box" data-on={on}>
      <Check size={13} strokeWidth={3.2} />
    </span>
  );
}
