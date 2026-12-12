"use client";

import { useRef, useState } from "react";
import { Factory, Loader2, PackageCheck, Pencil, Play, RotateCcw, Save } from "lucide-react";
import {
  markReadyForDeliveryAction,
  markReworkAction,
  recordProcessingOutputAction,
  startProcessingAction,
  updateProcessingInfoAction,
} from "@/features/processing/actions";
import type { ItemProcessing, OrderItemProgress, ProcessingDetail } from "@/features/orders/queries";
import { newIdempotencyKey, useAction } from "@/components/shared/use-action";
import { ProcessingStatusBadge } from "@/components/shared/status-badges";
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
import { PROCESSING_TYPE_LABEL, type ProcessingType } from "@/lib/utils/status";
import { QtyInput, toInt } from "./qty-input";

type Line = ItemProcessing & { item?: OrderItemProgress };

export function ProcessingPanel({
  orderId,
  processing,
  itemProcessing,
  items,
  requestedType,
  requestedColour,
  canWork,
}: {
  orderId: string;
  processing: ProcessingDetail | null;
  itemProcessing: ItemProcessing[];
  items: OrderItemProgress[];
  requestedType: ProcessingType | null;
  requestedColour: string | null;
  /** Colour party of the order and order is workable. */
  canWork: boolean;
}) {
  const itemById = new Map(items.map((i) => [i.order_item_id, i]));
  const lines: Line[] = itemProcessing
    .map((p) => ({ ...p, item: itemById.get(p.order_item_id) }))
    .sort((a, b) => (a.item?.line_no ?? 0) - (b.item?.line_no ?? 0));
  const started = Boolean(processing?.started_at);
  const received = lines.reduce((s, l) => s + l.received_pieces, 0);
  const waiting = lines.reduce((s, l) => s + (l.received_pieces - l.completed_pieces - l.rejected_pieces), 0);
  const readyable = lines.reduce((s, l) => s + (l.completed_pieces - l.ready_pieces), 0);

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2">
            Processing {processing && <ProcessingStatusBadge status={processing.status} />}
          </CardTitle>
          <CardDescription>
            {processing?.processing_type
              ? `${PROCESSING_TYPE_LABEL[processing.processing_type]}${processing.colour_name ? ` · ${processing.colour_name}` : ""}${processing.colour_code ? ` (${processing.colour_code})` : ""}`
              : `Requested: ${requestedType ? PROCESSING_TYPE_LABEL[requestedType] : "not specified"}${requestedColour ? ` · ${requestedColour}` : ""}`}
            {processing?.started_at && ` · started ${formatDateTime(processing.started_at)}`}
            {processing?.completed_at && ` · completed ${formatDateTime(processing.completed_at)}`}
          </CardDescription>
        </div>
        {canWork && (
          <div className="flex flex-wrap gap-2">
            {!started && received > 0 && (
              <InfoDialog
                orderId={orderId}
                mode="start"
                initial={{
                  type: requestedType ?? "",
                  colourName: requestedColour ?? "",
                  colourCode: "",
                  details: "",
                }}
              />
            )}
            {started && (
              <InfoDialog
                orderId={orderId}
                mode="edit"
                initial={{
                  type: processing?.processing_type ?? "",
                  colourName: processing?.colour_name ?? "",
                  colourCode: processing?.colour_code ?? "",
                  details: processing?.details ?? "",
                }}
              />
            )}
            {started && waiting > 0 && <OutputDialog orderId={orderId} lines={lines} />}
            {readyable > 0 && <ReadyDialog orderId={orderId} lines={lines} />}
          </div>
        )}
      </CardHeader>
      <CardContent>
        {processing?.details && <p className="mb-3 text-sm text-muted-foreground">{processing.details}</p>}
        {canWork && !started && received === 0 && (
          <p className="mb-3 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
            Processing can start once material receipt is confirmed.
          </p>
        )}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b text-left text-xs text-muted-foreground uppercase">
              <tr>
                <th className="py-2 pr-2">Line</th>
                <th className="py-2 pr-2 text-right">Required</th>
                <th className="py-2 pr-2 text-right">Received</th>
                <th className="py-2 pr-2 text-right">Waiting</th>
                <th className="py-2 pr-2 text-right">Completed</th>
                <th className="py-2 pr-2 text-right">Damaged</th>
                <th className="py-2 pr-2 text-right">Ready</th>
                <th className="py-2 pr-2 text-right">Delivered</th>
                <th className="py-2 pr-2">Status</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.id} className="border-b last:border-0">
                  <td className="py-2 pr-2">
                    <div className="font-medium">
                      #{l.item?.line_no} {l.item?.section_name}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {formatNumber(l.item?.size_mm)} mm · {formatNumber(l.item?.length_feet)} ft
                      {l.remarks && ` · ${l.remarks}`}
                    </div>
                  </td>
                  <td className="py-2 pr-2 text-right tabular-nums">{formatNumber(l.item?.effective_pieces)}</td>
                  <td className="py-2 pr-2 text-right tabular-nums">{formatNumber(l.received_pieces)}</td>
                  <td className="py-2 pr-2 text-right tabular-nums">
                    {formatNumber(l.received_pieces - l.completed_pieces - l.rejected_pieces)}
                  </td>
                  <td className="py-2 pr-2 text-right tabular-nums">{formatNumber(l.completed_pieces)}</td>
                  <td className="py-2 pr-2 text-right tabular-nums">
                    <span className={l.rejected_pieces ? "font-medium text-destructive" : ""}>
                      {formatNumber(l.rejected_pieces)}
                    </span>
                  </td>
                  <td className="py-2 pr-2 text-right tabular-nums">{formatNumber(l.ready_pieces)}</td>
                  <td className="py-2 pr-2 text-right tabular-nums">{formatNumber(l.delivered_pieces)}</td>
                  <td className="py-2 pr-2">
                    <ProcessingStatusBadge status={l.status} />
                  </td>
                  <td className="py-2 text-right">{canWork && l.rejected_pieces > 0 && <ReworkDialog line={l} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!lines.length && (
            <p className="py-4 text-sm text-muted-foreground">Processing starts after the order is submitted.</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

type Info = { type: string; colourName: string; colourCode: string; details: string };

function InfoDialog({ orderId, mode, initial }: { orderId: string; mode: "start" | "edit"; initial: Info }) {
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState<Info>(initial);
  const [remarks, setRemarks] = useState("");
  const { run, pending } = useAction();
  const action = mode === "start" ? startProcessingAction : updateProcessingInfoAction;
  return (
    <>
      {mode === "start" ? (
        <Button size="sm" onClick={() => setOpen(true)}>
          <Play /> Start processing
        </Button>
      ) : (
        <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
          <Pencil /> Edit details
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{mode === "start" ? "Start processing" : "Processing details"}</DialogTitle>
            <DialogDescription>Processing type and colour are shared with the window maker.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="processing-processing-type">Processing type *</Label>
              <select
                id="processing-processing-type"
                className="h-9 rounded-md border border-input bg-white px-2 text-sm"
                value={info.type}
                onChange={(e) => setInfo({ ...info, type: e.target.value })}
              >
                <option value="">Select…</option>
                {(Object.keys(PROCESSING_TYPE_LABEL) as ProcessingType[]).map((t) => (
                  <option key={t} value={t}>
                    {PROCESSING_TYPE_LABEL[t]}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="processing-colour-shade">Colour / shade</Label>
              <Input
                id="processing-colour-shade"
                value={info.colourName}
                onChange={(e) => setInfo({ ...info, colourName: e.target.value })}
                maxLength={120}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="processing-colour-code">Colour code</Label>
              <Input
                id="processing-colour-code"
                value={info.colourCode}
                onChange={(e) => setInfo({ ...info, colourCode: e.target.value })}
                maxLength={60}
              />
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="processing-details">Details</Label>
              <Textarea
                id="processing-details"
                value={info.details}
                onChange={(e) => setInfo({ ...info, details: e.target.value })}
                rows={2}
                maxLength={1000}
              />
            </div>
            {mode === "start" && (
              <div className="grid gap-1.5 sm:col-span-2">
                <Label htmlFor="processing-remarks">Remarks</Label>
                <Input
                  id="processing-remarks"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  maxLength={500}
                />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={pending || !info.type}
              onClick={() =>
                run(
                  () =>
                    action({
                      orderId,
                      processingType: info.type,
                      colourName: info.colourName || undefined,
                      colourCode: info.colourCode || undefined,
                      details: info.details || undefined,
                      remarks: remarks || undefined,
                    }),
                  { onSuccess: () => setOpen(false) },
                )
              }
            >
              {pending && <Loader2 className="animate-spin" />}
              {mode === "start" ? "Start" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function OutputDialog({ orderId, lines }: { orderId: string; lines: Line[] }) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, { completed: string; rejected: string; remarks: string }>>({});
  const [remarks, setRemarks] = useState("");
  const idem = useRef(newIdempotencyKey());
  const { run, pending } = useAction();
  const open_lines = lines.filter((l) => l.received_pieces - l.completed_pieces - l.rejected_pieces > 0);

  const get = (id: string) => values[id] ?? { completed: "", rejected: "", remarks: "" };
  const set = (id: string, patch: Partial<{ completed: string; rejected: string; remarks: string }>) =>
    setValues({ ...values, [id]: { ...get(id), ...patch } });

  const errors = open_lines.filter((l) => {
    const v = get(l.order_item_id);
    const waiting = l.received_pieces - l.completed_pieces - l.rejected_pieces;
    return toInt(v.completed) + toInt(v.rejected) > waiting || (toInt(v.rejected) > 0 && !v.remarks.trim());
  });
  const total = open_lines.reduce(
    (s, l) => s + toInt(get(l.order_item_id).completed) + toInt(get(l.order_item_id).rejected),
    0,
  );

  return (
    <>
      <Button
        size="sm"
        onClick={() => {
          idem.current = newIdempotencyKey();
          setValues({});
          setRemarks("");
          setOpen(true);
        }}
      >
        <Factory /> Record output
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Record processing output</DialogTitle>
            <DialogDescription>
              Enter pieces finished in this round. Damaged / rejected pieces need a remark. Quantities add to earlier
              entries.
            </DialogDescription>
          </DialogHeader>
          <div className="grid max-h-[55vh] gap-2 overflow-y-auto pr-1">
            {open_lines.map((l) => {
              const v = get(l.order_item_id);
              const waiting = l.received_pieces - l.completed_pieces - l.rejected_pieces;
              return (
                <div
                  key={l.id}
                  className="grid gap-2 rounded-md border p-2 sm:grid-cols-[1fr_96px_96px_1fr] sm:items-center"
                >
                  <div className="text-sm">
                    <div className="font-medium">
                      #{l.item?.line_no} {l.item?.section_name}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {formatNumber(l.item?.size_mm)} mm · {formatNumber(waiting)} waiting
                    </div>
                  </div>
                  <div>
                    <Label htmlFor={`processing-completed-${l.id}`} className="mb-1 text-xs text-muted-foreground">
                      Completed
                    </Label>
                    <QtyInput
                      id={`processing-completed-${l.id}`}
                      value={v.completed}
                      max={waiting}
                      className="w-full"
                      onChange={(x) => set(l.order_item_id, { completed: x })}
                    />
                  </div>
                  <div>
                    <Label htmlFor={`processing-damaged-${l.id}`} className="mb-1 text-xs text-muted-foreground">
                      Damaged
                    </Label>
                    <QtyInput
                      id={`processing-damaged-${l.id}`}
                      value={v.rejected}
                      max={waiting}
                      className="w-full"
                      onChange={(x) => set(l.order_item_id, { rejected: x })}
                    />
                  </div>
                  <div>
                    <Label htmlFor={`processing-remarks-2-${l.id}`} className="mb-1 text-xs text-muted-foreground">
                      Remarks{toInt(v.rejected) > 0 && " *"}
                    </Label>
                    <Input
                      id={`processing-remarks-2-${l.id}`}
                      className="h-8"
                      value={v.remarks}
                      onChange={(e) => set(l.order_item_id, { remarks: e.target.value })}
                      maxLength={300}
                      aria-invalid={(toInt(v.rejected) > 0 && !v.remarks.trim()) || undefined}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="processing-general-remarks">General remarks</Label>
            <Input
              id="processing-general-remarks"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              maxLength={500}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={pending || total === 0 || errors.length > 0}
              onClick={() =>
                run(
                  () =>
                    recordProcessingOutputAction({
                      orderId,
                      remarks: remarks || undefined,
                      idempotencyKey: idem.current,
                      items: open_lines.map((l) => {
                        const v = get(l.order_item_id);
                        return {
                          order_item_id: l.order_item_id,
                          completed: toInt(v.completed),
                          rejected: toInt(v.rejected),
                          remarks: v.remarks || undefined,
                        };
                      }),
                    }),
                  { onSuccess: () => setOpen(false) },
                )
              }
            >
              <Save /> Save output ({formatNumber(total)} pcs)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function ReworkDialog({ line }: { line: Line }) {
  const [open, setOpen] = useState(false);
  const [pieces, setPieces] = useState(String(line.rejected_pieces));
  const [remarks, setRemarks] = useState("");
  const { run, pending } = useAction();
  return (
    <>
      <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => setOpen(true)}>
        <RotateCcw /> Rework
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send damaged pieces for rework</DialogTitle>
            <DialogDescription>
              Line #{line.item?.line_no}: {line.rejected_pieces} damaged piece(s). Reworked pieces return to the
              processing queue.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="processing-pieces">Pieces</Label>
              <QtyInput id="processing-pieces" value={pieces} max={line.rejected_pieces} onChange={setPieces} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="processing-remarks-3">Remarks *</Label>
              <Textarea
                id="processing-remarks-3"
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
              disabled={pending || !remarks.trim() || toInt(pieces) < 1 || toInt(pieces) > line.rejected_pieces}
              onClick={() =>
                run(() => markReworkAction({ orderItemId: line.order_item_id, pieces: toInt(pieces), remarks }), {
                  onSuccess: () => setOpen(false),
                })
              }
            >
              Send for rework
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function ReadyDialog({ orderId, lines }: { orderId: string; lines: Line[] }) {
  const [open, setOpen] = useState(false);
  const candidates = lines.filter((l) => l.completed_pieces - l.ready_pieces > 0);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [remarks, setRemarks] = useState("");
  const idem = useRef(newIdempotencyKey());
  const { run, pending } = useAction();
  const invalid = candidates.some((l) => toInt(qty[l.order_item_id] ?? "") > l.completed_pieces - l.ready_pieces);
  const total = candidates.reduce((s, l) => s + toInt(qty[l.order_item_id] ?? ""), 0);
  return (
    <>
      <Button
        size="sm"
        variant="success"
        onClick={() => {
          idem.current = newIdempotencyKey();
          setQty(
            Object.fromEntries(candidates.map((l) => [l.order_item_id, String(l.completed_pieces - l.ready_pieces)])),
          );
          setOpen(true);
        }}
      >
        <PackageCheck /> Ready for delivery
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mark finished material ready for delivery</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            {candidates.map((l) => (
              <div key={l.id} className="flex items-center justify-between gap-3 text-sm">
                <span>
                  #{l.item?.line_no} {l.item?.section_name}{" "}
                  <span className="text-muted-foreground">({l.completed_pieces - l.ready_pieces} finished)</span>
                </span>
                <QtyInput
                  value={qty[l.order_item_id] ?? ""}
                  max={l.completed_pieces - l.ready_pieces}
                  onChange={(v) => setQty({ ...qty, [l.order_item_id]: v })}
                />
              </div>
            ))}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="processing-remarks-4">Remarks</Label>
            <Input
              id="processing-remarks-4"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              maxLength={500}
            />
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
                    markReadyForDeliveryAction({
                      orderId,
                      remarks: remarks || undefined,
                      idempotencyKey: idem.current,
                      items: candidates.map((l) => ({
                        order_item_id: l.order_item_id,
                        pieces: toInt(qty[l.order_item_id] ?? ""),
                      })),
                    }),
                  { onSuccess: () => setOpen(false) },
                )
              }
            >
              Mark {formatNumber(total)} pcs ready
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
