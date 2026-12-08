"use client";

import type { ReactNode } from "react";
import type { FeatureKey } from "@/lib/plannedFeatures";
import { useUi } from "@/store/ui";

type Props = {
  k: FeatureKey;
  children: ReactNode;
  className?: string;
  label?: string;
  as?: "button" | "div";
};

function toggle(k: FeatureKey, el: HTMLElement) {
  const { feature, openFeature, closeFeature } = useUi.getState();
  if (feature?.trigger === el) closeFeature();
  else openFeature(k, el);
}

export function Planned({ k, children, className, label, as = "button" }: Props) {
  if (as === "div") {
    return (
      <div
        role="button"
        tabIndex={0}
        data-feature={k}
        aria-label={label}
        className={className}
        onClick={(e) => toggle(k, e.currentTarget)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggle(k, e.currentTarget);
          }
        }}
      >
        {children}
      </div>
    );
  }
  return (
    <button
      type="button"
      data-feature={k}
      aria-label={label}
      title={label}
      className={className}
      onClick={(e) => toggle(k, e.currentTarget)}
    >
      {children}
    </button>
  );
}
