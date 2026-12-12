"use client";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Whole-number quantity input (pieces) with an optional max hint. */
export function QtyInput({
  value,
  onChange,
  max,
  className,
  ...rest
}: {
  value: string;
  onChange: (value: string) => void;
  max?: number;
  className?: string;
  "aria-label"?: string;
  disabled?: boolean;
  id?: string;
}) {
  const n = Number(value);
  const invalid = value !== "" && (!Number.isInteger(n) || n < 0 || (max !== undefined && n > max));
  return (
    <Input
      inputMode="numeric"
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/[^0-9]/g, ""))}
      aria-invalid={invalid || undefined}
      className={cn("h-8 w-24 tabular-nums", className)}
      placeholder={max !== undefined ? `≤ ${max}` : undefined}
      {...rest}
    />
  );
}

export const toInt = (v: string) => (v === "" ? 0 : Math.trunc(Number(v)) || 0);
