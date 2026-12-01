import type { ReactNode } from "react";

export type BadgeVariant =
  | "playable"
  | "breezy"
  | "not_today"
  | "open"
  | "closed"
  | "success"
  | "duplicate";

const variantClass: Record<BadgeVariant, string> = {
  playable: "badge-green",
  open: "badge-green",
  success: "badge-green",
  breezy: "badge-amber",
  duplicate: "badge-amber",
  not_today: "badge-grey",
  closed: "badge-grey",
};

type BadgeProps = {
  variant: BadgeVariant;
  /** Label text, supplied by the caller from `content`. */
  children: ReactNode;
};

export function Badge({ variant, children }: BadgeProps) {
  return (
    <span className={`badge ${variantClass[variant]}`} data-variant={variant}>
      {children}
    </span>
  );
}
