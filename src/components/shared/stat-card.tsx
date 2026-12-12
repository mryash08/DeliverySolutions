import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/utils/format";

const tones = {
  navy: "bg-blue-50 text-blue-800",
  amber: "bg-amber-50 text-amber-700",
  cyan: "bg-cyan-50 text-cyan-700",
  purple: "bg-violet-50 text-violet-700",
  green: "bg-emerald-50 text-emerald-700",
  red: "bg-red-50 text-red-700",
  gray: "bg-slate-100 text-slate-700",
} as const;

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = "navy",
  href,
  hint,
}: {
  label: string;
  value: number;
  icon: LucideIcon;
  tone?: keyof typeof tones;
  href?: string;
  hint?: string;
}) {
  const body = (
    <div
      className={cn(
        "flex h-full items-center gap-3 rounded-lg border bg-card p-4 shadow-xs transition-colors",
        href && "hover:border-primary/40 hover:bg-accent/40",
      )}
    >
      <div className={cn("rounded-md p-2.5", tones[tone])}>
        <Icon className="size-5" />
      </div>
      <div className="min-w-0">
        <div className="text-2xl leading-tight font-semibold tabular-nums">{formatNumber(value)}</div>
        <div className="truncate text-sm text-muted-foreground">{label}</div>
        {hint && <div className="truncate text-xs text-muted-foreground/80">{hint}</div>}
      </div>
    </div>
  );
  return href ? (
    <Link href={href} className="block focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none">
      {body}
    </Link>
  ) : (
    body
  );
}
