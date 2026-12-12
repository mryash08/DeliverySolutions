"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  CloudOff,
  Copy,
  Loader2,
  Plus,
  Save,
  Send,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { saveDraftAction, submitOrderAction } from "@/features/orders/actions";
import { listOrderAttachmentsAction } from "@/features/attachments/actions";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/utils/format";
import { isCompleteLine, itemSummaries, orderTotals, runningFeet, toNumber } from "@/lib/utils/order-calc";
import { parsePastedRows, splitRows } from "@/lib/utils/paste";
import { PROCESSING_TYPE_LABEL, type ProcessingType } from "@/lib/utils/status";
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
import { newIdempotencyKey } from "@/components/shared/use-action";
import { ItemCombobox } from "./item-combobox";
import { AttachmentUploader } from "./attachment-uploader";
import { AttachmentList, type AttachmentItem } from "./attachment-list";

export type EntrySection = { id: string; name: string; code: string | null; is_demo: boolean; sizeIds: string[] };
export type EntrySize = { id: string; size_mm: number; label: string | null };
export type EntryRow = {
  key: string;
  sectionId: string;
  sizeId: string;
  lengthFeet: string;
  pieces: string;
  remarks: string;
};
export type EntryHeader = {
  colour_party_company_id: string;
  customer_name: string;
  reference: string;
  delivery_address: string;
  required_by_date: string;
  requested_processing_type: string;
  requested_colour: string;
  notes: string;
};

const EMPTY_HEADER: EntryHeader = {
  colour_party_company_id: "",
  customer_name: "",
  reference: "",
  delivery_address: "",
  required_by_date: "",
  requested_processing_type: "",
  requested_colour: "",
  notes: "",
};
const NEW_DRAFT_KEY = "order-entry:new";
const AUTOSAVE_MS = 2500;

let rowCounter = 0;
function newRow(partial: Partial<EntryRow> = {}): EntryRow {
  rowCounter += 1;
  return {
    key: `r${Date.now()}-${rowCounter}`,
    sectionId: "",
    sizeId: "",
    lengthFeet: "",
    pieces: "",
    remarks: "",
    ...partial,
  };
}
const isBlank = (r: EntryRow) => !r.sectionId && !r.sizeId && !r.lengthFeet && !r.pieces;

type SaveState = "idle" | "dirty" | "saving" | "saved" | "error";

const NO_ATTACHMENTS: AttachmentItem[] = [];

export function OrderEntryForm({
  sections,
  sizes,
  colourParties,
  initial,
  attachments = NO_ATTACHMENTS,
  currentUserId,
  currentCompanyId,
}: {
  sections: EntrySection[];
  sizes: EntrySize[];
  colourParties: { id: string; name: string; city: string | null }[];
  initial?: { orderId: string; orderNumber: string; header: EntryHeader; rows: Omit<EntryRow, "key">[] };
  attachments?: AttachmentItem[];
  currentUserId: string;
  currentCompanyId: string;
}) {
  const router = useRouter();
  const [header, setHeader] = useState<EntryHeader>(initial?.header ?? EMPTY_HEADER);
  const [rows, setRows] = useState<EntryRow[]>(() =>
    initial?.rows.length ? initial.rows.map((r) => newRow(r)) : [newRow(), newRow(), newRow()],
  );
  const [orderId, setOrderId] = useState<string | null>(initial?.orderId ?? null);
  const orderNumber = initial?.orderNumber ?? null;
  const [shareBill, setShareBill] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [files, setFiles] = useState<AttachmentItem[]>(attachments);
  // A server refresh (after upload/delete revalidation) passes a fresh list: adopt it.
  const [prevAttachments, setPrevAttachments] = useState(attachments);
  if (attachments !== prevAttachments) {
    setPrevAttachments(attachments);
    setFiles(attachments);
  }

  const idemKey = useRef(newIdempotencyKey());
  const orderIdRef = useRef<string | null>(initial?.orderId ?? null);
  const saveChain = useRef<Promise<string | null>>(Promise.resolve(initial?.orderId ?? null));
  const latest = useRef({ header, rows });
  latest.current = { header, rows };
  const firstRender = useRef(true);

  const sectionById = useMemo(() => new Map(sections.map((s) => [s.id, s])), [sections]);
  const sizeById = useMemo(() => new Map(sizes.map((z) => [z.id, z])), [sizes]);
  const itemOptions = useMemo(
    () => sections.map((s) => ({ value: s.id, label: s.name, hint: s.is_demo ? "demo" : s.code })),
    [sections],
  );

  // Restore an unsaved new order kept in this browser (incomplete rows included).
  useEffect(() => {
    if (initial) return;
    try {
      const raw = localStorage.getItem(NEW_DRAFT_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as { header: EntryHeader; rows: Omit<EntryRow, "key">[] };
      if (saved.rows?.some((r) => r.sectionId || r.lengthFeet || r.pieces)) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore from localStorage
        setHeader({ ...EMPTY_HEADER, ...saved.header });
        setRows(saved.rows.map((r) => newRow(r)));
        toast.info("Restored the order you were entering earlier.");
      }
    } catch {
      localStorage.removeItem(NEW_DRAFT_KEY);
    }
  }, [initial]);

  const calcLines = useMemo(
    () =>
      rows.map((r) => ({
        sectionId: r.sectionId,
        sectionName: sectionById.get(r.sectionId)?.name,
        sizeId: r.sizeId,
        sizeMm: sizeById.get(r.sizeId)?.size_mm,
        lengthFeet: r.lengthFeet,
        pieces: r.pieces,
      })),
    [rows, sectionById, sizeById],
  );
  const completeRows = rows.filter((r, i) => isCompleteLine(calcLines[i]));
  const incompleteRows = rows.filter((r, i) => !isBlank(r) && !isCompleteLine(calcLines[i]));
  const totals = orderTotals(calcLines.filter((l) => isCompleteLine(l)));
  const summaries = itemSummaries(calcLines.filter((l) => isCompleteLine(l)));

  const payload = useCallback((h: EntryHeader, rs: EntryRow[]) => {
    const items = rs
      .filter((r) =>
        isCompleteLine({ sectionId: r.sectionId, sizeId: r.sizeId, lengthFeet: r.lengthFeet, pieces: r.pieces }),
      )
      .map((r) => ({
        section_id: r.sectionId,
        size_id: r.sizeId,
        length_feet: toNumber(r.lengthFeet),
        pieces: Math.trunc(toNumber(r.pieces)),
        remarks: r.remarks || undefined,
      }));
    return { header: h, items };
  }, []);

  /** Saves the current draft; calls are serialised so a new order is created only once. */
  const saveNow = useCallback(
    (opts: { silent?: boolean } = {}): Promise<string | null> => {
      saveChain.current = saveChain.current.then(async () => {
        const { header: h, rows: rs } = latest.current;
        setSaveState("saving");
        const result = await saveDraftAction({
          orderId: orderIdRef.current,
          idempotencyKey: idemKey.current,
          ...payload(h, rs),
        });
        if (!result.ok) {
          setSaveState("error");
          if (!opts.silent) toast.error(result.error);
          return orderIdRef.current;
        }
        const id = result.data.orderId;
        if (!orderIdRef.current) {
          orderIdRef.current = id;
          setOrderId(id);
          localStorage.removeItem(NEW_DRAFT_KEY);
          // Keep the user on the same screen but give the draft a stable URL.
          window.history.replaceState(null, "", `/window-maker/orders/${id}/edit`);
        }
        setSaveState("saved");
        setSavedAt(new Date());
        if (!opts.silent) toast.success("Draft saved.");
        return id;
      });
      return saveChain.current;
    },
    [payload],
  );

  // Auto-save (debounced) whenever the header or lines change.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    setSaveState("dirty");
    if (!orderIdRef.current) {
      localStorage.setItem(NEW_DRAFT_KEY, JSON.stringify({ header, rows }));
    }
    const hasContent = rows.some((r) => !isBlank(r)) || Object.values(header).some(Boolean);
    if (!hasContent) return;
    const timer = setTimeout(() => void saveNow({ silent: true }), AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [header, rows, saveNow]);

  // Warn before leaving with unsaved edits.
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (saveState === "dirty" || saveState === "saving") e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [saveState]);

  // ------------------------------------------------------------------ rows
  const updateRow = (key: string, patch: Partial<EntryRow>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const focusCell = (row: number, col: number) => {
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-entry-row="${row}"][data-entry-col="${col}"]`);
      el?.focus();
      if (el instanceof HTMLInputElement) el.select();
    });
  };

  const addRow = (focus = true) => {
    setRows((rs) => [...rs, newRow()]);
    if (focus) focusCell(rows.length, 0);
  };

  const removeRow = (key: string) =>
    setRows((rs) => {
      const next = rs.filter((r) => r.key !== key);
      return next.length ? next : [newRow()];
    });

  const duplicateRow = (index: number) =>
    setRows((rs) => {
      const src = rs[index];
      const copy = newRow({ sectionId: src.sectionId, sizeId: src.sizeId });
      const next = [...rs];
      next.splice(index + 1, 0, copy);
      focusCell(index + 1, 2);
      return next;
    });

  const selectSection = (index: number, row: EntryRow, sectionId: string) => {
    const allowed = sectionById.get(sectionId)?.sizeIds ?? [];
    const sizeId = allowed.includes(row.sizeId) ? row.sizeId : allowed.length === 1 ? allowed[0] : "";
    updateRow(row.key, { sectionId, sizeId });
    focusCell(index, sizeId ? 2 : 1);
  };

  function onGridKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const target = e.target as HTMLElement;
    const row = Number(target.dataset.entryRow);
    const col = Number(target.dataset.entryCol);
    if (Number.isNaN(row) || Number.isNaN(col)) return;
    const isSelect = target.tagName === "SELECT";

    if (e.key === "Enter" && !e.shiftKey) {
      if (target.getAttribute("aria-expanded") === "true") return;
      e.preventDefault();
      if (col < 3) focusCell(row, col + 1);
      else if (row === rows.length - 1) addRow();
      else focusCell(row + 1, 0);
    } else if (e.key === "ArrowDown" && !isSelect && !e.altKey) {
      e.preventDefault();
      if (row === rows.length - 1) addRow(false);
      focusCell(row + 1, col);
    } else if (e.key === "ArrowUp" && !isSelect && !e.altKey && row > 0) {
      e.preventDefault();
      focusCell(row - 1, col);
    }
  }

  /** Pasting several cells (from Excel/Sheets) inserts parsed rows at the current line. */
  function onGridPaste(e: React.ClipboardEvent<HTMLDivElement>) {
    const text = e.clipboardData.getData("text/plain");
    if (!text || (!text.includes("\t") && !text.trim().includes("\n"))) return;
    const target = e.target as HTMLElement;
    const at = Number(target.dataset.entryRow);
    e.preventDefault();
    insertParsed(text, Number.isNaN(at) ? rows.length : at);
  }

  function insertParsed(text: string, at: number) {
    const parsed = parsePastedRows(text, sections, sizes);
    if (!parsed.length) {
      toast.error("Nothing to paste. Use columns: Item | Size (mm) | Length (ft) | Pieces.");
      return 0;
    }
    const newRows = parsed.map((p) =>
      newRow({ sectionId: p.sectionId ?? "", sizeId: p.sizeId ?? "", lengthFeet: p.lengthFeet, pieces: p.pieces }),
    );
    setRows((rs) => {
      const next = [...rs];
      // Replace blank rows starting at the insertion point, then insert the rest.
      let i = Math.min(at, next.length);
      for (const r of newRows) {
        if (i < next.length && isBlank(next[i])) next[i] = r;
        else next.splice(i, 0, r);
        i += 1;
      }
      return next;
    });
    const withErrors = parsed.filter((p) => p.errors.length);
    if (withErrors.length) {
      toast.warning(`${parsed.length} row(s) pasted. ${withErrors.length} need attention (highlighted).`);
      setShowErrors(true);
    } else {
      toast.success(`${parsed.length} row(s) pasted.`);
    }
    return parsed.length;
  }

  // ---------------------------------------------------------------- submit
  function validateForSubmit(): string | null {
    if (!completeRows.length) return "Add at least one complete material line.";
    if (incompleteRows.length) return `${incompleteRows.length} line(s) are incomplete. Complete or remove them.`;
    if (!header.colour_party_company_id) return "Select the colour / anodizing party.";
    return null;
  }

  async function submit() {
    setSubmitting(true);
    await saveChain.current;
    const result = await submitOrderAction({
      orderId: orderIdRef.current,
      idempotencyKey: idemKey.current,
      ...payload(header, rows),
    });
    setSubmitting(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    localStorage.removeItem(NEW_DRAFT_KEY);
    setSaveState("saved");
    toast.success("Order submitted. Allocate it to suppliers next.");
    setConfirmOpen(false);
    router.push(`/window-maker/orders/${result.data.orderId}`);
    router.refresh();
  }

  async function reloadFiles() {
    const id = orderIdRef.current;
    if (!id) return;
    const result = await listOrderAttachmentsAction(id);
    if (result.ok) setFiles(result.data as AttachmentItem[]);
  }

  const colourParty = colourParties.find((c) => c.id === header.colour_party_company_id);

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
      <div className="grid min-w-0 gap-5">
        {/* -------------------------------------------------------- header */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>{orderNumber ?? (orderId ? "Draft order" : "New order")}</CardTitle>
              <CardDescription>Order details and the colour / anodizing party for this order.</CardDescription>
            </div>
            <SaveIndicator state={saveState} savedAt={savedAt} />
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="grid gap-1.5 sm:col-span-2 lg:col-span-1">
              <Label htmlFor="colour-party">Colour / anodizing party *</Label>
              <select
                id="colour-party"
                className={cn(
                  "h-9 w-full min-w-0 rounded-md border border-input bg-white px-2.5 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40",
                  showErrors && !header.colour_party_company_id && "border-destructive",
                )}
                value={header.colour_party_company_id}
                onChange={(e) => setHeader({ ...header, colour_party_company_id: e.target.value })}
              >
                <option value="">Select colour party…</option>
                {colourParties.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.city ? ` – ${c.city}` : ""}
                  </option>
                ))}
              </select>
              {!colourParties.length && (
                <p className="text-xs text-amber-700">No active colour party is registered yet.</p>
              )}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="processing-type">Processing required</Label>
              <select
                id="processing-type"
                className="h-9 w-full min-w-0 rounded-md border border-input bg-white px-2.5 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
                value={header.requested_processing_type}
                onChange={(e) => setHeader({ ...header, requested_processing_type: e.target.value })}
              >
                <option value="">Not specified</option>
                {(Object.keys(PROCESSING_TYPE_LABEL) as ProcessingType[]).map((t) => (
                  <option key={t} value={t}>
                    {PROCESSING_TYPE_LABEL[t]}
                  </option>
                ))}
              </select>
            </div>
            <Field
              label="Colour / shade"
              value={header.requested_colour}
              onChange={(v) => setHeader({ ...header, requested_colour: v })}
            />
            <Field
              label="Customer / site"
              value={header.customer_name}
              onChange={(v) => setHeader({ ...header, customer_name: v })}
            />
            <Field
              label="Reference / bill no."
              value={header.reference}
              onChange={(v) => setHeader({ ...header, reference: v })}
            />
            <Field
              label="Required by"
              type="date"
              value={header.required_by_date}
              onChange={(v) => setHeader({ ...header, required_by_date: v })}
            />
            <div className="grid gap-1.5 sm:col-span-2 lg:col-span-3">
              <Label htmlFor="delivery-address">Delivery address (finished material)</Label>
              <Input
                id="delivery-address"
                value={header.delivery_address}
                onChange={(e) => setHeader({ ...header, delivery_address: e.target.value })}
                maxLength={500}
              />
            </div>
          </CardContent>
        </Card>

        {/* -------------------------------------------------------- bill lines */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Material lines</CardTitle>
              <CardDescription>
                One line per item + size + length. Enter moves to the next cell; ↑ ↓ move between lines; paste rows from
                Excel directly into the table.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setPasteOpen(true)}>
                <ClipboardPaste /> Paste from Excel
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {!sections.length && (
              <p className="mb-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
                The item catalogue is empty. Ask the administrator to configure items and sizes.
              </p>
            )}
            <div className="hidden grid-cols-[28px_minmax(180px,2.4fr)_minmax(90px,1fr)_minmax(90px,1fr)_minmax(90px,1fr)_minmax(90px,1fr)_72px] gap-2 border-b pb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase md:grid">
              <span>#</span>
              <span>Item name</span>
              <span>Size (mm)</span>
              <span>Length (ft)</span>
              <span>Pieces (Nug)</span>
              <span className="text-right">Running ft</span>
              <span />
            </div>
            <div className="grid gap-2 pt-2" onKeyDown={onGridKeyDown} onPaste={onGridPaste}>
              {rows.map((row, index) => {
                const section = sectionById.get(row.sectionId);
                const allowedSizes = section ? sizes.filter((z) => section.sizeIds.includes(z.id)) : sizes;
                const line = calcLines[index];
                const blank = isBlank(row);
                const complete = isCompleteLine(line);
                const flag = showErrors || (!blank && !complete && Boolean(row.lengthFeet && row.pieces));
                const len = toNumber(row.lengthFeet);
                const pcs = toNumber(row.pieces);
                return (
                  <div
                    key={row.key}
                    className={cn(
                      "grid grid-cols-2 gap-2 rounded-md border p-2 md:grid-cols-[28px_minmax(180px,2.4fr)_minmax(90px,1fr)_minmax(90px,1fr)_minmax(90px,1fr)_minmax(90px,1fr)_72px] md:items-center md:border-0 md:p-0",
                      flag && !blank && !complete && "border-destructive/40 bg-red-50/40 md:bg-red-50/40",
                    )}
                  >
                    <span className="col-span-2 text-xs font-medium text-muted-foreground md:col-span-1 md:text-sm">
                      <span className="md:hidden">Line </span>
                      {index + 1}
                    </span>
                    <div className="col-span-2 md:col-span-1">
                      <ItemCombobox
                        value={row.sectionId}
                        options={itemOptions}
                        onChange={(v) => selectSection(index, row, v)}
                        placeholder="Select item…"
                        invalid={flag && !blank && !row.sectionId}
                        data-entry-row={index}
                        data-entry-col={0}
                        aria-label={`Line ${index + 1} item`}
                      />
                    </div>
                    <div>
                      <Label htmlFor={`size-mm-${row.key}`} className="mb-1 text-xs text-muted-foreground md:hidden">
                        Size (mm)
                      </Label>
                      <select
                        id={`size-mm-${row.key}`}
                        data-entry-row={index}
                        data-entry-col={1}
                        aria-label={`Line ${index + 1} size`}
                        aria-invalid={(flag && !blank && !row.sizeId) || undefined}
                        className="h-9 w-full rounded-md border border-input bg-white px-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40 aria-invalid:border-destructive"
                        value={row.sizeId}
                        onChange={(e) => updateRow(row.key, { sizeId: e.target.value })}
                      >
                        <option value="">mm</option>
                        {allowedSizes.map((z) => (
                          <option key={z.id} value={z.id}>
                            {formatNumber(z.size_mm)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label htmlFor={`length-ft-${row.key}`} className="mb-1 text-xs text-muted-foreground md:hidden">
                        Length (ft)
                      </Label>
                      <Input
                        id={`length-ft-${row.key}`}
                        data-entry-row={index}
                        data-entry-col={2}
                        aria-label={`Line ${index + 1} length in feet`}
                        inputMode="decimal"
                        placeholder="ft"
                        value={row.lengthFeet}
                        aria-invalid={(flag && !blank && !(len > 0 && len <= 100)) || undefined}
                        onChange={(e) => updateRow(row.key, { lengthFeet: e.target.value.replace(/[^0-9.]/g, "") })}
                      />
                    </div>
                    <div>
                      <Label htmlFor={`pieces-nug-${row.key}`} className="mb-1 text-xs text-muted-foreground md:hidden">
                        Pieces (Nug)
                      </Label>
                      <Input
                        id={`pieces-nug-${row.key}`}
                        data-entry-row={index}
                        data-entry-col={3}
                        aria-label={`Line ${index + 1} pieces`}
                        inputMode="numeric"
                        placeholder="nug"
                        value={row.pieces}
                        aria-invalid={(flag && !blank && !(Number.isInteger(pcs) && pcs > 0)) || undefined}
                        onChange={(e) => updateRow(row.key, { pieces: e.target.value.replace(/[^0-9]/g, "") })}
                      />
                    </div>
                    <div className="flex items-center justify-between text-sm tabular-nums md:justify-end">
                      <span className="text-xs text-muted-foreground md:hidden">Running ft</span>
                      <span className={cn(complete ? "font-medium" : "text-muted-foreground")}>
                        {complete ? formatNumber(runningFeet(line)) : "—"}
                      </span>
                    </div>
                    <div className="col-span-2 flex justify-end gap-1 md:col-span-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        title="Duplicate line (same item & size)"
                        onClick={() => duplicateRow(index)}
                        tabIndex={-1}
                      >
                        <Copy />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="text-destructive"
                        title="Remove line"
                        onClick={() => removeRow(row.key)}
                        tabIndex={-1}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t pt-3">
              <Button type="button" variant="outline" size="sm" onClick={() => addRow()}>
                <Plus /> Add row
              </Button>
              <div className="flex flex-wrap gap-4 text-sm">
                <span>
                  Lines: <strong className="tabular-nums">{completeRows.length}</strong>
                </span>
                <span>
                  Total pieces: <strong className="tabular-nums">{formatNumber(totals.pieces)}</strong>
                </span>
                <span>
                  Total running feet: <strong className="tabular-nums">{formatNumber(totals.runningFeet)}</strong>
                </span>
              </div>
            </div>
            {incompleteRows.length > 0 && (
              <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-700">
                <AlertTriangle className="size-3.5" /> {incompleteRows.length} incomplete line(s) are not saved until
                item, size, length and pieces are filled.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Handwritten bill &amp; documents</CardTitle>
              <CardDescription>
                Optional. Upload a photo or PDF of the handwritten bill alongside the digital lines.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid gap-3">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={shareBill}
                onChange={(e) => setShareBill(e.target.checked)}
              />
              Share uploaded bills with the suppliers I allocate to
            </label>
            <AttachmentUploader
              orderId={orderId}
              ensureOrderId={() => saveNow({ silent: true })}
              context={{ category: "ORDER_BILL", visibleToSuppliers: shareBill }}
              label="Upload bill photo / PDF"
              onUploaded={() => void reloadFiles()}
            />
            <AttachmentList
              files={files}
              currentUserId={currentUserId}
              currentCompanyId={currentCompanyId}
              onChanged={() => void reloadFiles()}
            />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="grid gap-1.5">
            <Label htmlFor="notes">Notes for the colour party / suppliers</Label>
            <Textarea
              id="notes"
              value={header.notes}
              onChange={(e) => setHeader({ ...header, notes: e.target.value })}
              maxLength={2000}
              rows={3}
            />
          </CardContent>
        </Card>
      </div>

      {/* ---------------------------------------------------------- sidebar */}
      <div className="grid content-start gap-5 xl:sticky xl:top-20">
        <Card>
          <CardHeader>
            <CardTitle>Item-wise summary</CardTitle>
          </CardHeader>
          <CardContent>
            {summaries.length ? (
              <div className="grid gap-2">
                {summaries.map((s) => (
                  <div key={s.key} className="flex items-start justify-between gap-2 text-sm">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{s.sectionName}</div>
                      <div className="text-xs text-muted-foreground">
                        {formatNumber(s.sizeMm)} mm · {s.lines} length(s)
                      </div>
                    </div>
                    <div className="text-right tabular-nums">
                      <div>{formatNumber(s.pieces)} pcs</div>
                      <div className="text-xs text-muted-foreground">{formatNumber(s.runningFeet)} rft</div>
                    </div>
                  </div>
                ))}
                <div className="mt-1 flex justify-between border-t pt-2 text-sm font-semibold">
                  <span>Total</span>
                  <span className="text-right tabular-nums">
                    {formatNumber(totals.pieces)} pcs · {formatNumber(totals.runningFeet)} rft
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Summaries appear as you add complete lines.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="grid gap-2">
            <Button
              type="button"
              onClick={() => {
                setShowErrors(true);
                const problem = validateForSubmit();
                if (problem) {
                  toast.error(problem);
                  return;
                }
                setConfirmOpen(true);
              }}
              disabled={submitting}
            >
              <Send /> Submit order
            </Button>
            <Button type="button" variant="outline" onClick={() => void saveNow()} disabled={saveState === "saving"}>
              {saveState === "saving" ? <Loader2 className="animate-spin" /> : <Save />} Save draft
            </Button>
            <p className="text-xs text-muted-foreground">
              Drafts save automatically. After submitting, lines are locked and you can allocate them to suppliers.
            </p>
          </CardContent>
        </Card>
      </div>

      <PasteDialog
        open={pasteOpen}
        onOpenChange={setPasteOpen}
        onInsert={(text) => {
          const firstBlank = rows.findIndex(isBlank);
          const n = insertParsed(text, firstBlank === -1 ? rows.length : firstBlank);
          if (n) setPasteOpen(false);
        }}
        preview={(text) => parsePastedRows(text, sections, sizes)}
        sectionName={(id) => sectionById.get(id)?.name ?? ""}
        sizeMm={(id) => sizeById.get(id)?.size_mm ?? ""}
      />

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submit order?</DialogTitle>
            <DialogDescription>
              Lines cannot be edited after submission. {colourParty?.name} will be notified as the colour party.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-3 gap-3 rounded-md bg-muted p-3 text-center text-sm">
            <div>
              <div className="text-lg font-semibold">{completeRows.length}</div>
              <div className="text-muted-foreground">Lines</div>
            </div>
            <div>
              <div className="text-lg font-semibold">{formatNumber(totals.pieces)}</div>
              <div className="text-muted-foreground">Pieces</div>
            </div>
            <div>
              <div className="text-lg font-semibold">{formatNumber(totals.runningFeet)}</div>
              <div className="text-muted-foreground">Running ft</div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={submitting}>
              Back
            </Button>
            <Button onClick={() => void submit()} disabled={submitting}>
              {submitting && <Loader2 className="animate-spin" />}
              Submit order
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
}) {
  const id = label.toLowerCase().replace(/[^a-z]+/g, "-");
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type={type} value={value} onChange={(e) => onChange(e.target.value)} maxLength={200} />
    </div>
  );
}

function SaveIndicator({ state, savedAt }: { state: SaveState; savedAt: Date | null }) {
  if (state === "saving")
    return (
      <Badge variant="blue">
        <Loader2 className="animate-spin" /> Saving…
      </Badge>
    );
  if (state === "dirty") return <Badge variant="amber">Unsaved changes</Badge>;
  if (state === "error")
    return (
      <Badge variant="red">
        <CloudOff /> Not saved
      </Badge>
    );
  if (state === "saved" && savedAt)
    return (
      <Badge variant="green">
        <CheckCircle2 /> Saved {savedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
      </Badge>
    );
  return null;
}

function PasteDialog({
  open,
  onOpenChange,
  onInsert,
  preview,
  sectionName,
  sizeMm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onInsert: (text: string) => void;
  preview: (text: string) => ReturnType<typeof parsePastedRows>;
  sectionName: (id: string) => string;
  sizeMm: (id: string) => number | string;
}) {
  const [text, setText] = useState("");
  const rows = text.trim() ? preview(text) : [];
  const columns = text.trim() ? (splitRows(text)[0]?.length ?? 0) : 0;
  return (
    <Dialog open={open} onOpenChange={(o) => (onOpenChange(o), o || setText(""))}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Paste from Excel</DialogTitle>
          <DialogDescription>
            Copy the cells from Excel or Google Sheets in this order: Item name, Size (mm), Length (feet), Pieces (Nug).
          </DialogDescription>
        </DialogHeader>
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          placeholder={"2 Track Bottom\t60\t15\t3\n2 Track Bottom\t60\t12\t7"}
          className="font-mono text-xs"
        />
        {rows.length > 0 && (
          <div className="max-h-60 overflow-auto rounded-md border text-sm">
            <table className="w-full">
              <thead className="bg-muted text-xs text-muted-foreground uppercase">
                <tr>
                  <th className="px-2 py-1 text-left">Row</th>
                  <th className="px-2 py-1 text-left">Item</th>
                  <th className="px-2 py-1 text-left">mm</th>
                  <th className="px-2 py-1 text-left">Feet</th>
                  <th className="px-2 py-1 text-left">Pieces</th>
                  <th className="px-2 py-1 text-left">Check</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.row} className="border-t">
                    <td className="px-2 py-1">{r.row}</td>
                    <td className="px-2 py-1">{r.sectionId ? sectionName(r.sectionId) : r.raw[0]}</td>
                    <td className="px-2 py-1">{r.sizeId ? sizeMm(r.sizeId) : r.raw[1]}</td>
                    <td className="px-2 py-1">{r.lengthFeet}</td>
                    <td className="px-2 py-1">{r.pieces}</td>
                    <td className="px-2 py-1">
                      {r.errors.length ? (
                        <span className="text-xs text-destructive">{r.errors.join("; ")}</span>
                      ) : (
                        <CheckCircle2 className="size-4 text-success" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {columns > 0 && columns < 4 && <p className="text-xs text-amber-700">Expected 4 columns, found {columns}.</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!rows.length} onClick={() => onInsert(text)}>
            Add {rows.length || ""} row(s)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
