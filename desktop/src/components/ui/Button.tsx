import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "glass";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-amber text-ink hover:brightness-105",
  secondary: "bg-tonal text-app-text hover:bg-tonal-hover",
  glass: "bg-app-text/[0.09] text-app-text hover:bg-app-text/[0.16]",
  ghost: "text-muted hover:bg-surface-2 hover:text-app-text",
  danger: "text-rust hover:bg-[color-mix(in_srgb,var(--rg-rust)_12%,transparent)]",
};

export function Button({
  variant = "primary",
  className = "",
  children,
  ...rest
}: {
  variant?: Variant;
  children: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={`inline-flex cursor-pointer items-center justify-center gap-2 h-11 rounded-full px-6 text-sm font-semibold transition-[background-color,color,filter,scale] duration-150 ease-[var(--rg-ease)] active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 ${VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
