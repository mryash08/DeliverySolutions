"use client";

import { useState } from "react";
import { Check, CheckCheck, IndianRupee, Loader2, PackageCheck, X } from "lucide-react";
import {
  markReadyAction,
  respondAllocationAction,
  respondAllocationsAction,
  updateRateAction,
} from "@/features/suppliers/actions";
import type { AllocationOverview } from "@/features/orders/queries";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { useAction } from "@/components/shared/use-action";
import { AllocationStatusBadge } from "@/components/shared/status-badges";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatNumber } from "@/lib/utils/format";
import { toInt } from "./qty-input";

type Rate = { rate: number | null; rate_unit: string | null; notes: string | null };
type Decision = "ACCEPT" | "PARTIAL" | "REJECT";

const RATE_UNITS = [
  { value: "PER_KG", label: "per kg" },
  { value: "PER_FOOT", label: "per foot" },
  { value: "PER_PIECE", label: "per piece" },
];

/** The supplier's own allocations on this order (RLS hides other suppliers). */
export function SupplierPanel({
  allocations,
  rates,
  workable,
}: {
  allocations: AllocationOverview[];
  rates: Record<string, Rate>;
  workable: boolean;
}) {
  const pending = allocations.filter((a) => a.status === "PENDING");
  const totalAllocated = allocations
    .filter((a) => a.status !== "CANCELLED")
    .reduce((s, a) => s + a.allocated_pieces, 0);

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Your allocation</CardTitle>
          <CardDescription>
            {allocations.length} line(s) · {formatNumber(totalAllocated)} pcs requested from you. Confirm what you can
            supply, then mark material ready when it can be collected.
          </CardDescription>
        </div>
        {workable && pending.length > 1 && (
          <ConfirmButton
            trigger={
              <Button size="sm" variant="success">
                <CheckCheck /> Accept all {pending.length} pending
              </Button>
            }
            title="Accept all pending lines in full?"
            description={`${formatNumber(pending.reduce((s, a) => s + a.allocated_pieces, 0))} pcs across ${pending.length} line(s) will be confirmed.`}
            confirmLabel="Accept all"
            onConfirm={() =>
              respondAllocationsAction({
                responses: pending.map((a) => ({ allocation_id: a.id, decision: "ACCEPT" })),
              })
            }
          />
        )}
      </CardHeader>
      <CardContent className="grid gap-3">
        {allocations.map((a) => (
          <div key={a.id} className="grid gap-3 rounded-md border p-3 md:grid-cols-[1fr_auto] md:items-center">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">
                  #{a.line_no} {a.section_name}
                </span>
                <AllocationStatusBadge status={a.status} />
              </div>
              <div className="mt-1 grid grid-cols-2 gap-x-4 gap-y-0.5 text-sm text-muted-foreground sm:grid-cols-4">
                <span>
                  Size: <strong className="text-foreground">{formatNumber(a.size_mm)} mm</strong>
                </span>
                <span>
                  Length: <strong className="text-foreground">{formatNumber(a.length_feet)} ft</strong>
                </span>
                <span>
                  Requested: <strong className="text-foreground">{formatNumber(a.allocated_pieces)}</strong>
                </span>
                <span>
                  Confirmed: <strong className="text-foreground">{formatNumber(a.confirmed_pieces)}</strong>
                </span>
                <span>
                  Ready: <strong className="text-foreground">{formatNumber(a.ready_pieces)}</strong>
                </span>
                <span>
                  Picked: <strong className="text-foreground">{formatNumber(a.picked_pieces)}</strong>
                </span>
                <span>
                  Running ft:{" "}
                  <strong className="text-foreground">{formatNumber(a.length_feet * a.allocated_pieces)}</strong>
                </span>
                {rates[a.id]?.rate != null && (
                  <span>
                    Rate:{" "}
                    <strong className="text-foreground">
                      ₹{formatNumber(rates[a.id].rate)}{" "}
                      {RATE_UNITS.find((u) => u.value === rates[a.id].rate_unit)?.label}
                    </strong>
                  </span>
                )}
              </div>
              {a.remarks && <p className="mt-1 text-xs text-muted-foreground">Window maker: {a.remarks}</p>}
              {a.supplier_remarks && (
                <p className="mt-1 text-xs text-muted-foreground">Your remarks: {a.supplier_remarks}</p>
              )}
            </div>
            {workable && (
              <div className="flex flex-wrap gap-2 md:justify-end">
                {a.status === "PENDING" && <RespondDialog allocation={a} />}
                {["ACCEPTED", "PARTIALLY_ACCEPTED", "READY_FOR_PICKUP", "PARTIALLY_PICKED"].includes(a.status) &&
                  a.ready_pieces < a.confirmed_pieces && <ReadyDialog allocation={a} />}
                {a.source === "SUPPLIER" && !["REJECTED", "CANCELLED"].includes(a.status) && (
                  <RateDialog allocationId={a.id} rate={rates[a.id]} />
                )}
              </div>
            )}
          </div>
        ))}
        {!allocations.length && (
          <p className="text-sm text-muted-foreground">No lines are allocated to you on this order.</p>
        )}
      </CardContent>
    </Card>
  );
}

function RespondDialog({ allocation: a }: { allocation: AllocationOverview }) {
  const [open, setOpen] = useState(false);
  const [decision, setDecision] = useState<Decision>("ACCEPT");
  const [confirmed, setConfirmed] = useState("");
  const [remarks, setRemarks] = useState("");
  const [rate, setRate] = useState("");
  const [rateUnit, setRateUnit] = useState("PER_KG");
  const { run, pending } = useAction();
  const partialInvalid = decision === "PARTIAL" && !(toInt(confirmed) >= 1 && toInt(confirmed) < a.allocated_pieces);
  const rejectInvalid = decision === "REJECT" && !remarks.trim();

  const openWith = (d: Decision) => {
    setDecision(d);
    setOpen(true);
  };

  return (
    <>
      <Button size="sm" variant="success" onClick={() => openWith("ACCEPT")}>
        <Check /> Respond
      </Button>
      <Button size="sm" variant="outline" className="text-destructive" onClick={() => openWith("REJECT")}>
        <X /> Reject
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Line #{a.line_no}: {a.section_name} {formatNumber(a.size_mm)} mm × {formatNumber(a.length_feet)} ft
            </DialogTitle>
            <DialogDescription>{formatNumber(a.allocated_pieces)} pieces requested.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ["ACCEPT", "Accept all"],
                  ["PARTIAL", "Partial"],
                  ["REJECT", "Reject"],
                ] as const
              ).map(([d, label]) => (
                <Button
                  key={d}
                  type="button"
                  variant={decision === d ? (d === "REJECT" ? "destructive" : "default") : "outline"}
                  onClick={() => setDecision(d)}
                >
                  {label}
                </Button>
              ))}
            </div>
            {decision === "PARTIAL" && (
              <div className="grid gap-1.5">
                <Label htmlFor="supplier-p-pieces-you-can-supply-1">
                  Pieces you can supply (1–{a.allocated_pieces - 1})
                </Label>
                <Input
                  id="supplier-p-pieces-you-can-supply-1"
                  inputMode="numeric"
                  value={confirmed}
                  onChange={(e) => setConfirmed(e.target.value.replace(/\D/g, ""))}
                />
              </div>
            )}
            {decision !== "REJECT" && (
              <div className="grid grid-cols-[1fr_140px] gap-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="supplier-p-rate-optional">Rate (optional, ₹)</Label>
                  <Input
                    id="supplier-p-rate-optional"
                    inputMode="decimal"
                    value={rate}
                    onChange={(e) => setRate(e.target.value.replace(/[^0-9.]/g, ""))}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="supplier-p-unit">Unit</Label>
                  <select
                    id="supplier-p-unit"
                    className="h-9 rounded-md border border-input bg-white px-2 text-sm"
                    value={rateUnit}
                    onChange={(e) => setRateUnit(e.target.value)}
                  >
                    {RATE_UNITS.map((u) => (
                      <option key={u.value} value={u.value}>
                        {u.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
            <div className="grid gap-1.5">
              <Label>{decision === "REJECT" ? "Reason *" : "Remarks"}</Label>
              <Textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} rows={2} maxLength={500} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button
              variant={decision === "REJECT" ? "destructive" : "default"}
              disabled={pending || partialInvalid || rejectInvalid}
              onClick={() =>
                run(
                  () =>
                    respondAllocationAction({
                      allocation_id: a.id,
                      decision,
                      confirmed_pieces: decision === "PARTIAL" ? toInt(confirmed) : undefined,
                      remarks: remarks || undefined,
                      rate: decision !== "REJECT" && rate ? Number(rate) : undefined,
                      rate_unit: decision !== "REJECT" && rate ? rateUnit : undefined,
                    }),
                  { onSuccess: () => setOpen(false) },
                )
              }
            >
              {pending && <Loader2 className="animate-spin" />}
              {decision === "REJECT" ? "Reject allocation" : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function ReadyDialog({ allocation: a }: { allocation: AllocationOverview }) {
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(String(a.confirmed_pieces));
  const [remarks, setRemarks] = useState("");
  const { run, pending } = useAction();
  const n = toInt(ready);
  const invalid = !(n > a.ready_pieces && n <= a.confirmed_pieces);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <PackageCheck /> Mark ready
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Material ready for pickup</DialogTitle>
            <DialogDescription>
              Line #{a.line_no} {a.section_name}. Enter the total pieces ready so far (currently {a.ready_pieces} of{" "}
              {a.confirmed_pieces}). The colour party is notified.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="supplier-p-total-ready-pieces">Total ready pieces</Label>
              <Input
                id="supplier-p-total-ready-pieces"
                inputMode="numeric"
                value={ready}
                onChange={(e) => setReady(e.target.value.replace(/\D/g, ""))}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="supplier-p-remarks">Remarks</Label>
              <Textarea
                id="supplier-p-remarks"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                rows={2}
                maxLength={300}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={pending || invalid}
              onClick={() =>
                run(() => markReadyAction({ allocationId: a.id, readyPieces: n, remarks: remarks || undefined }), {
                  onSuccess: () => setOpen(false),
                })
              }
            >
              Mark ready
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function RateDialog({ allocationId, rate }: { allocationId: string; rate?: Rate }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(rate?.rate != null ? String(rate.rate) : "");
  const [unit, setUnit] = useState(rate?.rate_unit ?? "PER_KG");
  const [notes, setNotes] = useState(rate?.notes ?? "");
  const { run, pending } = useAction();
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <IndianRupee /> {rate?.rate != null ? "Edit rate" : "Add rate"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rate for this allocation</DialogTitle>
            <DialogDescription>
              Visible only to you and the window maker. Used for billing in a later version.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-[1fr_140px] gap-2">
            <div className="grid gap-1.5">
              <Label htmlFor="supplier-p-rate">Rate (₹)</Label>
              <Input
                id="supplier-p-rate"
                inputMode="decimal"
                value={value}
                onChange={(e) => setValue(e.target.value.replace(/[^0-9.]/g, ""))}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="supplier-p-unit-2">Unit</Label>
              <select
                id="supplier-p-unit-2"
                className="h-9 rounded-md border border-input bg-white px-2 text-sm"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
              >
                {RATE_UNITS.map((u) => (
                  <option key={u.value} value={u.value}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="supplier-p-notes">Notes</Label>
            <Input id="supplier-p-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={pending || value === ""}
              onClick={() =>
                run(
                  () =>
                    updateRateAction({ allocationId, rate: Number(value), rateUnit: unit, notes: notes || undefined }),
                  { onSuccess: () => setOpen(false) },
                )
              }
            >
              Save rate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
