"use client";

import { useCallback, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/utils/action";

/**
 * Runs a server action with a pending state, toast feedback and a router
 * refresh. Concurrent clicks are ignored to prevent duplicate submissions.
 */
export function useAction() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [running, setRunning] = useState(false);
  const inFlight = useRef(false);

  const run = useCallback(
    async <T,>(
      action: () => Promise<ActionResult<T>>,
      opts: { success?: string; onSuccess?: (data: T) => void; refresh?: boolean; silent?: boolean } = {},
    ): Promise<ActionResult<T> | null> => {
      if (inFlight.current) return null;
      inFlight.current = true;
      setRunning(true);
      try {
        const result = await action();
        if (result.ok) {
          if (!opts.silent) toast.success(opts.success ?? result.message ?? "Saved.");
          opts.onSuccess?.(result.data);
          if (opts.refresh !== false) startTransition(() => router.refresh());
        } else {
          toast.error(result.error);
        }
        return result;
      } catch {
        toast.error("Network error. Check your connection and try again.");
        return null;
      } finally {
        inFlight.current = false;
        setRunning(false);
      }
    },
    [router],
  );

  return { run, pending: running || isPending };
}

export function newIdempotencyKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
