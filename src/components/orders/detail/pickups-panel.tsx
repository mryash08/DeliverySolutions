"use client";

import { useMemo, useRef, useState } from "react";
import { KeyRound, Loader2, PackageCheck, RefreshCw, Truck, UserPlus, Warehouse, XCircle } from "lucide-react";
import { toast } from "sonner";
import {
  assignPickupAction,
  cancelPickupAction,
  confirmPickupAction,
  confirmReceiptAction,
  createPickupAction,
  regenerateCodeAction,
} from "@/features/pickups/actions";
import type { AllocationOverview, AttachmentRow, PickupWithItems } from "@/features/orders/queries";
import { ConfirmButton } from "@/components/shared/confirm-button";
import { newIdempotencyKey, useAction } from "@/components/shared/use-action";
import { ReasonDialog } from "@/components/shared/reason-dialog";
import { PickupStatusBadge } from "@/components/shared/status-badges";
import { EmptyState } from "@/components/shared/empty-state";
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
import { formatDateTime, formatNumber } from "@/lib/utils/format";
import { AttachmentUploader } from "../attachment-uploader";
import { AttachmentList, type AttachmentItem } from "../attachment-list";
import { QtyInput, toInt } from "./qty-input";

const PICKABLE = ["ACCEPTED", "PARTIALLY_ACCEPTED", "READY_FOR_PICKUP", "PARTIALLY_PICKED"];

export function PickupsPanel({
  orderId,
  windowMakerId,
  windowMakerName,
  pickups,
  allocations,
  attachments,
  viewerCompanyId,
  viewerUserId,
  isWindowMaker,
  isColourParty,
  workable,
  companies,
}: {
  orderId: string;
  windowMakerId: string;
  windowMakerName: string;
  pickups: PickupWithItems[];
  allocations: AllocationOverview[];
  attachments: AttachmentRow[];
  viewerCompanyId: string | null;
  viewerUserId: string;
  isWindowMaker: boolean;
  isColourParty: boolean;
  workable: boolean;
  companies: Record<string, string>;
}) {
  const available = allocations.filter(
    (a) => PICKABLE.includes(a.status) && a.ready_pieces - (a.scheduled_pieces ?? 0) > 0,
  );
  const canCreate = workable && (isWindowMaker || isColourParty) && available.length > 0;
  const waitingReady = allocations.filter(
    (a) => PICKABLE.includes(a.status) && a.confirmed_pieces > a.ready_pieces,
  ).length;

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Pickups</CardTitle>
          <CardDescription>
            Material is collected in batches from supplier warehouses or the window maker&apos;s workshop. Partial
            pickups and receipts are tracked per line.
          </CardDescription>
        </div>
        {canCreate && (
          <CreatePickupDialog
            orderId={orderId}
            windowMakerId={windowMakerId}
            windowMakerName={windowMakerName}
            available={available}
          />
        )}
      </CardHeader>
      <CardContent className="grid gap-4">
        {waitingReady > 0 && (isWindowMaker || isColourParty) && (
          <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {waitingReady} confirmed allocation(s) are waiting for the supplier to mark material ready.
          </p>
        )}
        {pickups.length === 0 && (
          <EmptyState
            icon={Truck}
            title="No pickups yet"
            description={
              available.length
                ? "Material is ready. Schedule a pickup batch."
                : "Pickups can be scheduled once suppliers mark material ready."
            }
          />
        )}
        {pickups.map((b) => (
          <PickupCard
            key={b.id}
            batch={b}
            attachments={attachments.filter((f) => f.pickup_batch_id === b.id) as AttachmentItem[]}
            viewerCompanyId={viewerCompanyId}
            viewerUserId={viewerUserId}
            isWindowMaker={isWindowMaker}
            isColourParty={isColourParty}
            workable={workable}
            companies={companies}
          />
        ))}
      </CardContent>
    </Card>
  );
}

function PickupCard({
  batch: b,
  attachments,
  viewerCompanyId,
  viewerUserId,
  isWindowMaker,
  isColourParty,
  workable,
  companies,
}: {
  batch: PickupWithItems;
  attachments: AttachmentItem[];
  viewerCompanyId: string | null;
  viewerUserId: string;
  isWindowMaker: boolean;
  isColourParty: boolean;
  workable: boolean;
  companies: Record<string, string>;
}) {
  const isSource = viewerCompanyId === b.source_company_id;
  const open = b.status === "PENDING" || b.status === "ASSIGNED";
  const awaitingReceipt = b.status === "PICKED_UP" || b.status === "PARTIALLY_RECEIVED";
  const totals = b.items.reduce(
    (t, i) => ({
      expected: t.expected + i.expected_pieces,
      picked: t.picked + (i.picked_pieces ?? 0),
      received: t.received + (i.received_pieces ?? 0),
    }),
    { expected: 0, picked: 0, received: 0 },
  );
  const canUpload = isColourParty || isSource || isWindowMaker;

  return (
    <div className="rounded-lg border">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b bg-muted/30 px-4 py-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{b.batch_number}</span>
            <PickupStatusBadge status={b.status} />
            <Badge variant="gray">
              {b.source_type === "WINDOW_MAKER_WORKSHOP" ? "Workshop" : "Supplier warehouse"}
            </Badge>
          </div>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-muted-foreground">
            <span className="flex items-center gap-1">
              <Warehouse className="size-3.5" /> {b.source_company_name ?? companies[b.source_company_id]}
            </span>
            {b.pickup_address && <span>{b.pickup_address}</span>}
            {b.scheduled_at && <span>Scheduled {formatDateTime(b.scheduled_at)}</span>}
            {b.assigned_person_name && (
              <span>
                Driver: {b.assigned_person_name}
                {b.assigned_person_phone && ` (${b.assigned_person_phone})`}
                {b.vehicle_number && ` · ${b.vehicle_number}`}
              </span>
            )}
            {b.picked_up_at && <span>Picked {formatDateTime(b.picked_up_at)}</span>}
            {b.received_at && <span>Received {formatDateTime(b.received_at)}</span>}
          </div>
          {b.cancel_reason && <p className="mt-1 text-sm text-destructive">Cancelled: {b.cancel_reason}</p>}
          {b.remarks && <p className="mt-1 text-xs text-muted-foreground">Remarks: {b.remarks}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {b.otp && open && (
            <div className="flex items-center gap-2 rounded-md border border-primary/30 bg-primary/5 px-3 py-1.5">
              <KeyRound className="size-4 text-primary" />
              <div>
                <div className="text-[10px] font-medium text-muted-foreground uppercase">
                  Pickup code — share with driver
                </div>
                <div className="font-mono text-lg font-semibold tracking-[0.3em]">{b.otp}</div>
              </div>
              {workable && (
                <ConfirmButton
                  trigger={
                    <Button size="icon-sm" variant="ghost" title="Generate a new code">
                      <RefreshCw />
                    </Button>
                  }
                  title="Generate a new pickup code?"
                  description="The old code stops working immediately."
                  confirmLabel="Generate"
                  onConfirm={() => regenerateCodeAction({ purpose: "PICKUP", entityId: b.id })}
                />
              )}
            </div>
          )}
        </div>
      </div>

      <div className="overflow-x-auto px-4 py-2">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-xs text-muted-foreground uppercase">
            <tr>
              <th className="py-1.5 pr-2">Line</th>
              <th className="py-1.5 pr-2">Item</th>
              <th className="py-1.5 pr-2">Supplier</th>
              <th className="py-1.5 pr-2">Material owner</th>
              <th className="py-1.5 pr-2 text-right">Expected</th>
              <th className="py-1.5 pr-2 text-right">Picked</th>
              <th className="py-1.5 text-right">Received</th>
            </tr>
          </thead>
          <tbody>
            {b.items.map((i) => (
              <tr key={i.id} className="border-t">
                <td className="py-1.5 pr-2">#{i.line_no}</td>
                <td className="py-1.5 pr-2">
                  {i.section_name} · {formatNumber(i.size_mm)} mm · {formatNumber(i.length_feet)} ft
                </td>
                <td className="py-1.5 pr-2">{i.supplier_name ?? "—"}</td>
                <td className="py-1.5 pr-2">{i.owner_name ?? companies[i.material_owner_company_id] ?? "—"}</td>
                <td className="py-1.5 pr-2 text-right tabular-nums">{formatNumber(i.expected_pieces)}</td>
                <td className="py-1.5 pr-2 text-right tabular-nums">
                  {i.picked_pieces == null ? "—" : formatNumber(i.picked_pieces)}
                </td>
                <td className="py-1.5 text-right tabular-nums">
                  {i.received_pieces == null ? "—" : formatNumber(i.received_pieces)}
                  {i.picked_pieces != null && i.received_pieces != null && i.received_pieces < i.picked_pieces && (
                    <span className="ml-1 text-xs text-amber-700">({i.picked_pieces - i.received_pieces} short)</span>
                  )}
                </td>
              </tr>
            ))}
            <tr className="border-t font-medium">
              <td colSpan={4} className="py-1.5 pr-2">
                Total
              </td>
              <td className="py-1.5 pr-2 text-right tabular-nums">{formatNumber(totals.expected)}</td>
              <td className="py-1.5 pr-2 text-right tabular-nums">{formatNumber(totals.picked)}</td>
              <td className="py-1.5 text-right tabular-nums">{formatNumber(totals.received)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {(attachments.length > 0 || (canUpload && b.status !== "CANCELLED")) && (
        <div className="grid gap-2 border-t px-4 py-3">
          <div className="text-xs font-medium text-muted-foreground uppercase">Photos &amp; documents</div>
          {attachments.length > 0 && (
            <AttachmentList files={attachments} currentUserId={viewerUserId} currentCompanyId={viewerCompanyId} />
          )}
          {canUpload && b.status !== "CANCELLED" && (
            <AttachmentUploader
              orderId={b.order_id}
              compact
              label="Add pickup photo"
              context={{
                category: awaitingReceipt || b.status === "RECEIVED" ? "MATERIAL_RECEIVED" : "PICKUP_PHOTO",
                pickupBatchId: b.id,
              }}
            />
          )}
        </div>
      )}

      {workable && (
        <div className="flex flex-wrap justify-end gap-2 border-t px-4 py-3">
          {isColourParty && open && <AssignDialog batch={b} />}
          {(isColourParty || isSource) && open && (
            <ConfirmPickupDialog batch={b} needsOtp={b.otp_required && !isSource} />
          )}
          {isColourParty && awaitingReceipt && <ReceiptDialog batch={b} />}
          {(isColourParty || isWindowMaker) && open && (
            <ReasonDialog
              trigger={
                <Button size="sm" variant="outline" className="text-destructive">
                  <XCircle /> Cancel pickup
                </Button>
              }
              title={`Cancel ${b.batch_number}?`}
              description="The scheduled quantities become available for another pickup."
              confirmLabel="Cancel pickup"
              destructive
              onConfirm={(reason) => cancelPickupAction({ id: b.id, reason })}
            />
          )}
        </div>
      )}
    </div>
  );
}

function CreatePickupDialog({
  orderId,
  windowMakerId,
  windowMakerName,
  available,
}: {
  orderId: string;
  windowMakerId: string;
  windowMakerName: string;
  available: AllocationOverview[];
}) {
  const [open, setOpen] = useState(false);
  const sources = useMemo(() => {
    const map = new Map<string, { id: string; type: "SUPPLIER_WAREHOUSE" | "WINDOW_MAKER_WORKSHOP"; name: string }>();
    for (const a of available) {
      if (a.source === "SUPPLIER") {
        map.set(a.supplier_company_id, {
          id: a.supplier_company_id,
          type: "SUPPLIER_WAREHOUSE",
          name: a.supplier_name ?? "Supplier",
        });
      } else {
        map.set(windowMakerId, {
          id: windowMakerId,
          type: "WINDOW_MAKER_WORKSHOP",
          name: `${windowMakerName} (workshop)`,
        });
      }
    }
    return [...map.values()];
  }, [available, windowMakerId, windowMakerName]);

  const [sourceId, setSourceId] = useState("");
  const source = sources.find((s) => s.id === sourceId);
  const lines = available.filter((a) =>
    !source
      ? false
      : source.type === "SUPPLIER_WAREHOUSE"
        ? a.source === "SUPPLIER" && a.supplier_company_id === source.id
        : true,
  );
  const [qty, setQty] = useState<Record<string, string>>({});
  const [owner, setOwner] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ person: "", phone: "", vehicle: "", when: "", address: "", remarks: "" });
  const [otp, setOtp] = useState(true);
  const idem = useRef(newIdempotencyKey());
  const { run, pending } = useAction();

  function pickSource(id: string) {
    setSourceId(id);
    const s = sources.find((x) => x.id === id);
    const next: Record<string, string> = {};
    for (const a of available) {
      const matches =
        s && (s.type === "WINDOW_MAKER_WORKSHOP" || (a.source === "SUPPLIER" && a.supplier_company_id === s.id));
      if (matches) next[a.id] = String(a.ready_pieces - (a.scheduled_pieces ?? 0));
    }
    setQty(next);
  }

  function openDialog() {
    idem.current = newIdempotencyKey();
    setForm({ person: "", phone: "", vehicle: "", when: "", address: "", remarks: "" });
    setOtp(true);
    setOwner({});
    pickSource(sources.length === 1 ? sources[0].id : "");
    setOpen(true);
  }

  const chosen = lines.filter((a) => toInt(qty[a.id] ?? "") > 0);
  const invalid = chosen.some((a) => toInt(qty[a.id]) > a.ready_pieces - (a.scheduled_pieces ?? 0));

  async function submit() {
    if (!source) return void toast.error("Select where the material is collected from.");
    if (!chosen.length) return void toast.error("Enter a quantity for at least one line.");
    if (invalid) return void toast.error("A quantity is more than what is ready.");
    await run(
      () =>
        createPickupAction({
          orderId,
          source_type: source.type,
          source_company_id: source.type === "SUPPLIER_WAREHOUSE" ? source.id : undefined,
          pickup_address: form.address || undefined,
          assigned_person_name: form.person || undefined,
          assigned_person_phone: form.phone || undefined,
          vehicle_number: form.vehicle || undefined,
          scheduled_at: form.when || undefined,
          otp_required: otp,
          remarks: form.remarks || undefined,
          idempotencyKey: idem.current,
          items: chosen.map((a) => ({
            allocation_id: a.id,
            expected_pieces: toInt(qty[a.id]),
            material_owner_company_id: owner[a.id] || windowMakerId,
          })),
        }),
      { onSuccess: () => setOpen(false) },
    );
  }

  return (
    <>
      <Button size="sm" onClick={openDialog}>
        <Truck /> Schedule pickup
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Schedule a pickup batch</DialogTitle>
            <DialogDescription>
              One batch per pickup location. Only quantities marked ready and not already scheduled can be added.
            </DialogDescription>
          </DialogHeader>
          <div className="grid max-h-[60vh] gap-4 overflow-y-auto pr-1">
            <div className="grid gap-1.5">
              <Label htmlFor="pickups-pa-pickup-from">Pickup from *</Label>
              <select
                id="pickups-pa-pickup-from"
                className="h-9 rounded-md border border-input bg-white px-2 text-sm"
                value={sourceId}
                onChange={(e) => pickSource(e.target.value)}
              >
                <option value="">Select location…</option>
                {sources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.type === "SUPPLIER_WAREHOUSE" ? `Supplier warehouse – ${s.name}` : s.name}
                  </option>
                ))}
              </select>
            </div>
            {source && (
              <div className="grid gap-2">
                {lines.map((a) => {
                  const avail = a.ready_pieces - (a.scheduled_pieces ?? 0);
                  return (
                    <div
                      key={a.id}
                      className="grid gap-2 rounded-md border p-2 sm:grid-cols-[1fr_150px_100px] sm:items-center"
                    >
                      <div className="min-w-0 text-sm">
                        <div className="truncate font-medium">
                          #{a.line_no} {a.section_name} · {formatNumber(a.size_mm)} mm · {formatNumber(a.length_feet)}{" "}
                          ft
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {a.source === "OWN_STOCK" ? "Own stock" : a.supplier_name} · {formatNumber(avail)} ready to
                          collect
                        </div>
                      </div>
                      <select
                        aria-label="Material owner"
                        className="h-8 rounded-md border border-input bg-white px-2 text-xs"
                        value={owner[a.id] ?? windowMakerId}
                        onChange={(e) => setOwner({ ...owner, [a.id]: e.target.value })}
                        disabled={a.source === "OWN_STOCK"}
                      >
                        <option value={windowMakerId}>Owner: {windowMakerName}</option>
                        {a.source === "SUPPLIER" && (
                          <option value={a.supplier_company_id}>Owner: {a.supplier_name}</option>
                        )}
                      </select>
                      <QtyInput
                        aria-label="Pieces to collect"
                        value={qty[a.id] ?? ""}
                        max={avail}
                        className="w-full"
                        onChange={(v) => setQty({ ...qty, [a.id]: v })}
                      />
                    </div>
                  );
                })}
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="pickups-pa-driver-person">Driver / person</Label>
                <Input
                  id="pickups-pa-driver-person"
                  value={form.person}
                  onChange={(e) => setForm({ ...form, person: e.target.value })}
                  maxLength={120}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="pickups-pa-phone">Phone</Label>
                <Input
                  id="pickups-pa-phone"
                  inputMode="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  maxLength={20}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="pickups-pa-vehicle-number">Vehicle number</Label>
                <Input
                  id="pickups-pa-vehicle-number"
                  value={form.vehicle}
                  onChange={(e) => setForm({ ...form, vehicle: e.target.value })}
                  maxLength={30}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="pickups-pa-pickup-date-amp-time">Pickup date &amp; time</Label>
                <Input
                  id="pickups-pa-pickup-date-amp-time"
                  type="datetime-local"
                  value={form.when}
                  onChange={(e) => setForm({ ...form, when: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5 sm:col-span-2">
                <Label htmlFor="pickups-pa-pickup-address-defaults-">
                  Pickup address (defaults to the company address)
                </Label>
                <Input
                  id="pickups-pa-pickup-address-defaults-"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  maxLength={500}
                />
              </div>
              <div className="grid gap-1.5 sm:col-span-2">
                <Label htmlFor="pickups-pa-remarks">Remarks</Label>
                <Textarea
                  id="pickups-pa-remarks"
                  value={form.remarks}
                  onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                  rows={2}
                  maxLength={500}
                />
              </div>
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={otp}
                  onChange={(e) => setOtp(e.target.checked)}
                />
                Require a pickup code (OTP) from the source to confirm collection
              </label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button onClick={() => void submit()} disabled={pending || !chosen.length || invalid}>
              {pending && <Loader2 className="animate-spin" />} Schedule{" "}
              {formatNumber(chosen.reduce((s, a) => s + toInt(qty[a.id]), 0))} pcs
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function AssignDialog({ batch: b }: { batch: PickupWithItems }) {
  const [open, setOpen] = useState(false);
  const [person, setPerson] = useState(b.assigned_person_name ?? "");
  const [phone, setPhone] = useState(b.assigned_person_phone ?? "");
  const [vehicle, setVehicle] = useState(b.vehicle_number ?? "");
  const [when, setWhen] = useState("");
  const { run, pending } = useAction();
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <UserPlus /> {b.assigned_person_name ? "Reassign" : "Assign driver"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign {b.batch_number}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="pickups-pa-driver-person-2">Driver / person *</Label>
              <Input
                id="pickups-pa-driver-person-2"
                value={person}
                onChange={(e) => setPerson(e.target.value)}
                maxLength={120}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="pickups-pa-phone-2">Phone</Label>
              <Input
                id="pickups-pa-phone-2"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                maxLength={20}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="pickups-pa-vehicle-number-2">Vehicle number</Label>
              <Input
                id="pickups-pa-vehicle-number-2"
                value={vehicle}
                onChange={(e) => setVehicle(e.target.value)}
                maxLength={30}
              />
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="pickups-pa-pickup-date-amp-time-2">Pickup date &amp; time</Label>
              <Input
                id="pickups-pa-pickup-date-amp-time-2"
                type="datetime-local"
                value={when}
                onChange={(e) => setWhen(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={pending || !person.trim()}
              onClick={() =>
                run(
                  () =>
                    assignPickupAction({
                      batchId: b.id,
                      personName: person,
                      personPhone: phone || undefined,
                      vehicleNumber: vehicle || undefined,
                      scheduledAt: when || undefined,
                    }),
                  { onSuccess: () => setOpen(false) },
                )
              }
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function ConfirmPickupDialog({ batch: b, needsOtp }: { batch: PickupWithItems; needsOtp: boolean }) {
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState<Record<string, string>>(() =>
    Object.fromEntries(b.items.map((i) => [i.id, String(i.expected_pieces)])),
  );
  const [otp, setOtp] = useState("");
  const [remarks, setRemarks] = useState("");
  const { run, pending } = useAction();
  const total = b.items.reduce((s, i) => s + toInt(qty[i.id] ?? ""), 0);
  const invalid = b.items.some((i) => qty[i.id] === "" || toInt(qty[i.id]) > i.expected_pieces) || total === 0;
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Truck /> Confirm pickup
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm pickup {b.batch_number}</DialogTitle>
            <DialogDescription>
              Enter the pieces actually loaded. Shortfalls stay available for another pickup.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            {b.items.map((i) => (
              <div key={i.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0 truncate">
                  #{i.line_no} {i.section_name} {formatNumber(i.size_mm)} mm × {formatNumber(i.length_feet)} ft
                  <span className="text-muted-foreground"> (expected {i.expected_pieces})</span>
                </span>
                <QtyInput
                  value={qty[i.id] ?? ""}
                  max={i.expected_pieces}
                  onChange={(v) => setQty({ ...qty, [i.id]: v })}
                />
              </div>
            ))}
          </div>
          {needsOtp && (
            <div className="grid gap-1.5">
              <Label htmlFor="pickups-pa-pickup-code-from">Pickup code from {b.source_company_name} *</Label>
              <Input
                id="pickups-pa-pickup-code-from"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className="font-mono tracking-[0.3em]"
              />
            </div>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="pickups-pa-remarks-2">Remarks</Label>
            <Textarea
              id="pickups-pa-remarks-2"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              rows={2}
              maxLength={500}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={pending || invalid || (needsOtp && otp.length !== 6)}
              onClick={() =>
                run(
                  () =>
                    confirmPickupAction({
                      batchId: b.id,
                      otp: needsOtp ? otp : undefined,
                      remarks: remarks || undefined,
                      items: b.items.map((i) => ({ item_id: i.id, picked_pieces: toInt(qty[i.id]) })),
                    }),
                  { onSuccess: () => setOpen(false) },
                )
              }
            >
              {pending && <Loader2 className="animate-spin" />} Confirm {formatNumber(total)} pcs picked
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function ReceiptDialog({ batch: b }: { batch: PickupWithItems }) {
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState<Record<string, string>>(() =>
    Object.fromEntries(b.items.map((i) => [i.id, String(i.picked_pieces ?? 0)])),
  );
  const [remarks, setRemarks] = useState("");
  const { run, pending } = useAction();
  const invalid = b.items.some((i) => {
    const n = toInt(qty[i.id] ?? "");
    return n < (i.received_pieces ?? 0) || n > (i.picked_pieces ?? 0);
  });
  return (
    <>
      <Button size="sm" variant="success" onClick={() => setOpen(true)}>
        <PackageCheck /> Confirm receipt
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Material received at your unit</DialogTitle>
            <DialogDescription>
              Enter the total pieces received so far for each line. You can record the rest later.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            {b.items.map((i) => (
              <div key={i.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0 truncate">
                  #{i.line_no} {i.section_name} {formatNumber(i.size_mm)} mm
                  <span className="text-muted-foreground"> (picked {i.picked_pieces ?? 0})</span>
                </span>
                <QtyInput
                  value={qty[i.id] ?? ""}
                  max={i.picked_pieces ?? 0}
                  onChange={(v) => setQty({ ...qty, [i.id]: v })}
                />
              </div>
            ))}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="pickups-pa-remarks-damage-shortage">Remarks (damage, shortage…)</Label>
            <Textarea
              id="pickups-pa-remarks-damage-shortage"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              rows={2}
              maxLength={500}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={pending || invalid}
              onClick={() =>
                run(
                  () =>
                    confirmReceiptAction({
                      batchId: b.id,
                      remarks: remarks || undefined,
                      items: b.items.map((i) => ({ item_id: i.id, received_pieces: toInt(qty[i.id]) })),
                    }),
                  { onSuccess: () => setOpen(false) },
                )
              }
            >
              Save receipt
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
