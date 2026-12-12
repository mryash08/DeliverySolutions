import { Layers } from "lucide-react";

export function Brand({ dark = false }: { dark?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <div className={dark ? "rounded-md bg-primary p-1.5 text-white" : "rounded-md bg-white/10 p-1.5 text-white"}>
        <Layers className="size-4" />
      </div>
      <div className="leading-tight">
        <div className={dark ? "text-sm font-semibold text-foreground" : "text-sm font-semibold text-white"}>
          AluTrack
        </div>
        <div className={dark ? "text-[11px] text-muted-foreground" : "text-[11px] text-sidebar-muted"}>
          Order &amp; Processing
        </div>
      </div>
    </div>
  );
}
