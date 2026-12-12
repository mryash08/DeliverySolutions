"use client";

import { useMemo, useRef, useState } from "react";
import { Loader2, Plus, Scissors, Split, Trash2, Undo2, Users } from "lucide-react";
import { toast } from "sonner";
import { allocateAction, cancelAllocationAction } from "@/features/suppliers/actions";
import { shortCloseItemAction } from "@/features/orders/actions";
import type { AllocationOverview, CompanyOption, OrderItemProgress } from "@/features/orders/queries";
import { newIdempotencyKey, useAction } from "@/components/shared/use-action";
import { ReasonDialog } from "@/components/shared/reason-dialog";
import { AllocationStatusBadge } from "@/components/shared/status-badges";
import { Badge } from "@/components/ui/badge";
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
import { QtyInput, toInt } from "./qty-input";

const OWN_STOCK = "__own__";

type DraftRow = { key: string; itemId: string; supplier: string; pieces: string; previousId?: string };

let k = 0;
const key = () => `a${++k}`;

export function AllocationPanel({
  orderId,
  items,
  allocations,
  rates,
  suppliers,
  canAllocate,
  canEdit,
}: {
  orderId: string;
  items: OrderItemProgress[];
  allocations: AllocationOverview[];
  rates: Record<string, { rate: number | null; rate_unit: string | null; notes: string | null }>;
  suppliers: CompanyOption[];
  /** Window maker and order is in the allocation stage. */
  canAllocate: boolean;
  /** Window maker and order is workable (withdraw allocations, short close). */
  canEdit: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<DraftRow[]>([]);
  const idem = useRef(newIdempotencyKey());
  const { run, pending } = useAction();

  const itemById = useMemo(() => new Map(items.map((i) => [i.order_item_id, i])), [items]);
  const unallocatedTotal = items.reduce((s, i) => s + (i.unallocated_pieces ?? 0), 0);

  function openDialog(prefill?: DraftRow[]) {
    idem.current = newIdempotencyKey();
    setRows(
      prefill ??
        items
          .filter((i) => (i.unallocated_pieces ?? 0) > 0)
          .map((i) => ({ key: key(), itemId: i.order_item_id, supplier: "", pieces: String(i.unallocated_pieces) })),
    );
    setOpen(true);
  }

  const perLine = new Map<string, number>();
  rows.forEach((r) => perLine.set(r.itemId, (perLine.get(r.itemId) ?? 0) + toInt(r.pieces)));
  const overLines = [...perLine.entries()].filter(([id, n]) => n > (itemById.get(id)?.unallocated_pieces ?? 0));
  const validRows = rows.filter((r) => r.itemId && r.supplier && toInt(r.pieces) > 0);

  async function submit() {
    if (overLines.length) {
      toast.error("Some lines are allocated more than the pieces left. Reduce the quantities.");
      return;
    }
    if (!validRows.length) {
      toast.error("Select a supplier and quantity for at least one line.");
      return;
    }
    const missing = rows.filter((r) => toInt(r.pieces) > 0 && !r.supplier).length;
    if (missing) {
      toast.error(`Select a supplier for ${missing} line(s), or set their quantity to 0.`);
      return;
    }
    await run(
      () =>
        allocateAction({
          orderId,
          idempotencyKey: idem.current,
          allocations: validRows.map((r) => ({
            order_item_id: r.itemId,
            source: r.supplier === OWN_STOCK ? "OWN_STOCK" : "SUPPLIER",
            supplier_company_id: r.supplier === OWN_STOCK ? undefined : r.supplier,
            pieces: toInt(r.pieces),
            previous_allocation_id: r.previousId,
          })),
        }),
      { onSuccess: () => setOpen(false) },
    );
  }

  const bySupplier = useMemo(() => {
    const map = new Map<string, { name: string; pieces: number; confirmed: number; count: number }>();
    for (const a of allocations) {
      if (a.status === "CANCELLED" || a.status === "REJECTED") continue;
      const name = a.source === "OWN_STOCK" ? "Own stock (workshop)" : (a.supplier_name ?? "Supplier");
      const id = a.source === "OWN_STOCK" ? OWN_STOCK : a.supplier_company_id;
      const cur = map.get(id) ?? { name, pieces: 0, confirmed: 0, count: 0 };
      cur.pieces += a.allocated_pieces;
      cur.confirmed += a.confirmed_pieces;
      cur.count += 1;
      map.set(id, cur);
    }
    return [...map.values()];
  }, [allocations]);

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Supplier allocation</CardTitle>
          <CardDescription>
            Split each line across one or more suppliers, or mark it as your own workshop stock. Suppliers only see
            their own allocations.
          </CardDescription>
        </div>
        {canAllocate && unallocatedTotal > 0 && (
          <Button size="sm" onClick={() => openDialog()}>
            <Users /> Allocate {formatNumber(unallocatedTotal)} pcs
          </Button>
        )}
      </CardHeader>
      <CardContent className="grid gap-4">
        {bySupplier.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {bySupplier.map((s) => (
              <div key={s.name} className="rounded-md border bg-muted/40 px-3 py-2 text-sm">
                <div className="font-medium">{s.name}</div>
                <div className="text-xs text-muted-foreground">
                  {s.count} line(s) · {formatNumber(s.pieces)} allocated · {formatNumber(s.confirmed)} confirmed
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b text-left text-xs text-muted-foreground uppercase">
              <tr>
                <th className="py-2 pr-2">Line</th>
                <th className="py-2 pr-2">Supplier</th>
                <th className="py-2 pr-2 text-right">Allocated</th>
                <th className="py-2 pr-2 text-right">Confirmed</th>
                <th className="py-2 pr-2 text-right">Ready</th>
                <th className="py-2 pr-2 text-right">Picked</th>
                <th className="py-2 pr-2">Status</th>
                <th className="py-2 pr-2">Rate</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const lineAllocs = allocations.filter((a) => a.order_item_id === item.order_item_id);
                return [
                  <tr key={item.order_item_id} className="border-b bg-muted/30">
                    <td colSpan={9} className="py-1.5 pr-2">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="font-medium">
                          #{item.line_no} {item.section_name} · {formatNumber(item.size_mm)} mm ·{" "}
                          {formatNumber(item.length_feet)} ft
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {formatNumber(item.effective_pieces)} pcs
                          {item.short_closed_pieces > 0 && ` (${item.short_closed_pieces} short closed)`}
                        </span>
                        {(item.unallocated_pieces ?? 0) > 0 && (
                          <Badge variant="amber">{formatNumber(item.unallocated_pieces)} unallocated</Badge>
                        )}
                        {canAllocate && (item.unallocated_pieces ?? 0) > 0 && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 px-2 text-xs"
                            onClick={() =>
                              openDialog([
                                {
                                  key: key(),
                                  itemId: item.order_item_id,
                                  supplier: "",
                                  pieces: String(item.unallocated_pieces),
                                },
                              ])
                            }
                          >
                            <Plus className="size-3" /> Allocate
                          </Button>
                        )}
                        {canEdit && (item.unallocated_pieces ?? 0) > 0 && <ShortCloseDialog item={item} />}
                      </div>
                    </td>
                  </tr>,
                  ...lineAllocs.map((a) => {
                    const rate = rates[a.id];
                    const openPieces = a.allocated_pieces - a.confirmed_pieces;
                    const canReallocate =
                      canAllocate &&
                      (a.status === "REJECTED" || (a.status === "PARTIALLY_ACCEPTED" && openPieces > 0)) &&
                      (item.unallocated_pieces ?? 0) > 0;
                    const canCancel =
                      canEdit &&
                      ["PENDING", "ACCEPTED", "PARTIALLY_ACCEPTED", "READY_FOR_PICKUP"].includes(a.status) &&
                      (a.scheduled_pieces ?? 0) === 0;
                    return (
                      <tr key={a.id} className="border-b last:border-0">
                        <td className="py-2 pr-2 text-muted-foreground">↳</td>
                        <td className="py-2 pr-2">
                          {a.source === "OWN_STOCK" ? (
                            <span>Own stock (workshop)</span>
                          ) : (
                            <span>{a.supplier_name}</span>
                          )}
                          {a.supplier_remarks && (
                            <div className="text-xs text-muted-foreground">“{a.supplier_remarks}”</div>
                          )}
                        </td>
                        <td className="py-2 pr-2 text-right tabular-nums">{formatNumber(a.allocated_pieces)}</td>
                        <td className="py-2 pr-2 text-right tabular-nums">{formatNumber(a.confirmed_pieces)}</td>
                        <td className="py-2 pr-2 text-right tabular-nums">{formatNumber(a.ready_pieces)}</td>
                        <td className="py-2 pr-2 text-right tabular-nums">{formatNumber(a.picked_pieces)}</td>
                        <td className="py-2 pr-2">
                          <AllocationStatusBadge status={a.status} />
                        </td>
                        <td className="py-2 pr-2 text-xs">
                          {rate?.rate != null ? `₹${formatNumber(rate.rate)} ${rateUnit(rate.rate_unit)}` : "—"}
                        </td>
                        <td className="py-2 text-right whitespace-nowrap">
                          {canReallocate && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2"
                              title="Reallocate the open quantity to another supplier"
                              onClick={() =>
                                openDialog([
                                  {
                                    key: key(),
                                    itemId: a.order_item_id,
                                    supplier: "",
                                    pieces: String(
                                      Math.min(
                                        a.status === "REJECTED" ? a.allocated_pieces : openPieces,
                                        item.unallocated_pieces ?? 0,
                                      ),
                                    ),
                                    previousId: a.id,
                                  },
                                ])
                              }
                            >
                              <Undo2 /> Reallocate
                            </Button>
                          )}
                          {canCancel && (
                            <ReasonDialog
                              trigger={
                                <Button size="sm" variant="ghost" className="h-7 px-2 text-destructive">
                                  <Trash2 /> Withdraw
                                </Button>
                              }
                              title="Withdraw this allocation?"
                              description={`${formatNumber(a.allocated_pieces)} pcs of line #${a.line_no} will return to unallocated. The supplier is notified.`}
                              confirmLabel="Withdraw"
                              destructive
                              onConfirm={(reason) => cancelAllocationAction({ id: a.id, reason })}
                            />
                          )}
                        </td>
                      </tr>
                    );
                  }),
                ];
              })}
            </tbody>
          </table>
        </div>
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Allocate material to suppliers</DialogTitle>
            <DialogDescription>
              Use “Split” to divide a line between suppliers. A line cannot be allocated beyond its unallocated pieces.
            </DialogDescription>
          </DialogHeader>
          <div className="grid max-h-[55vh] gap-2 overflow-y-auto pr-1">
            {rows.map((r, idx) => {
              const item = itemById.get(r.itemId);
              const over = overLines.some(([id]) => id === r.itemId);
              return (
                <div
                  key={r.key}
                  className="grid gap-2 rounded-md border p-2 sm:grid-cols-[1.4fr_1.2fr_100px_auto] sm:items-center"
                >
                  <div className="min-w-0 text-sm">
                    <div className="truncate font-medium">
                      #{item?.line_no} {item?.section_name}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {formatNumber(item?.size_mm)} mm · {formatNumber(item?.length_feet)} ft ·{" "}
                      <span className={over ? "font-medium text-destructive" : ""}>
                        {formatNumber(item?.unallocated_pieces)} left
                      </span>
                      {r.previousId && " · reallocation"}
                    </div>
                  </div>
                  <select
                    aria-label="Supplier"
                    className="h-9 rounded-md border border-input bg-white px-2 text-sm"
                    value={r.supplier}
                    onChange={(e) =>
                      setRows((rs) => rs.map((x) => (x.key === r.key ? { ...x, supplier: e.target.value } : x)))
                    }
                  >
                    <option value="">Select supplier…</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                        {s.city ? ` – ${s.city}` : ""}
                      </option>
                    ))}
                    <option value={OWN_STOCK}>Own stock (my workshop)</option>
                  </select>
                  <QtyInput
                    aria-label="Pieces"
                    value={r.pieces}
                    max={item?.unallocated_pieces ?? 0}
                    className="w-full"
                    onChange={(v) => setRows((rs) => rs.map((x) => (x.key === r.key ? { ...x, pieces: v } : x)))}
                  />
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      title="Split this line with another supplier"
                      onClick={() =>
                        setRows((rs) => {
                          const next = [...rs];
                          next.splice(idx + 1, 0, { key: key(), itemId: r.itemId, supplier: "", pieces: "" });
                          return next;
                        })
                      }
                    >
                      <Split />
                    </Button>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      className="text-destructive"
                      title="Remove"
                      onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </div>
              );
            })}
            {!rows.length && <p className="text-sm text-muted-foreground">Nothing left to allocate.</p>}
          </div>
          {suppliers.length === 0 && (
            <p className="text-sm text-amber-700">No active supplier is registered yet. You can still use own stock.</p>
          )}
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">{validRows.length} allocation(s)</span>
            <span>
              Total: <strong>{formatNumber(validRows.reduce((s, r) => s + toInt(r.pieces), 0))}</strong> pcs
            </span>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button onClick={() => void submit()} disabled={pending || !validRows.length}>
              {pending && <Loader2 className="animate-spin" />} Send to suppliers
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function rateUnit(unit: string | null) {
  return unit === "PER_KG" ? "/kg" : unit === "PER_FOOT" ? "/ft" : unit === "PER_PIECE" ? "/pc" : "";
}

function ShortCloseDialog({ item }: { item: OrderItemProgress }) {
  const [open, setOpen] = useState(false);
  const [pieces, setPieces] = useState("");
  const [remarks, setRemarks] = useState("");
  const { run, pending } = useAction();
  const max = Math.min(item.unallocated_pieces ?? 0, (item.effective_pieces ?? 0) - 1);
  if (max <= 0) return null;
  return (
    <>
      <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => setOpen(true)}>
        <Scissors className="size-3" /> Short close
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Short close line #{item.line_no}</DialogTitle>
            <DialogDescription>
              Write off pieces that will not be supplied (for example, no supplier has stock). The order can then
              progress without them.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="allocation-pieces-to-short-close-ma">Pieces to short close (max {max})</Label>
              <Input
                id="allocation-pieces-to-short-close-ma"
                inputMode="numeric"
                value={pieces}
                onChange={(e) => setPieces(e.target.value.replace(/\D/g, ""))}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="allocation-reason">Reason *</Label>
              <Textarea
                id="allocation-reason"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                rows={2}
                maxLength={500}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={pending || !remarks.trim() || toInt(pieces) < 1 || toInt(pieces) > max}
              onClick={() =>
                run(() => shortCloseItemAction({ orderItemId: item.order_item_id, pieces: toInt(pieces), remarks }), {
                  onSuccess: () => setOpen(false),
                })
              }
            >
              Short close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
