"use client";

import { useRef, useState } from "react";
import { CheckCircle2, KeyRound, Loader2, RefreshCw, Send, Truck } from "lucide-react";
import { confirmDeliveryAction, createDispatchAction } from "@/features/processing/actions";
import { regenerateCodeAction } from "@/features/pickups/actions";
import type { AttachmentRow, DeliveryWithItems, ItemProcessing, OrderItemProgress } from "@/features/orders/queries";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { newIdempotencyKey, useAction } from "@/components/shared/use-action";
import { DeliveryStatusBadge } from "@/components/shared/status-badges";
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
import { formatDateTime, formatNumber } from "@/lib/utils/format";
import { AttachmentUploader } from "../attachment-uploader";
import { AttachmentList, type AttachmentItem } from "../attachment-list";
import { QtyInput, toInt } from "./qty-input";

export function DeliveryPanel({
  orderId,
  deliveryAddress,
  deliveries,
  itemProcessing,
  items,
  attachments,
  isWindowMaker,
  isColourParty,
  workable,
  viewerUserId,
  viewerCompanyId,
}: {
  orderId: string;
  deliveryAddress: string | null;
  deliveries: DeliveryWithItems[];
  itemProcessing: ItemProcessing[];
  items: OrderItemProgress[];
  attachments: AttachmentRow[];
  isWindowMaker: boolean;
  isColourParty: boolean;
  workable: boolean;
  viewerUserId: string;
  viewerCompanyId: string | null;
}) {
  const itemById = new Map(items.map((i) => [i.order_item_id, i]));
  const dispatchable = itemProcessing
    .filter((p) => p.ready_pieces - p.dispatched_pieces > 0)
    .map((p) => ({ ...p, item: itemById.get(p.order_item_id) }));

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Dispatch &amp; delivery</CardTitle>
          <CardDescription>
            Finished material is dispatched to the window maker. Delivery is confirmed by the window maker, or by the
            driver with the window maker&apos;s delivery code.
          </CardDescription>
        </div>
        {isColourParty && workable && dispatchable.length > 0 && (
          <DispatchDialog orderId={orderId} lines={dispatchable} defaultAddress={deliveryAddress} />
        )}
      </CardHeader>
      <CardContent className="grid gap-3">
        {deliveries.length === 0 && <p className="text-sm text-muted-foreground">No dispatches yet.</p>}
        {deliveries.map((d) => {
          const total = d.items.reduce((s, i) => s + i.pieces, 0);
          const files = attachments.filter((f) => f.delivery_id === d.id) as AttachmentItem[];
          return (
            <div key={d.id} className="rounded-lg border">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b bg-muted/30 px-4 py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{d.delivery_number}</span>
                    <DeliveryStatusBadge status={d.status} />
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-4 text-sm text-muted-foreground">
                    <span>Dispatched {formatDateTime(d.dispatched_at)}</span>
                    {d.driver_name && (
                      <span>
                        Driver: {d.driver_name}
                        {d.driver_phone && ` (${d.driver_phone})`}
                      </span>
                    )}
                    {d.vehicle_number && <span>Vehicle: {d.vehicle_number}</span>}
                    {d.delivery_address && <span>To: {d.delivery_address}</span>}
                    {d.delivered_at && (
                      <span>
                        Delivered {formatDateTime(d.delivered_at)}
                        {d.receiver_name && ` · received by ${d.receiver_name}`}
                      </span>
                    )}
                  </div>
                  {d.remarks && <p className="mt-1 text-xs text-muted-foreground">Remarks: {d.remarks}</p>}
                </div>
                {d.otp && d.status === "DISPATCHED" && (
                  <div className="flex items-center gap-2 rounded-md border border-primary/30 bg-primary/5 px-3 py-1.5">
                    <KeyRound className="size-4 text-primary" />
                    <div>
                      <div className="text-[10px] font-medium text-muted-foreground uppercase">
                        Delivery code — give to driver on receipt
                      </div>
                      <div className="font-mono text-lg font-semibold tracking-[0.3em]">{d.otp}</div>
                    </div>
                    {workable && (
                      <ConfirmButton
                        trigger={
                          <Button size="icon-sm" variant="ghost" title="Generate a new code">
                            <RefreshCw />
                          </Button>
                        }
                        title="Generate a new delivery code?"
                        description="The old code stops working immediately."
                        confirmLabel="Generate"
                        onConfirm={() => regenerateCodeAction({ purpose: "DELIVERY", entityId: d.id })}
                      />
                    )}
                  </div>
                )}
              </div>
              <div className="px-4 py-2 text-sm">
                {d.items.map((i) => (
                  <div key={i.id} className="flex justify-between border-b py-1 last:border-0">
                    <span>
                      #{i.line_no} {i.section_name}
                    </span>
                    <span className="tabular-nums">{formatNumber(i.pieces)} pcs</span>
                  </div>
                ))}
                <div className="flex justify-between pt-1 font-medium">
                  <span>Total</span>
                  <span className="tabular-nums">{formatNumber(total)} pcs</span>
                </div>
              </div>
              {(files.length > 0 || (d.status !== "CANCELLED" && (isWindowMaker || isColourParty))) && (
                <div className="grid gap-2 border-t px-4 py-3">
                  {files.length > 0 && (
                    <AttachmentList files={files} currentUserId={viewerUserId} currentCompanyId={viewerCompanyId} />
                  )}
                  {(isWindowMaker || isColourParty) && d.status !== "CANCELLED" && (
                    <AttachmentUploader
                      orderId={orderId}
                      compact
                      label="Add delivery proof"
                      context={{ category: "DELIVERY_PROOF", deliveryId: d.id }}
                    />
                  )}
                </div>
              )}
              {workable && d.status === "DISPATCHED" && (isWindowMaker || isColourParty) && (
                <div className="flex justify-end border-t px-4 py-3">
                  <ConfirmDeliveryDialog delivery={d} needsOtp={d.otp_required && isColourParty} />
                </div>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

function DispatchDialog({
  orderId,
  lines,
  defaultAddress,
}: {
  orderId: string;
  lines: (ItemProcessing & { item?: OrderItemProgress })[];
  defaultAddress: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ driver: "", phone: "", vehicle: "", address: "", remarks: "" });
  const [otp, setOtp] = useState(true);
  const idem = useRef(newIdempotencyKey());
  const { run, pending } = useAction();
  const invalid = lines.some((l) => toInt(qty[l.order_item_id] ?? "") > l.ready_pieces - l.dispatched_pieces);
  const total = lines.reduce((s, l) => s + toInt(qty[l.order_item_id] ?? ""), 0);
  return (
    <>
      <Button
        size="sm"
        onClick={() => {
          idem.current = newIdempotencyKey();
          setQty(Object.fromEntries(lines.map((l) => [l.order_item_id, String(l.ready_pieces - l.dispatched_pieces)])));
          setForm({ driver: "", phone: "", vehicle: "", address: defaultAddress ?? "", remarks: "" });
          setOpen(true);
        }}
      >
        <Truck /> Dispatch
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Dispatch finished material</DialogTitle>
            <DialogDescription>The window maker is notified and receives a delivery code.</DialogDescription>
          </DialogHeader>
          <div className="grid max-h-[60vh] gap-3 overflow-y-auto pr-1">
            {lines.map((l) => (
              <div key={l.id} className="flex items-center justify-between gap-3 text-sm">
                <span>
                  #{l.item?.line_no} {l.item?.section_name} {formatNumber(l.item?.size_mm)} mm{" "}
                  <span className="text-muted-foreground">({l.ready_pieces - l.dispatched_pieces} ready)</span>
                </span>
                <QtyInput
                  value={qty[l.order_item_id] ?? ""}
                  max={l.ready_pieces - l.dispatched_pieces}
                  onChange={(v) => setQty({ ...qty, [l.order_item_id]: v })}
                />
              </div>
            ))}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="grid gap-1.5">
                <Label htmlFor="delivery-p-driver">Driver</Label>
                <Input
                  id="delivery-p-driver"
                  value={form.driver}
                  onChange={(e) => setForm({ ...form, driver: e.target.value })}
                  maxLength={120}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="delivery-p-phone">Phone</Label>
                <Input
                  id="delivery-p-phone"
                  inputMode="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  maxLength={20}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="delivery-p-vehicle">Vehicle</Label>
                <Input
                  id="delivery-p-vehicle"
                  value={form.vehicle}
                  onChange={(e) => setForm({ ...form, vehicle: e.target.value })}
                  maxLength={30}
                />
              </div>
              <div className="grid gap-1.5 sm:col-span-3">
                <Label htmlFor="delivery-p-delivery-address">Delivery address</Label>
                <Input
                  id="delivery-p-delivery-address"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  maxLength={500}
                />
              </div>
              <div className="grid gap-1.5 sm:col-span-3">
                <Label htmlFor="delivery-p-remarks">Remarks</Label>
                <Textarea
                  id="delivery-p-remarks"
                  value={form.remarks}
                  onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                  rows={2}
                  maxLength={500}
                />
              </div>
              <label className="flex items-center gap-2 text-sm sm:col-span-3">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={otp}
                  onChange={(e) => setOtp(e.target.checked)}
                />
                Require the window maker&apos;s delivery code (OTP) to confirm delivery
              </label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={pending || invalid || total === 0}
              onClick={() =>
                run(
                  () =>
                    createDispatchAction({
                      orderId,
                      vehicle_number: form.vehicle || undefined,
                      driver_name: form.driver || undefined,
                      driver_phone: form.phone || undefined,
                      delivery_address: form.address || undefined,
                      otp_required: otp,
                      remarks: form.remarks || undefined,
                      idempotencyKey: idem.current,
                      items: lines.map((l) => ({
                        order_item_id: l.order_item_id,
                        pieces: toInt(qty[l.order_item_id] ?? ""),
                      })),
                    }),
                  { onSuccess: () => setOpen(false) },
                )
              }
            >
              {pending && <Loader2 className="animate-spin" />}
              <Send /> Dispatch {formatNumber(total)} pcs
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function ConfirmDeliveryDialog({ delivery: d, needsOtp }: { delivery: DeliveryWithItems; needsOtp: boolean }) {
  const [open, setOpen] = useState(false);
  const [otp, setOtp] = useState("");
  const [receiver, setReceiver] = useState("");
  const [remarks, setRemarks] = useState("");
  const { run, pending } = useAction();
  return (
    <>
      <Button size="sm" variant="success" onClick={() => setOpen(true)}>
        <CheckCircle2 /> Confirm delivery
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm delivery {d.delivery_number}</DialogTitle>
            <DialogDescription>
              {formatNumber(d.items.reduce((s, i) => s + i.pieces, 0))} pcs delivered to the window maker.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            {needsOtp && (
              <div className="grid gap-1.5">
                <Label htmlFor="delivery-p-delivery-code-from-the-w">Delivery code from the window maker *</Label>
                <Input
                  id="delivery-p-delivery-code-from-the-w"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="font-mono tracking-[0.3em]"
                />
              </div>
            )}
            <div className="grid gap-1.5">
              <Label htmlFor="delivery-p-received-by">Received by</Label>
              <Input
                id="delivery-p-received-by"
                value={receiver}
                onChange={(e) => setReceiver(e.target.value)}
                maxLength={120}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="delivery-p-remarks-2">Remarks</Label>
              <Textarea
                id="delivery-p-remarks-2"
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
              disabled={pending || (needsOtp && otp.length !== 6)}
              onClick={() =>
                run(
                  () =>
                    confirmDeliveryAction({
                      deliveryId: d.id,
                      otp: needsOtp ? otp : undefined,
                      receiverName: receiver || undefined,
                      remarks: remarks || undefined,
                    }),
                  { onSuccess: () => setOpen(false) },
                )
              }
            >
              Confirm delivery
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
