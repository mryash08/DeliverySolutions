"use client";

import { useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/utils/action";
import { useAction } from "./use-action";

/** Confirmation dialog that optionally collects a reason / remarks. */
export function ReasonDialog({
  trigger,
  title,
  description,
  confirmLabel = "Confirm",
  reasonLabel = "Reason",
  requireReason = true,
  destructive = false,
  onConfirm,
}: {
  trigger: ReactNode;
  title: string;
  description?: string;
  confirmLabel?: string;
  reasonLabel?: string;
  requireReason?: boolean;
  destructive?: boolean;
  onConfirm: (reason: string) => Promise<ActionResult<unknown>>;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const { run, pending } = useAction();
  const invalid = requireReason && !reason.trim();

  return (
    <Dialog open={open} onOpenChange={(o) => (setOpen(o), o || setReason(""))}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="reason">
            {reasonLabel}
            {requireReason ? " *" : " (optional)"}
          </Label>
          <Textarea id="reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
            Close
          </Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            disabled={invalid || pending}
            onClick={() =>
              run(() => onConfirm(reason.trim()), {
                onSuccess: () => {
                  setOpen(false);
                  setReason("");
                },
              })
            }
          >
            {pending && <Loader2 className="animate-spin" />}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
