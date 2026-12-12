"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Loader2, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type FilterSelect = { name: string; label: string; options: { value: string; label: string }[] };

/**
 * URL-driven search and filters. Pages read the same search params on the
 * server, so filtered views are shareable and survive refreshes.
 */
export function ListFilters({
  placeholder = "Search order number or company…",
  selects = [],
  dates = false,
  delayedToggle = false,
}: {
  placeholder?: string;
  selects?: FilterSelect[];
  dates?: boolean;
  delayedToggle?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(params.get("q") ?? "");

  function update(patch: Record<string, string | null>) {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    startTransition(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
  }

  // Debounced search
  useEffect(() => {
    if ((params.get("q") ?? "") === q) return;
    const t = setTimeout(() => update({ q: q.trim() || null }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const active = ["q", "status", "from", "to", "delayed", ...selects.map((s) => s.name)].some((k) => params.get(k));

  return (
    <div className="mb-4 flex flex-wrap items-end gap-2">
      <div className="relative min-w-56 flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={placeholder}
          className="pl-8"
          aria-label="Search"
        />
      </div>
      {selects.map((s) => (
        <select
          key={s.name}
          aria-label={s.label}
          className="h-9 max-w-52 rounded-md border border-input bg-white px-2 text-sm"
          value={params.get(s.name) ?? ""}
          onChange={(e) => update({ [s.name]: e.target.value || null })}
        >
          <option value="">{s.label}: all</option>
          {s.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ))}
      {dates && (
        <>
          <Input
            type="date"
            aria-label="From date"
            className="w-38"
            value={params.get("from") ?? ""}
            onChange={(e) => update({ from: e.target.value || null })}
          />
          <Input
            type="date"
            aria-label="To date"
            className="w-38"
            value={params.get("to") ?? ""}
            onChange={(e) => update({ to: e.target.value || null })}
          />
        </>
      )}
      {delayedToggle && (
        <label className="flex h-9 items-center gap-2 rounded-md border bg-white px-2.5 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={params.get("delayed") === "1"}
            onChange={(e) => update({ delayed: e.target.checked ? "1" : null })}
          />
          Delayed only
        </label>
      )}
      {active && (
        <Button
          variant="ghost"
          size="sm"
          className="h-9"
          onClick={() => {
            setQ("");
            const view = params.get("view");
            startTransition(() => router.replace(view ? `${pathname}?view=${view}` : pathname, { scroll: false }));
          }}
        >
          <X /> Clear
        </Button>
      )}
      {pending && <Loader2 className="mb-2 size-4 animate-spin text-muted-foreground" />}
    </div>
  );
}
